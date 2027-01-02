'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import {
  addPlanEntry,
  updatePlanEntry,
  setPlanEntryEaten,
  removePlanEntry,
  putBackPlanEntry,
  removePlanEntries,
  copyPreviousWeek,
  clearWeek,
  fillWeekAtRandom,
  addWeekToShoppingList,
  getPlanEntryForNotice,
  getRecipeTitle,
  usedByMeal,
} from '@/lib/data/meal-plan'
import { notifyRoom } from '@/lib/push/send'
import { MEAL_SLOTS, fromISODate, isPlanDay, toISODate, weekDays, type MealSlot } from '@/lib/plan/week'
import { MAX_AVOID, MAX_PER_MEAL } from '@/lib/plan/random-fill'
import { cleanNote, NOTE_MAX } from '@/lib/plan/note'
import { UNDO_MS } from '@/lib/plan/undo'
import { asFilter, type RecipeFilter } from '@/lib/recipe/filter'
import { MAX_SERVINGS } from '@/lib/recipe/limits'
import { getT } from '@/lib/i18n-server'
import type { Answer } from '@/lib/attempt'
import type { UsedThing } from '@/lib/cook/match'
import type { MealPlanEntry, MealPlanEntryView } from '@/lib/db-types'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const isSlot = (v: unknown): v is MealSlot => MEAL_SLOTS.includes(v as MealSlot)

// What's wrong with where, for how many or with what note a meal is to be, if
// anything; the planner's own controls only let the last two through.
async function wrong(meal: { planDate?: string; slot?: string; servings?: number; note?: string | null }): Promise<string | null> {
  const t = await getT()
  if (meal.planDate !== undefined && !isPlanDay(meal.planDate)) return t('common.errorRetry')
  if (meal.slot !== undefined && !isSlot(meal.slot)) return t('common.errorRetry')
  if (meal.servings !== undefined && !(Number.isInteger(meal.servings) && meal.servings >= 1 && meal.servings <= MAX_SERVINGS)) {
    return t('plan.badServings', { n: MAX_SERVINGS })
  }
  if (cleanNote(meal.note) === undefined) return t('plan.noteTooLong', { n: NOTE_MAX })
  return null
}

// The recipe was deleted, or moved out of the room, since the page was opened.
async function recipeGone(e: unknown): Promise<Answer> {
  if (!['23503', '42501'].includes((e as { code?: string }).code ?? '')) throw e
  revalidatePath('/', 'layout')
  return { error: (await getT())('plan.recipeGone') }
}

export async function addPlanEntryAction(input: {
  recipeId: string
  planDate: string
  slot: string
  servings: number
  roomId: string | null
  note?: string | null
}): Promise<Answer> {
  const { recipeId, planDate, slot, servings, roomId } = input
  const error = await wrong({ planDate, slot, servings, note: input.note })
  if (error) return { error }
  try {
    await addPlanEntry({ recipeId, planDate, slot: slot as MealSlot, servings, roomId: roomId ?? null, note: cleanNote(input.note) ?? null })
  } catch (e) {
    return recipeGone(e)
  }
  revalidatePath('/', 'layout')
  if (roomId) {
    notifyRoom(async () => ({ roomId, change: { kind: 'planAdded', recipe: await getRecipeTitle(recipeId), date: planDate, slot: slot as MealSlot } }))
  }
  return {}
}

// Changes a planned meal: only what's given.
export async function updatePlanEntryAction(
  id: string,
  change: { planDate?: string; slot?: string; servings?: number; note?: string | null },
): Promise<Answer> {
  const { planDate, slot, servings, note } = change
  const error = await wrong(change)
  if (error) return { error }
  const there = await updatePlanEntry(id, {
    planDate, slot: slot as MealSlot | undefined, servings, note: note === undefined ? undefined : cleanNote(note),
  })
  revalidatePath('/', 'layout')
  if (!there) return { error: (await getT())('plan.mealGone') }
  if (planDate && slot) {
    notifyRoom(async () => {
      const meal = await getPlanEntryForNotice(id)
      return meal && { roomId: meal.roomId, change: { kind: 'planMoved', recipe: meal.recipe, date: planDate, slot: slot as MealSlot } }
    })
  }
  return {}
}

// Tick a meal as eaten (true) or untick it (false). It stays on the plan. `used`
// is what an eaten one took of what there is at home, to ask what's used up; if
// that can't be told, it isn't asked.
export async function setPlanEntryEatenAction(id: string, eaten: boolean): Promise<Answer<{ used: UsedThing[] }>> {
  const there = await setPlanEntryEaten(id, eaten === true)
  revalidatePath('/', 'layout')
  if (!there) return { error: (await getT())('plan.mealGone') }
  if (eaten !== true) return {}
  return { used: await usedByMeal(id).catch(() => []) }
}

// Takes a meal off. `meal` is what it was, for the Undo, unless it had gone already.
export async function removePlanEntryAction(id: string): Promise<Answer<{ meal: MealPlanEntryView }>> {
  const meal = await removePlanEntry(id)
  revalidatePath('/', 'layout')
  if (!meal) return {}
  const { room_id: roomId, recipe_title: recipe, plan_date: date, meal_slot: slot } = meal
  if (roomId) {
    // Once it can't be undone any more, and hasn't been.
    notifyRoom(async () => {
      await new Promise((over) => setTimeout(over, UNDO_MS + 1_000))
      if (await getPlanEntryForNotice(id)) return null
      return { roomId, change: { kind: 'planRemoved', recipe: recipe ?? '', date, slot } }
    })
  }
  return { meal }
}

// The Undo for that. The room isn't told: it hasn't heard that the meal had gone.
export async function putBackPlanEntryAction(meal: MealPlanEntry): Promise<Answer> {
  const error = await wrong({ planDate: meal.plan_date, slot: meal.meal_slot, servings: meal.servings, note: meal.note })
  if (error) return { error }
  try {
    await putBackPlanEntry(meal)
  } catch (e) {
    return recipeGone(e)
  }
  revalidatePath('/', 'layout')
  return {}
}

// Last week's meals onto this one (see copyPreviousWeek), and the Undo for it.
export async function copyLastWeekAction(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<Answer<{ found: number; ids: string[] }>> {
  if (!ISO_DATE.test(weekStartISO)) return { error: (await getT())('common.errorRetry') }
  const result = await copyPreviousWeek(weekStartISO, roomId)
  revalidatePath('/', 'layout')
  if (result.ids.length) notifyRoom({ roomId, change: { kind: 'planCopied', n: result.ids.length, week: weekStartISO } })
  return result
}

export async function removePlanEntriesAction(ids: string[]): Promise<Answer> {
  await removePlanEntries(ids)
  revalidatePath('/', 'layout')
  return {}
}

// Fill the week at random: each of the chosen meals, on each of the chosen days
// of this week, topped up to perMeal dishes from the recipes the filter lets
// through (see fillWeekAtRandom), with homeFirst those that use what's at home
// before the others. `avoid` is what the page saw taken off which meal, so the
// same dish doesn't go straight back. `ids` are what was added, for the Undo,
// which is removePlanEntriesAction.
export async function randomFillAction(
  weekStartISO: string,
  roomId: string | null,
  options: {
    perMeal: number
    slots: string[]
    days: string[]
    avoid?: { planDate: string; slot: string; recipeId: string }[]
    filter?: RecipeFilter
    homeFirst?: boolean
  },
): Promise<Answer<{ ids: string[]; recipes: number; home: number }>> {
  const { perMeal } = options
  const slots = MEAL_SLOTS.filter((slot) => options.slots.includes(slot))
  // Only this week's days, in its order.
  const days = ISO_DATE.test(weekStartISO) ? weekDays(fromISODate(weekStartISO)).map(toISODate).filter((day) => options.days.includes(day)) : []
  // None of which the dialog lets through.
  if (!Number.isInteger(perMeal) || perMeal < 1 || perMeal > MAX_PER_MEAL || !slots.length || !days.length) {
    return { error: (await getT())('common.errorRetry') }
  }
  const avoid = (Array.isArray(options.avoid) ? options.avoid : [])
    .filter((a) => ISO_DATE.test(a?.planDate ?? '') && isSlot(a.slot) && typeof a.recipeId === 'string' && a.recipeId.length <= 64)
    .slice(-MAX_AVOID)
    .map((a) => ({ planDate: a.planDate, slot: a.slot as MealSlot, recipeId: a.recipeId }))
  const result = await fillWeekAtRandom(weekStartISO, roomId ?? null, asFilter(options.filter), {
    perMeal, slots, days, avoid, homeFirst: options.homeFirst === true,
  })
  revalidatePath('/', 'layout')
  if (result.ids.length) notifyRoom({ roomId, change: { kind: 'planFilled', n: result.ids.length, week: weekStartISO } })
  return result
}

// "Delete all": every meal off the week in view (see clearWeek). On a room's
// plan that's everyone's, so the others are told.
export async function clearWeekAction(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<Answer<{ removed: number }>> {
  if (!ISO_DATE.test(weekStartISO)) return { error: (await getT())('common.errorRetry') }
  const result = await clearWeek(weekStartISO, roomId ?? null)
  revalidatePath('/', 'layout')
  if (result.removed) notifyRoom({ roomId, change: { kind: 'planCleared', n: result.removed, week: weekStartISO } })
  return result
}

// `missing` is how many meals were left out because their recipe isn't there
// for this person any more (see addWeekToShoppingList).
export async function addWeekToShoppingListAction(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<Answer<{ meals: number; missing: number }>> {
  if (!ISO_DATE.test(weekStartISO)) return { error: (await getT())('common.errorRetry') }
  const result = await addWeekToShoppingList(weekStartISO, roomId)
  revalidatePath('/', 'layout')
  if (result.meals > 0) notifyRoom({ roomId, change: { kind: 'listWeek' } })
  return result
}

export async function setWeekStartAction(weekStartsOn: number): Promise<Answer> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  // The database takes only a day of the week, 0 to 6.
  const { error } = await supabase.from('profiles').update({ week_starts_on: weekStartsOn }).eq('id', user.id)
  if (error) throw error
  revalidatePath('/', 'layout')
  return {}
}
