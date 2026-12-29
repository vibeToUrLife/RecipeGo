import { MEAL_SLOTS, fromISODate, type MealSlot } from '@/lib/plan/week'
import { matches, type RecipeFilter } from '@/lib/recipe/filter'
import type { LibraryRecipe } from '@/lib/db-types'

// Filling the plan at random: each chosen meal of each chosen day is topped up
// to so many dishes with recipes picked by chance. Pure — no I/O, unit-tested;
// lib/data/meal-plan.ts reads the week and saves what this picks.

// The most dishes a meal can be filled to.
export const MAX_PER_MEAL = 8

export interface FillPick {
  planDate: string
  slot: MealSlot
  recipeId: string
}

export interface FillOptions {
  // How many dishes each chosen meal should end up with.
  perMeal: number
  slots: MealSlot[]
  // The days to fill, as YYYY-MM-DD.
  days: string[]
  // Dishes lately taken off a meal, which aren't to go straight back on it:
  // someone who takes a dish off and fills again wants another one.
  avoid?: FillPick[]
  // What was eaten in the weeks before (see weeksSince).
  lately?: Map<string, number>
  // Given, what's at home goes first.
  home?: HomeFirst
}

// What to go by for that.
export interface HomeFirst {
  // The day it is: a day that has passed uses up nothing.
  today: string
  // What each recipe uses of what's at home, and how many things it wants
  // besides; not those that use nothing (see usesOf in lib/cook/at-home.ts).
  recipes: Map<string, { uses: string[]; missing: number }>
  // The recipes of the meals still to come: what they use is spoken for.
  ahead: string[]
}

// The most of those worth keeping track of.
export const MAX_AVOID = 200

// How many weeks back it looks at, for what was eaten lately.
export const WEEKS_BACK = 3

type Planned = { plan_date: string; meal_slot: MealSlot; recipe_id: string }

// How many weeks before the week that starts then each recipe was last on the
// plan: 1 is the week before. One that's on it counts as eaten, ticked or not.
export function weeksSince(weekStartISO: string, before: Pick<Planned, 'plan_date' | 'recipe_id'>[]): Map<string, number> {
  const since = new Map<string, number>()
  const start = fromISODate(weekStartISO).getTime()
  for (const { plan_date, recipe_id } of before) {
    const days = Math.round((start - fromISODate(plan_date).getTime()) / 86_400_000)
    since.set(recipe_id, Math.min(since.get(recipe_id) ?? Infinity, Math.ceil(days / 7)))
  }
  return since
}

// The recipes to pick from. Unless a kind of dish is asked for, one that's no
// meal (a dessert, a drink, a sauce) is left out, as long as there are others.
export function toPickFrom<Recipe extends LibraryRecipe>(recipes: Recipe[], filter: RecipeFilter): Recipe[] {
  const some = recipes.filter((recipe) => matches(recipe, filter))
  const meals = some.filter(({ kind }) => kind !== 'dessert' && kind !== 'drink' && kind !== 'sauce')
  return filter.category || meals.length === 0 ? some : meals
}

// The meals of `before` that aren't where they were in `after`: taken off, or
// moved to another day or meal. What the planner keeps as `avoid`.
export function goneFrom<T extends Planned & { id: string }>(before: T[], after: T[]): FillPick[] {
  const now = new Map(after.map((e) => [e.id, e]))
  return before
    .filter((e) => {
      const still = now.get(e.id)
      return !still || still.plan_date !== e.plan_date || still.meal_slot !== e.meal_slot
    })
    .map((e) => ({ planDate: e.plan_date, slot: e.meal_slot, recipeId: e.recipe_id }))
}

// What to add to a week that has `existing` on it. A meal gets only what it's
// short of, so one that has enough already is left as it is, and filling twice
// adds nothing the second time; nothing is ever taken off.
//
// The picks are random but not careless: a meal never gets a recipe it already
// has (with fewer recipes than perMeal, it gets as many as there are), nor one
// just taken off it while there's another to give; the recipes least used on
// the week go first, so nothing repeats until every recipe has had its turn,
// and of those a dish not on that day yet is taken over one that is, then one
// not eaten lately over one that was, and that over one eaten more lately.
//
// With what's at home first, one that uses some of it is taken before those: if
// nothing else is needed for it, then if up to three things are, then any. What
// one dish uses isn't there for the next, or a dozen eggs would make a week of
// egg dishes; once it's all spoken for, it goes on as ever.
export function planRandomFill(
  existing: Planned[],
  recipeIds: string[],
  { perMeal, slots, days, avoid = [], lately = new Map(), home }: FillOptions,
  random: () => number = Math.random,
): FillPick[] {
  const pool = [...new Set(recipeIds)]
  const takenOff = new Set(avoid.map((a) => `${a.planDate} ${a.slot} ${a.recipeId}`))
  const uses = new Map(pool.map((id) => [id, 0]))
  const inMeal = new Map<string, string[]>()
  const onDay = new Map<string, Set<string>>()
  const note = (date: string, slot: MealSlot, recipeId: string) => {
    const meal = `${date} ${slot}`
    inMeal.set(meal, [...(inMeal.get(meal) ?? []), recipeId])
    onDay.set(date, (onDay.get(date) ?? new Set()).add(recipeId))
    if (uses.has(recipeId)) uses.set(recipeId, uses.get(recipeId)! + 1)
  }
  for (const e of existing) note(e.plan_date, e.meal_slot, e.recipe_id)
  const usesOf = (recipeId: string) => home?.recipes.get(recipeId)?.uses ?? []
  const spokenFor = new Set(home?.ahead.flatMap(usesOf))
  const turn = (recipeId: string) => {
    if (usesOf(recipeId).every((thing) => spokenFor.has(thing))) return 3
    const { missing } = home!.recipes.get(recipeId)!
    return missing === 0 ? 0 : missing <= 3 ? 1 : 2
  }

  const picks: FillPick[] = []
  for (const date of [...new Set(days)]) {
    for (const slot of MEAL_SLOTS) {
      if (!slots.includes(slot)) continue
      for (;;) {
        const has = inMeal.get(`${date} ${slot}`) ?? []
        if (has.length >= perMeal) break
        const notThere = pool.filter((id) => !has.includes(id))
        if (notThere.length === 0) break
        const fresh = notThere.filter((id) => !takenOff.has(`${date} ${slot} ${id}`))
        const free = fresh.length ? fresh : notThere
        const fewest = Math.min(...free.map((id) => uses.get(id)!))
        const leastUsed = free.filter((id) => uses.get(id) === fewest)
        const newToday = leastUsed.filter((id) => !onDay.get(date)?.has(id))
        const either = newToday.length ? newToday : leastUsed
        const ahead = home && date >= home.today
        const first = ahead ? Math.min(...either.map(turn)) : 0
        const next = ahead ? either.filter((id) => turn(id) === first) : either
        const longest = Math.max(...next.map((id) => lately.get(id) ?? Infinity))
        const from = next.filter((id) => (lately.get(id) ?? Infinity) === longest)
        // A random() of exactly 1 would be one past the end.
        const recipeId = from[Math.min(from.length - 1, Math.floor(random() * from.length))]
        picks.push({ planDate: date, slot, recipeId })
        note(date, slot, recipeId)
        if (ahead) for (const thing of usesOf(recipeId)) spokenFor.add(thing)
      }
    }
  }
  return picks
}
