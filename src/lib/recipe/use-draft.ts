import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { forgetDraft, keepDraft, timesForgotten, type Draft } from '@/lib/recipe/drafts'
import { sameValues, typedValues, type RecipeFormValues } from '@/lib/recipe/form-values'

// How long after the last letter it's kept, so not every one of them is.
const SOON_MS = 400

// Keeps what's in a recipe's form on the phone as it's typed (lib/recipe/drafts.ts),
// for as long as it's another recipe than the one it was opened with (`start`).
// It's kept once more as they leave, whichever way: to another page, another
// app, or by closing this one.
export function useDraft(owner: string, recipeId: string | null, form: RefObject<HTMLFormElement | null>, start: RecipeFormValues) {
  // Null while there's nothing to keep.
  const [kept, setKept] = useState<'kept' | 'full' | null>(null)
  const it = useRef({
    form: null as HTMLFormElement | null,
    start,
    // What this form has kept, or has been filled with.
    mine: null as Draft | null,
    touched: false,
    over: false,
    forgotten: 0,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  })
  useEffect(() => { it.current.start = start }, [start])

  const keep = useCallback(() => {
    const now = it.current
    clearTimeout(now.timer)
    // Not touched, there's nothing to keep.
    if (!now.form || !now.touched || now.over || now.forgotten !== timesForgotten()) return
    const values = typedValues(new FormData(now.form))
    if (sameValues(values, now.start)) {
      forgetDraft(now.mine)
      now.mine = null
      return setKept(null)
    }
    // Only what's new: what has been kept may have been saved in another window
    // since, and isn't to come back from this one as it's left.
    if (now.mine && JSON.stringify(now.mine.values) === JSON.stringify(values)) return setKept('kept')
    const mine = keepDraft(owner, recipeId, values, now.mine)
    if (mine) now.mine = mine
    setKept(mine ? 'kept' : 'full')
  }, [owner, recipeId])

  const keepSoon = useCallback(() => {
    it.current.touched = true
    clearTimeout(it.current.timer)
    it.current.timer = setTimeout(keep, SOON_MS)
  }, [keep])

  // The form's been filled with this one, or is to be written anew.
  const goOnWith = useCallback((mine: Draft | null) => {
    clearTimeout(it.current.timer)
    Object.assign(it.current, { mine, touched: false })
    setKept(mine && 'kept')
  }, [])

  // Nothing of it's wanted any more: it's been saved (`over`, whatever comes of the
  // page after that), or given up.
  const drop = useCallback((over: boolean) => {
    forgetDraft(it.current.mine)
    goOnWith(null)
    it.current.over = over
  }, [goOnWith])

  useEffect(() => {
    const el = it.current.form = form.current!
    it.current.forgotten = timesForgotten()
    const hidden = () => { if (document.visibilityState === 'hidden') keep() }
    el.addEventListener('input', keepSoon)
    el.addEventListener('change', keepSoon)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', keep)
    return () => {
      el.removeEventListener('input', keepSoon)
      el.removeEventListener('change', keepSoon)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', keep)
      keep()
    }
  }, [form, keep, keepSoon])

  // It would be gone with the page: the browser asks before that.
  useEffect(() => {
    if (kept !== 'full') return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [kept])

  return { kept, keep, keepSoon, goOnWith, drop }
}
