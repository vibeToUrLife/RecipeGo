import { useLayoutEffect } from 'react'

type Navigation = EventTarget & { currentEntry: { index: number } | null }
const navigation = () => (window as { navigation?: Navigation }).navigation

// Which page of this tab's history is up. The same address can be in it more than
// once: the Navigation API, where there is one, tells which it is, by its place
// there. (Not by its key: in WebKit, so on an iPhone, a page gone back to has
// another one than before.)
export const here = () => `${navigation()?.currentEntry?.index} ${window.location.href}`

let goneTo: string | null = null
const gone = () => { goneTo = here() }
const changed = (e: Event) => { if ((e as Event & { navigationType?: string }).navigationType === 'traverse') gone() }

// Whether the page that's up, or coming up, has been gone back (or forward) to,
// rather than opened anew. Only for a page with useGoneBack: nothing else is told.
export const isGoneBackTo = () => goneTo !== null && goneTo === here()

export function useGoneBack() {
  useLayoutEffect(() => {
    const page = here()
    // Each is added once only, however often this runs. A page that's still at hand
    // is up as soon as the router hears of it, by popstate, and in Chrome that's
    // before anyone who listens later: its Navigation API tells sooner.
    navigation()?.addEventListener('currententrychange', changed)
    window.addEventListener('popstate', gone, { capture: true })
    return () => { if (goneTo === page) goneTo = null }
  }, [])
}
