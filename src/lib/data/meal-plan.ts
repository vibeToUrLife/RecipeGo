import 'server-only'
import { createClient } from '@/utils/supabase/server'
import { addToList, additionsFor, type MealToShopFor } from '@/lib/data/shopping'
import { listLibraryRecipes } from '@/lib/data/recipes'
import { weekDays, fromISODate, toISODate, addWeeks, type MealSlot } from '@/lib/plan/week'
import { planRandomFill, toPickFrom, weeksSince, WEEKS_BACK, type FillOptions } from '@/lib/plan/random-fill'
import type { RecipeFilter } from '@/lib/recipe/filter'
import type { MealPlanEntryView } from '@/lib/db-types'

export async function getWeekPlan(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<MealPlanEntryView[]> {
  const supabase = await createClient()
  const days = weekDays(fromISODate(weekStartISO)).map(toISODate)
  let q = supabase
    .from('meal_plan_entries')
    .select('*, recipes(title)')
    .gte('plan_date', days[0])
    .lte('plan_date', days[days.length - 1])
    .order('plan_date', { ascending: true })
  q = roomId ? q.eq('room_id', roomId) : q.is('room_id', null)
  const { data, error } = await q
  if (error) throw error
  type Row = Omit<MealPlanEntryView, 'recipe_title'> & { recipes: { title: string } | null }
  return ((data ?? []) as Row[]).map(({ recipes, ...rest }) => ({
    ...rest,
    recipe_title: recipes?.title ?? null,
  }))
}

export async function addPlanEntry(input: {
  recipeId: string
  planDate: string
  slot: MealSlot
  servings: number
  roomId: string | null
  note: string | null
}): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('meal_plan_entries').insert({
    recipe_id: input.recipeId,
    plan_date: input.planDate,
    meal_slot: input.slot,
    servings: input.servings,
    room_id: input.roomId,
    note: input.note,
  })
  if (error) throw error
}

// Changes a planned meal: where it is, for how many, its note, all at once, and
// only what's given. False if it isn't on the plan any more: someone else may
// have taken it off meanwhile.
export async function updatePlanEntry(
  id: string,
  change: { planDate?: string; slot?: MealSlot; servings?: number; note?: string | null },
): Promise<boolean> {
  return changeEntry(id, {
    plan_date: change.planDate, meal_slot: change.slot, servings: change.servings, note: change.note,
  })
}

// Tick a planned meal as eaten (stamped with when), or untick it. It stays on
// the plan either way. False if it isn't there any more.
export async function setPlanEntryEaten(id: string, eaten: boolean): Promise<boolean> {
  return changeEntry(id, { eaten_at: eaten ? new Date().toISOString() : null })
}

// What's undefined isn't sent, and stays as it is.
async function changeEntry(id: string, change: Record<string, unknown>): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('meal_plan_entries').update(change).eq('id', id).select('id')
  if (error) throw error
  return (data ?? []).length > 0
}

// Which room a planned meal is in, and what and when it is, for telling the
// room's other members about a change to it. Null if it isn't there (or isn't
// yours to see).
export async function getPlanEntryForNotice(
  id: string,
): Promise<{ roomId: string | null; recipe: string; date: string; slot: MealSlot } | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('meal_plan_entries')
    .select('room_id, plan_date, meal_slot, recipes(title)')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const row = data as unknown as { room_id: string | null; plan_date: string; meal_slot: MealSlot; recipes: { title: string } | null }
  return { roomId: row.room_id, recipe: row.recipes?.title ?? '', date: row.plan_date, slot: row.meal_slot }
}

// The name of a recipe, for a notification about it.
export async function getRecipeTitle(id: string): Promise<string> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('recipes').select('title').eq('id', id).maybeSingle()
  if (error) throw error
  return (data as { title: string } | null)?.title ?? ''
}

export async function removePlanEntry(id: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('meal_plan_entries').delete().eq('id', id)
  if (error) throw error
}

export async function removePlanEntries(ids: string[]): Promise<void> {
  const supabase = await createClient()
  // A hundred at a time: the ids go in the request's address, which only holds
  // so much.
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase.from('meal_plan_entries').delete().in('id', ids.slice(i, i + 100))
    if (error) throw error
  }
}

// Takes every meal off the week: your own plan's, or the room's (everyone's).
// How many went.
export async function clearWeek(weekStartISO: string, roomId: string | null = null): Promise<{ removed: number }> {
  const supabase = await createClient()
  const days = weekDays(fromISODate(weekStartISO)).map(toISODate)
  const q = supabase.from('meal_plan_entries').delete().gte('plan_date', days[0]).lte('plan_date', days[days.length - 1])
  const { data, error } = await (roomId ? q.eq('room_id', roomId) : q.is('room_id', null)).select('id')
  if (error) throw error
  return { removed: (data ?? []).length }
}

// The week before onto the same days and meals of this one, as new meals with
// the same servings and notes, none of them eaten yet. One this week already
// has (the same recipe on the same day and meal) is left out, so copying twice
// adds nothing; so is one whose recipe this person can't see any more, which
// can't be planned. `found` is how many meals the week before had to copy;
// `ids` are the new ones, for an Undo.
export async function copyPreviousWeek(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<{ found: number; ids: string[] }> {
  const weekStart = fromISODate(weekStartISO)
  const [lastWeek, current] = await Promise.all([
    getWeekPlan(toISODate(addWeeks(weekStart, -1)), roomId),
    getWeekPlan(weekStartISO, roomId),
  ])
  const before = lastWeek.filter((e) => e.recipe_title !== null)
  const key = (date: string, slot: string, recipeId: string) => `${date} ${slot} ${recipeId}`
  const have = new Set(current.map((e) => key(e.plan_date, e.meal_slot, e.recipe_id)))
  const rows = before
    .map((e) => ({
      recipe_id: e.recipe_id,
      plan_date: toISODate(addWeeks(fromISODate(e.plan_date), 1)),
      meal_slot: e.meal_slot,
      servings: e.servings,
      room_id: roomId,
      note: e.note,
    }))
    .filter((r) => !have.has(key(r.plan_date, r.meal_slot, r.recipe_id)))
  if (rows.length === 0) return { found: before.length, ids: [] }
  const supabase = await createClient()
  const { data, error } = await supabase.from('meal_plan_entries').insert(rows).select('id')
  if (error) throw error
  return { found: before.length, ids: (data ?? []).map((r: { id: string }) => r.id) }
}

// What was on the plan in the weeks before this one: which recipe, which day.
async function plannedBefore(weekStartISO: string, roomId: string | null): Promise<{ plan_date: string; recipe_id: string }[]> {
  const supabase = await createClient()
  const q = supabase
    .from('meal_plan_entries')
    .select('plan_date, recipe_id')
    .gte('plan_date', toISODate(addWeeks(fromISODate(weekStartISO), -WEEKS_BACK)))
    .lt('plan_date', weekStartISO)
    .order('plan_date', { ascending: false })
  const { data, error } = await (roomId ? q.eq('room_id', roomId) : q.is('room_id', null))
  if (error) throw error
  return data ?? []
}

// Tops each chosen meal of the week up to so many dishes with recipes picked
// at random (see planRandomFill): from the plan's own recipes, or those of them
// the filter lets through (see toPickFrom), each for as many people as the
// recipe serves. It reads the week as it is now, so a meal someone else just
// filled isn't filled twice over. `ids` are the new meals, for an Undo;
// `recipes` is how many there were to pick from.
export async function fillWeekAtRandom(
  weekStartISO: string,
  roomId: string | null,
  filter: RecipeFilter,
  options: Omit<FillOptions, 'lately'>,
): Promise<{ ids: string[]; recipes: number }> {
  const [current, before, all] = await Promise.all([
    getWeekPlan(weekStartISO, roomId), plannedBefore(weekStartISO, roomId), listLibraryRecipes(roomId),
  ])
  const recipes = toPickFrom(all, filter)
  const serves = new Map(recipes.map((r) => [r.id, r.servings]))
  const rows = planRandomFill(current, [...serves.keys()], { ...options, lately: weeksSince(weekStartISO, before) }).map((pick) => ({
    recipe_id: pick.recipeId,
    plan_date: pick.planDate,
    meal_slot: pick.slot,
    servings: serves.get(pick.recipeId) || 1,
    room_id: roomId,
    note: null,
  }))
  if (rows.length === 0) return { ids: [], recipes: recipes.length }
  const supabase = await createClient()
  const { data, error } = await supabase.from('meal_plan_entries').insert(rows).select('id')
  if (error) throw error
  return { ids: (data ?? []).map((r: { id: string }) => r.id), recipes: recipes.length }
}

// Puts what every meal of the week takes on the plan's shopping list, all in one
// go: a week that can't be added leaves the list as it was. Not for a meal
// ticked as eaten, which has nothing left to buy; nor for one whose recipe this
// person can't see any more (it was moved to someone's own recipes), which is
// counted in `missing`.
export async function addWeekToShoppingList(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<{ meals: number; missing: number }> {
  const supabase = await createClient()
  const days = weekDays(fromISODate(weekStartISO)).map(toISODate)
  const q = supabase
    .from('meal_plan_entries')
    .select('servings, recipes(id, servings, ingredients(name, quantity, unit))')
    .gte('plan_date', days[0])
    .lte('plan_date', days[days.length - 1])
    .is('eaten_at', null)
  const { data, error } = await (roomId ? q.eq('room_id', roomId) : q.is('room_id', null))
  if (error) throw error
  const planned = (data ?? []) as unknown as { servings: number; recipes: MealToShopFor['recipe'] | null }[]
  const meals = planned.flatMap(({ servings, recipes: recipe }) => (recipe ? [{ recipe, servings }] : []))
  await addToList(roomId, additionsFor(meals))
  return { meals: meals.length, missing: planned.length - meals.length }
}
