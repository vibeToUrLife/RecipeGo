import { CATEGORIES, type Category } from '@/lib/recipe/category'
import type { LibraryRecipe } from '@/lib/db-types'
import { plainly } from '@/lib/food-words'

// Which recipes to look at, or to pick from: all of them, unless it says.
export interface RecipeFilter {
  favourite: boolean
  quick: boolean
  category: Category | null
}

export const NO_FILTER: RecipeFilter = { favourite: false, quick: false, category: null }

type Told = Pick<LibraryRecipe, 'title' | 'prep_minutes' | 'cook_minutes' | 'kind' | 'favourite'>

// The most minutes, prep and cooking together, a quick recipe takes.
export const QUICK_MINUTES = 30

// By its times. One without any says so in its name, if at all: 快手早餐, 10分钟
// 炒面. A name isn't believed over the times: a "quick" stew can take an hour.
export function isQuick({ title, prep_minutes, cook_minutes }: Told): boolean {
  const takes = (prep_minutes ?? 0) + (cook_minutes ?? 0)
  if (takes > 0) return takes <= QUICK_MINUTES
  const said = /(\d{1,3})\s*-?\s*(?:分[钟鐘]|min)/i.exec(title)
  return said ? Number(said[1]) <= QUICK_MINUTES : /快手|\bquick\b/i.test(title)
}

export const matches = (recipe: Told, { favourite, quick, category }: RecipeFilter): boolean =>
  (!favourite || recipe.favourite) && (!quick || isQuick(recipe)) && (!category || recipe.kind === category)

// Whether a search finds a recipe: by its name, or by one of its ingredients,
// which `via` then names, so it's plain why it's there. In simplified characters
// it finds what's written in traditional ones, and the other way round.
export function searched(recipe: Searchable, q: string): { via?: string } | null {
  const needle = plainly(q)
  const at = plainWords(recipe).findIndex((words) => words.includes(needle))
  return at < 0 ? null : at === 0 ? {} : { via: recipe.ingredient_names[at - 1] }
}

type Searchable = Pick<LibraryRecipe, 'title' | 'ingredient_names'>
// Its name and then its ingredients, written plainly: worked out once a recipe,
// not at every letter typed.
const known = new WeakMap<Searchable, string[]>()
function plainWords(recipe: Searchable): string[] {
  const words = known.get(recipe) ?? [recipe.title, ...recipe.ingredient_names].map(plainly)
  known.set(recipe, words)
  return words
}

// The kinds of dish there are among these recipes, in the order they're always
// in. All of one kind is nothing to choose by.
export function kindsAmong(recipes: Told[]): Category[] {
  const kinds = new Set(recipes.map((recipe) => recipe.kind))
  return kinds.size > 1 ? CATEGORIES.filter((kind) => kinds.has(kind)) : []
}

// One read back from where it was kept, or sent by a page: only what it can be.
export function asFilter(value: unknown): RecipeFilter {
  const { favourite, quick, category } = (value && typeof value === 'object' ? value : {}) as Partial<RecipeFilter>
  return { favourite: favourite === true, quick: quick === true, category: CATEGORIES.find((kind) => kind === category) ?? null }
}
