import 'server-only'
import { createClient } from '@/utils/supabase/server'
import { addToList, additionsFor, type MealToShopFor } from '@/lib/data/shopping'
import { listLibraryRecipes } from '@/lib/data/recipes'
import { listPantry } from '@/lib/data/pantry'
import { usedOf, usesOf } from '@/lib/cook/at-home'
import { mealNow, todayISO } from '@/lib/today'
import type { UsedThing } from '@/lib/cook/match'
import { isUuid } from '@/lib/is-uuid'
import { weekDays, fromISODate, toISODate, addWeeks, MEAL_SLOTS, type MealSlot } from '@/lib/plan/week'
import { planRandomFill, toPickFrom, weeksSince, WEEKS_BACK, type FillOptions } from '@/lib/plan/random-fill'
import type { Category } from '@/lib/recipe/category'
import type { RecipeFilter } from '@/lib/recipe/filter'
import { guessCategory } from '@/lib/recipe/guess-category'
import type { LibraryRecipe, MealPlanEntry, MealPlanEntryView } from '@/lib/db-types'

type EntryRow = MealPlanEntry & { recipes: { title: string } | null }
const asView = ({ recipes, ...entry }: EntryRow): MealPlanEntryView => ({ ...entry, recipe_title: recipes?.title ?? null })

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
    // Two dishes of one meal keep their places, whatever's done with them.
    .order('plan_date').order('created_at').order('id')
  q = roomId ? q.eq('room_id', roomId) : q.is('room_id', null)
  const { data, error } = await q
  if (error) throw error
  return ((data ?? []) as EntryRow[]).map(asView)
}

// A dish to eat today.
export interface TodaysMeal {
  id: string
  slot: MealSlot
  servings: number
  note: string | null
  eaten: boolean
  recipe: Pick<LibraryRecipe, 'id' | 'title' | 'image_path' | 'kind'>
  // Whether it says how it's made.
  hasSteps: boolean
}
export interface Today {
  // YYYY-MM-DD
  date: string
  // The meal that's next, by the time it is where they are.
  now: MealSlot
  // In the order they're eaten in.
  meals: TodaysMeal[]
}

// What's on the plan today. Not a dish whose recipe this person can't see any
// more, as it can't be cooked either.
export async function getToday(roomId: string | null = null): Promise<Today> {
  const supabase = await createClient()
  const [date, now] = await Promise.all([todayISO(), mealNow()])
  const q = supabase
    .from('meal_plan_entries')
    .select('id, meal_slot, servings, note, eaten_at, recipes(id, title, image_path, category, ingredients(name), steps(id))')
    .eq('plan_date', date)
    .order('created_at').order('id')
  const { data, error } = await (roomId ? q.eq('room_id', roomId) : q.is('room_id', null))
  if (error) throw error
  type Row = Pick<MealPlanEntryView, 'id' | 'meal_slot' | 'servings' | 'note' | 'eaten_at'> & {
    recipes: { id: string; title: string; image_path: string | null; category: Category | null; ingredients: { name: string }[]; steps: unknown[] } | null
  }
  const meals = ((data ?? []) as unknown as Row[]).flatMap(({ meal_slot: slot, eaten_at, recipes, ...meal }) => {
    if (!recipes) return []
    const { category, ingredients, steps, ...recipe } = recipes
    const kind = category ?? guessCategory(recipe.title, ingredients.map((i) => i.name))
    return [{ ...meal, slot, eaten: !!eaten_at, recipe: { ...recipe, kind }, hasSteps: steps.length > 0 }]
  })
  return { date, now, meals: meals.sort((a, b) => MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot)) }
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

// The meals on the plan that cooking this recipe may be for, in the day's order,
// to tick as eaten once it's done: the one it was started from, or else all
// there is of it today. None that are ticked already.
export async function mealsToCook(
  recipeId: string, mealId?: string,
): Promise<{ id: string; room_id: string | null; meal_slot: MealSlot }[]> {
  const supabase = await createClient()
  const q = supabase.from('meal_plan_entries').select('id, room_id, meal_slot').eq('recipe_id', recipeId).is('eaten_at', null)
  const { data, error } = await (mealId && isUuid(mealId) ? q.eq('id', mealId) : q.eq('plan_date', await todayISO()))
  if (error) throw error
  return ((data ?? []) as { id: string; room_id: string | null; meal_slot: MealSlot }[])
    .sort((a, b) => MEAL_SLOTS.indexOf(a.meal_slot) - MEAL_SLOTS.indexOf(b.meal_slot))
}

// What a planned meal took of what there is at home: the room's, on its plan.
export async function usedByMeal(id: string): Promise<UsedThing[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('meal_plan_entries')
    .select('room_id, recipes(ingredients(name, position))')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  const meal = data as unknown as { room_id: string | null; recipes: { ingredients: { name: string; position: number }[] } | null } | null
  if (!meal?.recipes) return []
  const ingredients = meal.recipes.ingredients.sort((a, b) => a.position - b.position).map((i) => i.name)
  return usedOf(ingredients, await listPantry(meal.room_id))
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

// Takes a planned meal off. What it was, for the Undo and for telling the room;
// null if it had gone already.
export async function removePlanEntry(id: string): Promise<MealPlanEntryView | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('meal_plan_entries').delete().eq('id', id).select('*, recipes(title)')
  if (error) throw error
  return ((data ?? []) as EntryRow[]).map(asView)[0] ?? null
}

// And puts it back as it was: in its old place among that meal's dishes, and
// ticked if it was. It's theirs now, whoever planned it first.
export async function putBackPlanEntry(
  { id, room_id, recipe_id, plan_date, meal_slot, servings, note, eaten_at, created_at }: Omit<MealPlanEntry, 'user_id'>,
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('meal_plan_entries').insert({
    id, room_id, recipe_id, plan_date, meal_slot, servings, note, eaten_at, created_at,
  })
  // It's back already, when "Undo" is tapped twice.
  if (error && error.code !== '23505') throw error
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
async function plannedBefore(
  weekStartISO: string, roomId: string | null,
): Promise<{ plan_date: string; recipe_id: string; eaten_at: string | null }[]> {
  const supabase = await createClient()
  const q = supabase
    .from('meal_plan_entries')
    .select('plan_date, recipe_id, eaten_at')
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
// filled isn't filled twice over. With homeFirst, what uses up what there is at
// home goes first. `ids` are the new meals, for an Undo; `recipes` is how many
// there were to pick from, and `home` how many of the new ones use some of that.
export async function fillWeekAtRandom(
  weekStartISO: string,
  roomId: string | null,
  filter: RecipeFilter,
  { homeFirst = false, ...options }: Omit<FillOptions, 'lately' | 'home'> & { homeFirst?: boolean },
): Promise<{ ids: string[]; recipes: number; home: number }> {
  const [current, before, all, pantry, today] = await Promise.all([
    getWeekPlan(weekStartISO, roomId), plannedBefore(weekStartISO, roomId), listLibraryRecipes(roomId),
    homeFirst ? listPantry(roomId) : [], todayISO(),
  ])
  const recipes = toPickFrom(all, filter)
  const serves = new Map(recipes.map((r) => [r.id, r.servings]))
  const uses = usesOf(all.map(({ id, title, ingredient_names }) => ({ id, title, ingredients: ingredient_names })), pantry)
  const ahead = [...before, ...current].filter((e) => e.plan_date >= today && !e.eaten_at).map((e) => e.recipe_id)
  const picks = planRandomFill(current, [...serves.keys()], {
    ...options, lately: weeksSince(weekStartISO, before), ...(homeFirst && { home: { today, recipes: uses, ahead } }),
  })
  const rows = picks.map((pick) => ({
    recipe_id: pick.recipeId,
    plan_date: pick.planDate,
    meal_slot: pick.slot,
    servings: serves.get(pick.recipeId) || 1,
    room_id: roomId,
    note: null,
  }))
  if (rows.length === 0) return { ids: [], recipes: recipes.length, home: 0 }
  const supabase = await createClient()
  const { data, error } = await supabase.from('meal_plan_entries').insert(rows).select('id')
  if (error) throw error
  return {
    ids: (data ?? []).map((r: { id: string }) => r.id),
    recipes: recipes.length,
    home: picks.filter((pick) => uses.has(pick.recipeId)).length,
  }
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
