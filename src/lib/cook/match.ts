import { byName } from '@/lib/by-name'
import type { Locale } from '@/lib/i18n'
import type { Category } from '@/lib/recipe/category'

// What can be cooked with what there is at home. Which food a name stands for is
// worked out on the server (lib/cook/at-home.ts); here they're only compared.

export interface RecipeIngredients {
  id: string
  title: string
  room_id: string | null
  // Only to show it by: its photo, or the kind of dish it is where it has none.
  image_path?: string | null
  kind?: Category
  ingredients: string[]
}

// Something there is at home, under its normalized name, and how much is left of
// it, in the words of whoever has it.
export interface AtHome {
  name: string
  amount: string | null
}
export const MAX_AMOUNT = 100

/** Normalize an ingredient name for matching (case/whitespace-insensitive). */
export function normalizeIng(name: string): string {
  return name.trim().toLowerCase()
}

// A name to stand on its own.
export const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

// The same, with what to call it for short, the foods it is, and what it goes by:
// two names for one thing (番茄, 西红柿) go by the same, and two things that are both
// of one food (土鸡蛋, 鸡蛋) don't.
export interface HomeRow extends AtHome {
  short: string
  foods: string[]
  keys: string[]
}

// A thing a recipe takes: what to call it, and the foods of which any will do.
export interface CookNeed {
  name: string
  foods: string[]
  optional?: true
}

export interface CookRecipe extends Pick<RecipeIngredients, 'id' | 'title' | 'image_path' | 'kind'> {
  needs: CookNeed[]
  // What it takes of the things every kitchen has: never missing, but there to be
  // picked by whoever has noted one.
  staples: string[]
  // The names of those worth a mention: not salt, but star anise.
  also: string[]
}

export interface CookMatch extends CookRecipe {
  uses: CookNeed[]
  missing: CookNeed[]
}

// A food the recipes take, to say it's at home, by the name most of them have for it.
export interface Idea {
  name: string
  food: string
}

// What tells one thing a recipe takes from another: the foods that will do for it.
export const keyOf = (need: { foods: string[] }) => need.foods.join('|')

// What there is at home. It may be there under several names, each with an amount
// of its own.
export interface HomeThing {
  name: string
  amount: string
  foods: string[]
  keys: string[]
  // The names it's there under.
  names: string[]
  // Looked up by a name that says what it is already.
  said?: true
}

// Something at home that a meal took, and what it's there as, for it to be taken
// off, or put back.
export interface UsedThing {
  name: string
  amount: string
  rows: AtHome[]
}

export function homeThings(rows: Iterable<HomeRow>): HomeThing[] {
  const things = new Map<string, HomeThing>()
  for (const row of rows) {
    const key = [...row.keys].sort().join('+')
    const thing = things.get(key)
    if (!thing) things.set(key, { name: row.short, amount: row.amount ?? '', foods: row.foods, keys: row.keys, names: [row.name] })
    else {
      thing.names.push(row.name)
      thing.amount = [thing.amount, row.amount].filter(Boolean).join(' + ')
      if (row.short.length < thing.name.length) thing.name = row.short
    }
  }
  return [...things.values()]
}

// Those of some things that aren't there yet, under whatever name.
export function notThere<T extends { keys: string[] }>(rows: T[], there: { keys: string[] }[]): T[] {
  const keys = new Set(there.flatMap((row) => row.keys))
  return rows.filter((row) => !row.keys.every((key) => keys.has(key)))
}

// How foods are called says what will do for what (lib/cook/food-names.ts). Any
// sort of a food is as good as another (stock~beef). A kind will do for the food
// as such, and that for any kind of it (fish/cod); one kind for another won't. Of
// pork>rib only the latter is so: pork may be ribs, but ribs aren't just pork.
export const sortless = (food: string) => food.split('~')[0]
const familyOf = (food: string) => food.split(/[/>]/)[0]

// Whether one of some things is this food, or a kind of it. That's less than
// whether it would do for it: with chicken there, wings needn't be.
export const isOneOf = (food: string, things: { foods: string[] }[]) =>
  things.some((thing) => thing.foods.map(sortless).some((its) => its === food || (its.includes('/') && familyOf(its) === food)))

// Whether there's any of some foods in a kitchen that has these.
export function kitchen(foods: Iterable<string>): (any: string[]) => boolean {
  const there = new Set([...foods].map(sortless))
  const families = new Set([...there].filter((food) => !food.includes('>')).map(familyOf))
  return (any) => any.map(sortless).some((food) => there.has(food) || (/[/>]/.test(food) ? there.has(familyOf(food)) : families.has(food)))
}

// The recipes that go with what's at home: those it's all there for, those that
// want up to three things more, and the rest that use something of it. With
// something picked, only those that use it; the more of it they do, the sooner
// they come, then the less they want, then the more they use up.
export function matchRecipes(
  recipes: CookRecipe[],
  atHome: HomeThing[],
  picked: HomeThing[],
  locale: Locale,
): { ready: CookMatch[]; almost: CookMatch[]; more: CookMatch[] } {
  const isThere = kitchen(atHome.flatMap((thing) => thing.foods))
  const wanted = picked.map((thing) => kitchen(thing.foods))
  const inOrder = byName(locale)
  const found = recipes.flatMap((recipe) => {
    const of = wanted.filter((is) => is(recipe.staples) || recipe.needs.some((need) => is(need.foods))).length
    if (picked.length && of === 0) return []
    const uses = recipe.needs.filter((need) => isThere(need.foods))
    const missing = recipe.needs.filter((need) => !need.optional && !isThere(need.foods))
    return missing.length && !uses.length && !of ? [] : [{ of, match: { ...recipe, uses, missing } }]
  }).sort((a, b) =>
    b.of - a.of || a.match.missing.length - b.match.missing.length || b.match.uses.length - a.match.uses.length
    || inOrder(a.match.title, b.match.title)).map(({ match }) => match)
  return {
    ready: found.filter((match) => match.missing.length === 0),
    almost: found.filter((match) => match.missing.length > 0 && match.missing.length <= 3),
    more: found.filter((match) => match.missing.length > 3),
  }
}
