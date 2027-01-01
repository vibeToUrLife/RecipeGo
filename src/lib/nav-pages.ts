// The app's main pages, in the order its navigation has them: the pills in a
// computer's header (components/nav-links.tsx), and the bar at the foot of a
// phone's screen (components/bottom-nav.tsx). They're your own or, inside a
// room, the room's, so that its ingredients and shopping list stay apart from
// yours. A room has its members too, last, so the others keep their places.
export interface NavPage {
  href: string
  // What it's called, by its key in lib/i18n.ts.
  label: string
}

// Your own shopping list, or a room's.
export const listPath = (roomId?: string | null) => `${roomId ? `/rooms/${roomId}` : ''}/shopping-list`

// The plan, likewise.
export const planPath = (roomId?: string | null) => `${roomId ? `/rooms/${roomId}` : ''}/plan`

export function navPages(roomId: string | null): NavPage[] {
  const base = roomId ? `/rooms/${roomId}` : ''
  return [
    // home=1, as "/" alone goes to the room used last.
    { href: base || '/?home=1', label: 'nav.recipes' },
    { href: planPath(roomId), label: 'nav.plan' },
    { href: `${base}/cook`, label: 'nav.ingredients' },
    { href: listPath(roomId), label: 'nav.shoppingList' },
    ...(roomId ? [{ href: `${base}/members`, label: 'rooms.members' }] : []),
  ]
}

// The same page of another room's, or of your own (null), for changing from one
// to the other: the plan leads to the plan, on the week its address asks for.
// Where it has none like the one they're on (a recipe, or a room's members), its
// recipes.
const EACH_HAS = ['/plan', '/cook', '/shopping-list', '/spin']
export function samePage(pathname: string, roomId: string | null, week?: string | null): string {
  const page = pathname.replace(/^\/rooms\/[^/]+/, '')
  const there = EACH_HAS.includes(page) || (roomId !== null && page === '/members')
  if (!there) return navPages(roomId)[0].href
  return `${roomId ? `/rooms/${roomId}` : ''}${page}${page === '/plan' && week ? `?week=${encodeURIComponent(week)}` : ''}`
}

export const isPage = ({ href }: NavPage, pathname: string) => pathname === href.split('?')[0]

// Writing a recipe takes the whole screen: whatever else there is to press there
// (the bar at the foot, an invitation to answer) would leave the page, and what
// was typed with it.
export const isWriting = (pathname: string): boolean => /^\/recipes\/(new|[^/]+\/edit)$/.test(pathname)
