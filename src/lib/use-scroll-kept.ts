import { useLayoutEffect } from 'react'
import { here, isGoneBackTo, useGoneBack } from '@/lib/gone-back'

// How far down each page was scrolled last.
const scrolled = new Map<string, number>()

// Going back to the page finds it scrolled to where it was. The browser sees to
// that itself while the page is still at hand; but once something was changed (a
// heart tapped, food put on the shopping list) it's fetched anew, and by the
// time it's there the browser has settled for the foot of its loading screen.
export function useScrollKept() {
  useLayoutEffect(() => {
    const page = here()
    const at = scrolled.get(page)
    if (at && isGoneBackTo()) window.scrollTo({ top: at, behavior: 'instant' })
    // Noted as it's scrolled, not on leaving: by then parts of the page are gone.
    // On going back the browser scrolls for the next page with this one still up.
    const note = () => { if (here() === page) scrolled.set(page, window.scrollY) }
    window.addEventListener('scroll', note, { passive: true })
    return () => window.removeEventListener('scroll', note)
  }, [])
  useGoneBack()
}
