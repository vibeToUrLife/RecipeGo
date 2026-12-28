import { NO_FILTER, type RecipeFilter } from '@/lib/recipe/filter'

// What a list of recipes shows: what's typed in its search, and what's chosen.
export interface Look {
  q: string
  filter: RecipeFilter
}
export const EVERYTHING: Look = { q: '', filter: NO_FILTER }

// How each list was looked at last, by its room (none: your own), so it's still
// that way after a look at one of its recipes. For as long as this page stays
// loaded, and half an hour at most: a phone keeps an app open for days, and by
// then a search left in it would only seem to have lost the other recipes.
const HALF_AN_HOUR = 30 * 60_000
const looks = new Map<string | null, Look & { at: number }>()

export function lastLook(roomId: string | null): Look {
  const last = looks.get(roomId)
  return last && Date.now() - last.at < HALF_AN_HOUR ? { q: last.q, filter: last.filter } : EVERYTHING
}

export function keepLook(roomId: string | null, look: Look) {
  looks.set(roomId, { ...look, at: Date.now() })
}
