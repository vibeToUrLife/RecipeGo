import 'server-only'
import { createClient } from '@/utils/supabase/server'
import { addRecipeToList } from '@/lib/data/shopping'
import { listRecipes } from '@/lib/data/recipes'
import { weekDays, fromISODate, toISODate, addWeeks, type MealSlot } from '@/lib/plan/week'
import { planRandomFill, type FillOptions } from '@/lib/plan/random-fill'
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
    recipe_title: recipes?.title ?? '',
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

export async function updatePlanServings(id: string, servings: number): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('meal_plan_entries').update({ servings }).eq('id', id)
  if (error) throw error
}

// Set (or clear, with null) the note on a planned meal.
export async function updatePlanNote(id: string, note: string | null): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('meal_plan_entries').update({ note }).eq('id', id)
  if (error) throw error
}

// Move an entry to a different day and/or meal slot.
export async function movePlanEntry(
  id: string,
  planDate: string,
  slot: MealSlot,
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('meal_plan_entries')
    .update({ plan_date: planDate, meal_slot: slot })
    .eq('id', id)
  if (error) throw error
}

// Tick a planned meal as eaten (stamped with when), or untick it. It stays on
// the plan either way.
export async function setPlanEntryEaten(id: string, eaten: boolean): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('meal_plan_entries')
    .update({ eaten_at: eaten ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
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
  if (ids.length === 0) return
  const supabase = await createClient()
  const { error } = await supabase.from('meal_plan_entries').delete().in('id', ids)
  if (error) throw error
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
// adds nothing. `found` is how many meals the week before had; `ids` are the
// new ones, for an Undo.
export async function copyPreviousWeek(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<{ found: number; ids: string[] }> {
  const weekStart = fromISODate(weekStartISO)
  const [before, current] = await Promise.all([
    getWeekPlan(toISODate(addWeeks(weekStart, -1)), roomId),
    getWeekPlan(weekStartISO, roomId),
  ])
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

// Tops each chosen meal of the week up to so many dishes with recipes picked
// at random (see planRandomFill): from the plan's own recipes, the ones its
// "add" offers, each for as many people as the recipe serves. It reads the week
// as it is now, so a meal someone else just filled isn't filled twice over.
// `ids` are the new meals, for an Undo; `recipes` is how many there were to
// pick from.
export async function fillWeekAtRandom(
  weekStartISO: string,
  roomId: string | null,
  options: FillOptions,
): Promise<{ ids: string[]; recipes: number }> {
  const [current, recipes] = await Promise.all([getWeekPlan(weekStartISO, roomId), listRecipes(roomId)])
  const serves = new Map(recipes.map((r) => [r.id, r.servings]))
  const rows = planRandomFill(current, [...serves.keys()], options).map((pick) => ({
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

// Push every planned meal in the week that hasn't been eaten yet into the
// shopping list. addRecipeToList derives the scope (personal vs room) from each
// recipe's own room_id and re-merges the unchecked food rows, so we call it
// sequentially per entry.
export async function addWeekToShoppingList(
  weekStartISO: string,
  roomId: string | null = null,
): Promise<{ meals: number }> {
  // A meal ticked as eaten has nothing left to buy. Rows from a database without
  // the eaten_at column yet have no stamp, so they all count.
  const entries = (await getWeekPlan(weekStartISO, roomId)).filter((e) => !e.eaten_at)
  for (const e of entries) {
    await addRecipeToList(e.recipe_id, e.servings)
  }
  return { meals: entries.length }
}
