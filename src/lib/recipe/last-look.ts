import { keptLooks } from '@/lib/kept-look'
import { NO_FILTER, type RecipeFilter } from '@/lib/recipe/filter'

// What a list of recipes shows: what's typed in its search, and what's chosen.
export interface Look {
  q: string
  filter: RecipeFilter
}
export const EVERYTHING: Look = { q: '', filter: NO_FILTER }

export const looks = keptLooks(EVERYTHING)
export const { last: lastLook, keep: keepLook } = looks
