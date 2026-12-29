import { useEffect, useState } from 'react'

// How each room's list of something was looked at last (none: your own): what was
// typed in its search, say, so it's still that way after a look at one of its
// recipes. For as long as this page stays loaded, and half an hour at most: a
// phone keeps an app open for days, and by then a search left in it would only
// seem to have lost the other recipes.
const HALF_AN_HOUR = 30 * 60_000

export interface KeptLooks<T> {
  last: (roomId: string | null) => T
  keep: (roomId: string | null, look: T) => void
}

export function keptLooks<T>(first: T): KeptLooks<T> {
  const looks = new Map<string | null, { look: T; at: number }>()
  return {
    last: (roomId) => {
      const last = looks.get(roomId)
      return last && Date.now() - last.at < HALF_AN_HOUR ? last.look : first
    },
    keep: (roomId, look) => { looks.set(roomId, { look, at: Date.now() }) },
  }
}

// The way a list is looked at now, kept as it changes, and once more on leaving,
// so the time it's kept for runs from then.
export function useKeptLook<T>(looks: KeptLooks<T>, roomId: string | null) {
  const [look, setLook] = useState(() => looks.last(roomId))
  useEffect(() => {
    looks.keep(roomId, look)
    return () => looks.keep(roomId, look)
  }, [looks, roomId, look])
  return [look, setLook] as const
}
