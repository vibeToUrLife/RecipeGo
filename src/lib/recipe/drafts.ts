import { blankValues, type RecipeFormValues } from '@/lib/recipe/form-values'
import { uuid } from '@/lib/uuid'

// What's typed in the recipe form is kept on this phone as it's typed, till it's
// saved: gone on to another page half way through, or with the app closed, it's
// there again the next time. So it is when a save gets no answer and the page
// has to be loaded again (no signal, a new version of the app out, signed out
// meanwhile).
export interface Draft { key: string; at: number; values: RecipeFormValues }

// They're found by whose they are and what of: a new recipe, or one that's being
// changed. Each form that's open keeps one of its own there, so that the same one
// open in two windows, or one begun beside another that's waiting to be decided
// on, doesn't take its place.
const KEY = 'recipego:draft:'
const keysOf = (owner: string, recipeId: string | null) => `${KEY}${owner}:${recipeId ?? 'new'}:`

// One nobody has gone back to for this long is taken to be given up.
const KEPT_MS = 180 * 24 * 60 * 60_000

// Where the version of the app before this one kept a save that got no answer:
// it may be this one that's loaded after it.
const BEFORE = 'recipego:unsaved-recipe:'

// The newest comes first.
export function drafts(owner: string, recipeId: string | null): Draft[] {
  try {
    dropGivenUp()
    const last = takeLast(owner, recipeId)
    const kept = Object.keys(localStorage).filter((key) => key.startsWith(keysOf(owner, recipeId))).flatMap((key) => read(key) ?? [])
    return [...last, ...kept.sort((one, other) => other.at - one.at)]
  } catch {
    return []
  }
}

// Keeps it in place of `mine`, which is what the form has kept so far, or was
// filled with. If that has been gone on with in another window since, or dropped
// there, it's beside it. Null if it can't be: a phone's storage can be full, or
// closed to us.
export function keepDraft(owner: string, recipeId: string | null, values: RecipeFormValues, mine: Draft | null): Draft | null {
  try {
    const key = mine && isStill(mine) ? mine.key : keysOf(owner, recipeId) + uuid()
    const at = Date.now()
    localStorage.setItem(key, JSON.stringify({ values, at }))
    return { key, at, values }
  } catch {
    return null
  }
}

// Not what another window has made of it since.
export function forgetDraft(mine: Draft | null) {
  try {
    if (mine && isStill(mine)) localStorage.removeItem(mine.key)
  } catch {}
}

// Signing out: the next person to use this phone isn't to find them. Nor does a
// form that's still open keep another as it's left, which it can tell by how
// often this was done since it was opened.
let times = 0
export const timesForgotten = () => times
export function forgetAllDrafts() {
  times++
  for (const [storage, start] of [[() => localStorage, KEY], [() => sessionStorage, BEFORE]] as const) {
    try {
      const kept = storage()
      for (const key of Object.keys(kept)) if (key.startsWith(start)) kept.removeItem(key)
    } catch {}
  }
}

const isStill = ({ key, at }: Draft) => read(key)?.at === at

// What's read back is only taken for a form's values if it is that.
function read(key: string): Draft | null {
  const kept = parsed(localStorage.getItem(key)) as { values?: unknown; at?: unknown } | null
  const values = asValues(kept?.values)
  return values && { key, at: Number(kept!.at) || 0, values }
}
function asValues(kept: unknown): RecipeFormValues | null {
  const values = kept as Partial<RecipeFormValues> | null | undefined
  if (!values || !Array.isArray(values.ingredients) || !Array.isArray(values.steps)) return null
  return { ...blankValues(null), ...values }
}
function parsed(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null')
  } catch {
    return null
  }
}

function takeLast(owner: string, recipeId: string | null): Draft[] {
  const key = BEFORE + (recipeId ?? 'new'), values = asValues(parsed(sessionStorage.getItem(key)))
  sessionStorage.removeItem(key)
  // With no room for it here it's in the form all the same.
  if (values && !keepDraft(owner, recipeId, values, null)) return [{ key: '', at: 0, values }]
  return []
}

function dropGivenUp() {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(KEY)) continue
    const { at = 0 } = (parsed(localStorage.getItem(key)) ?? {}) as { at?: number }
    if (!(Number(at) > Date.now() - KEPT_MS)) localStorage.removeItem(key)
  }
}
