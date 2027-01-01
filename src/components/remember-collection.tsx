'use client'
import { useEffect } from 'react'

// UUID or the literal "personal" — no escaping needed. 1-year, path=/.
const remember = (value: string) => {
  document.cookie = `last_collection=${value}; path=/; max-age=31536000; samesite=lax`
}

// Opened afresh, "/" leads to the room used last. Gone back to from that room,
// it's your own recipes, which is what was there: said before the page is asked
// for again, as it is once something has been changed.
const back = () => {
  if (location.pathname === '/') remember('personal')
}

// Persists which "collection" the user is viewing — a room id, or "personal" —
// so opening the site fresh returns them there (see lib/last-collection.ts). On
// every page of a room's, and all but a recipe's of your own. Set client-side
// because server components can't write cookies; read server-side.
export function RememberCollection({ value }: { value: string }) {
  useEffect(() => {
    remember(value)
    // Added once only, however often this runs, and for good: it's for the page
    // that's gone to, as this one is left. Capturing, it's before the router's.
    window.addEventListener('popstate', back, { capture: true })
  }, [value])
  return null
}
