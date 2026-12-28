import type { Locale } from '@/lib/i18n'

export interface RecipeIngredients {
  id: string
  title: string
  room_id: string | null
  ingredients: string[]
}

export interface CookMatch {
  id: string
  title: string
  room_id: string | null
  total: number
  missing: string[]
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

// These sort by the language of the page. Left to itself, sorting goes by that of
// the machine: a page drawn by the server came out in another order in a Chinese
// browser, which then drew it all over again.

/** Distinct ingredient names across all recipes, with a display label (first-seen casing), sorted. */
export function ingredientUniverse(recipes: RecipeIngredients[], locale: Locale): string[] {
  const seen = new Map<string, string>() // normalized -> display
  for (const r of recipes) {
    for (const raw of r.ingredients) {
      const n = normalizeIng(raw)
      if (n && !seen.has(n)) seen.set(n, raw.trim())
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, locale))
}

/**
 * Split recipes into "ready" (you have every ingredient) and "almost"
 * (missing 1–3 ingredients AND you already have at least one of them, so an
 * empty pantry never makes a recipe "almost"). Recipes with no ingredients are
 * skipped. `have` is the list of ingredient names the user currently has.
 */
export function matchRecipes(
  recipes: RecipeIngredients[],
  have: string[],
  locale: Locale,
): { ready: CookMatch[]; almost: CookMatch[] } {
  const haveSet = new Set(have.map(normalizeIng))
  const ready: CookMatch[] = []
  const almost: CookMatch[] = []

  for (const r of recipes) {
    const unique = [...new Set(r.ingredients.map(normalizeIng).filter((n) => n.length > 0))]
    if (unique.length === 0) continue
    const missing = unique.filter((n) => !haveSet.has(n))
    const match: CookMatch = { id: r.id, title: r.title, room_id: r.room_id, total: unique.length, missing }
    if (missing.length === 0) ready.push(match)
    // "almost" only if you're missing 1–3 AND already have at least one of them
    else if (missing.length <= 3 && missing.length < unique.length) almost.push(match)
  }

  ready.sort((a, b) => a.title.localeCompare(b.title, locale))
  almost.sort((a, b) => a.missing.length - b.missing.length || a.title.localeCompare(b.title, locale))
  return { ready, almost }
}
