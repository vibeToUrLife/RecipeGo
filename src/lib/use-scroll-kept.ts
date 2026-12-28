import { useLayoutEffect } from 'react'

// How far down each page was scrolled last. The same address can be in this
// tab's history more than once: the Navigation API, where there is one, tells
// which it is, by its place there. (Not by its key: in WebKit, so on an iPhone,
// a page gone back to has another one than before.)
const scrolled = new Map<string, number>()
const here = () => {
  const { navigation } = window as { navigation?: { currentEntry: { index: number } | null } }
  return `${navigation?.currentEntry?.index} ${window.location.href}`
}

// The page gone back (or forward) to last, rather than opened anew.
let goneTo: string | null = null
const gone = () => { goneTo = here() }

// Going back to the page finds it scrolled to where it was. The browser sees to
// that itself while the page is still at hand; but once something was changed (a
// heart tapped, food put on the shopping list) it's fetched anew, and by the
// time it's there the browser has settled for the foot of its loading screen.
export function useScrollKept() {
  useLayoutEffect(() => {
    const page = here()
    const at = scrolled.get(page)
    if (at && goneTo === page) window.scrollTo({ top: at, behavior: 'instant' })
    // Added once only, however often this runs. As a capturing one it's called
    // before the router's, which may have the page there at once.
    window.addEventListener('popstate', gone, { capture: true })
    // Noted as it's scrolled, not on leaving: by then parts of the page are gone.
    // On going back the browser scrolls for the next page with this one still up.
    const note = () => { if (here() === page) scrolled.set(page, window.scrollY) }
    window.addEventListener('scroll', note, { passive: true })
    return () => {
      window.removeEventListener('scroll', note)
      if (goneTo === page) goneTo = null
    }
  }, [])
}
