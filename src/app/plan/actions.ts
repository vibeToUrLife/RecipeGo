'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import {
  addPlanEntry,
  updatePlanServings,
  updatePlanNote,
  movePlanEntry,
  setPlanEntryEaten,
  removePlanEntry,
  removePlanEntries,
  copyPreviousWeek,
  clearWeek,
  fillWeekAtRandom,
  addWeekToShoppingList,
  getPlanEntryForNotice,
  getRecipeTitle,
} from '@/lib/data/meal-plan'
import { notifyRoom, pushConfigured } from '@/lib/push/send'
import { getRecipe } from '@/lib/data/recipes'
import { MEAL_SLOTS, fromISODate, toISODate, weekDays, type MealSlot } from '@/lib/plan/week'
import { MAX_AVOID, MAX_PER_MEAL } from '@/lib/plan/random-fill'
import { cleanNote, NOTE_MAX } from '@/lib/plan/note'
import type { RecipeWithChildren } from '@/lib/db-types'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

// A rejected write used to escape these actions and land in the root error
// boundary, so one meal that failed to save replaced the whole planner with the
// "Something went wrong" screen. Every other write in the app reports failure as
// a toast and leaves the page standing; these now do the same. The cause still
// reaches the server log, where it belongs.
async function write(run: () => Promise<void>): Promise<{ ok?: true; error?: string }> {
  try {
    await run()
  } catch (e) {
    console.error(e)
    return { error: 'Could not update your plan. Please try again.' }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

function cleanServings(n: unknown): number | null {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  const v = Math.round(n)
  return v >= 1 && v <= 1000 ? v : null
}

export async function addPlanEntryAction(input: {
  recipeId: string
  planDate: string
  slot: string
  servings: number
  roomId: string | null
  note?: string | null
}): Promise<{ ok?: true; error?: string }> {
  if (!input?.recipeId) return { error: 'Missing recipe.' }
  if (!ISO_DATE.test(input?.planDate ?? '')) return { error: 'Invalid date.' }
  if (!MEAL_SLOTS.includes(input?.slot as MealSlot)) return { error: 'Invalid meal.' }
  const servings = cleanServings(input?.servings)
  if (servings === null) return { error: 'Enter a valid number of people (1–1000).' }
  const note = cleanNote(input?.note)
  if (note === undefined) return { error: `Note too long (max ${NOTE_MAX} characters).` }
  const res = await write(() =>
    addPlanEntry({
      recipeId: input.recipeId,
      planDate: input.planDate,
      slot: input.slot as MealSlot,
      servings,
      roomId: input.roomId ?? null,
      note,
    }),
  )
  if (res.ok && input.roomId) {
    const { roomId, recipeId, planDate: date } = input
    const slot = input.slot as MealSlot
    notifyRoom(async () => ({ roomId, change: { kind: 'planAdded', recipe: await getRecipeTitle(recipeId), date, slot } }))
  }
  return res
}

export async function updatePlanNoteAction(
  id: string,
  note: string | null,
): Promise<{ ok?: true; error?: string }> {
  const clean = cleanNote(note)
  if (clean === undefined) return { error: `Note too long (max ${NOTE_MAX} characters).` }
  return write(() => updatePlanNote(id, clean))
}

export async function updatePlanServingsAction(
  id: string,
  servings: number,
): Promise<{ ok?: true; error?: string }> {
  const v = cleanServings(servings)
  if (v === null) return { error: 'Enter a valid number of people (1–1000).' }
  return write(() => updatePlanServings(id, v))
}

export async function movePlanEntryAction(
  id: string,
  planDate: string,
  slot: string,
): Promise<{ ok?: true; error?: string }> {
  if (!ISO_DATE.test(planDate ?? '')) return { error: 'Invalid date.' }
  if (!MEAL_SLOTS.includes(slot as MealSlot)) return { error: 'Invalid meal.' }
  const res = await write(() => movePlanEntry(id, planDate, slot as MealSlot))
  if (res.ok) {
    notifyRoom(async () => {
      const meal = await getPlanEntryForNotice(id)
      return meal && { roomId: meal.roomId, change: { kind: 'planMoved', recipe: meal.recipe, date: planDate, slot: slot as MealSlot } }
    })
  }
  return res
}

// Tick a meal as eaten (true) or untick it (false). It stays on the plan.
export async function setPlanEntryEatenAction(
  id: string,
  eaten: boolean,
): Promise<{ ok?: true; error?: string }> {
  if (typeof eaten !== 'boolean') return { error: 'Invalid request.' }
  return write(() => setPlanEntryEaten(id, eaten))
}

export async function removePlanEntryAction(
  id: string,
): Promise<{ ok?: true; error?: string }> {
  // Gone once it's removed, so what it was is looked up first, when there's
  // anyone to tell.
  const meal = pushConfigured() ? await getPlanEntryForNotice(id).catch(() => null) : null
  const res = await write(() => removePlanEntry(id))
  if (res.ok && meal) {
    const { roomId, recipe, date, slot } = meal
    notifyRoom({ roomId, change: { kind: 'planRemoved', recipe, date, slot } })
  }
  return res
}

// Last week's meals onto this one (see copyPreviousWeek), and the Undo for it.
export async function copyLastWeekAction(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<{ found?: number; ids?: string[]; error?: string }> {
  if (!ISO_DATE.test(weekStartISO ?? '')) return { error: 'Invalid week.' }
  try {
    const result = await copyPreviousWeek(weekStartISO, roomId)
    revalidatePath('/', 'layout')
    if (result.ids.length) notifyRoom({ roomId, change: { kind: 'planCopied', n: result.ids.length, week: weekStartISO } })
    return result
  } catch (e) {
    console.error(e)
    return { error: 'Could not copy last week. Please try again.' }
  }
}

export async function removePlanEntriesAction(
  ids: string[],
): Promise<{ ok?: true; error?: string }> {
  return write(() => removePlanEntries(ids))
}

// Fill the week at random: each of the chosen meals, on each of the chosen days
// of this week, topped up to perMeal dishes (see fillWeekAtRandom). `avoid` is
// what the page saw taken off which meal, so the same dish doesn't go straight
// back. `ids` are what was added, for the Undo, which is
// removePlanEntriesAction.
export async function randomFillAction(
  weekStartISO: string,
  roomId: string | null,
  options: {
    perMeal: number
    slots: string[]
    days: string[]
    avoid?: { planDate: string; slot: string; recipeId: string }[]
  },
): Promise<{ ids?: string[]; recipes?: number; error?: string }> {
  if (!ISO_DATE.test(weekStartISO ?? '')) return { error: 'Invalid week.' }
  const perMeal = options?.perMeal
  if (!Number.isInteger(perMeal) || perMeal < 1 || perMeal > MAX_PER_MEAL) {
    return { error: `Choose 1 to ${MAX_PER_MEAL} dishes a meal.` }
  }
  const asked = { slots: Array.isArray(options.slots) ? options.slots : [], days: Array.isArray(options.days) ? options.days : [] }
  const slots = MEAL_SLOTS.filter((slot) => asked.slots.includes(slot))
  if (slots.length === 0) return { error: 'Choose at least one meal.' }
  // Only this week's days, in its order.
  const days = weekDays(fromISODate(weekStartISO)).map(toISODate).filter((day) => asked.days.includes(day))
  if (days.length === 0) return { error: 'Choose at least one day.' }
  const avoid = (Array.isArray(options.avoid) ? options.avoid : [])
    .filter((a) => ISO_DATE.test(a?.planDate ?? '') && MEAL_SLOTS.includes(a.slot as MealSlot) && typeof a.recipeId === 'string' && a.recipeId.length <= 64)
    .slice(-MAX_AVOID)
    .map((a) => ({ planDate: a.planDate, slot: a.slot as MealSlot, recipeId: a.recipeId }))
  try {
    const result = await fillWeekAtRandom(weekStartISO, roomId ?? null, { perMeal, slots, days, avoid })
    revalidatePath('/', 'layout')
    if (result.ids.length) notifyRoom({ roomId, change: { kind: 'planFilled', n: result.ids.length, week: weekStartISO } })
    return result
  } catch (e) {
    console.error(e)
    return { error: 'Could not fill the plan. Please try again.' }
  }
}

// "Delete all": every meal off the week in view (see clearWeek). On a room's
// plan that's everyone's, so the others are told.
export async function clearWeekAction(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<{ removed?: number; error?: string }> {
  if (!ISO_DATE.test(weekStartISO ?? '')) return { error: 'Invalid week.' }
  try {
    const result = await clearWeek(weekStartISO, roomId ?? null)
    revalidatePath('/', 'layout')
    if (result.removed) notifyRoom({ roomId, change: { kind: 'planCleared', n: result.removed, week: weekStartISO } })
    return result
  } catch (e) {
    console.error(e)
    return { error: 'Could not delete the week’s meals. Please try again.' }
  }
}

export async function addWeekToShoppingListAction(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<{ meals?: number; error?: string }> {
  try {
    const result = await addWeekToShoppingList(weekStartISO, roomId)
    revalidatePath('/', 'layout')
    if (result.meals > 0) notifyRoom({ roomId, change: { kind: 'listWeek' } })
    return result
  } catch (e) {
    console.error(e)
    // The meals are pushed one at a time, so an earlier one may already be on
    // the list — refresh regardless of where it stopped.
    revalidatePath('/', 'layout')
    return { error: 'Could not add the week to your shopping list. Please try again.' }
  }
}

// Full recipe (with ingredients + steps) for the "view recipe" modal reachable
// from a planned meal. RLS scopes the read; a missing/forbidden id returns null.
export async function getPlannedRecipeAction(
  recipeId: string,
): Promise<RecipeWithChildren | null> {
  if (!recipeId) return null
  return getRecipe(recipeId)
}

export async function setWeekStartAction(
  weekStartsOn: number,
): Promise<{ ok?: true; error?: string }> {
  if (!Number.isInteger(weekStartsOn) || weekStartsOn < 0 || weekStartsOn > 6) {
    return { error: 'Invalid day.' }
  }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in.' }
  const { error } = await supabase
    .from('profiles')
    .update({ week_starts_on: weekStartsOn })
    .eq('id', user.id)
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return { ok: true }
}
