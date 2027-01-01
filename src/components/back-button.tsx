'use client'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useT } from '@/components/i18n-provider'
import { isPage, navPages } from '@/lib/nav-pages'
import { useCurrentRoomId } from '@/lib/use-current-room-id'
import { cn } from '@/lib/utils'

// Whether there's a page of the app to go back to: not when this one was opened
// on its own, from a notification or a link. Browsers without the Navigation API
// only tell how many pages there are.
function canGoBack(): boolean {
  return (window as { navigation?: { canGoBack: boolean } }).navigation?.canGoBack ?? window.history.length > 1
}

// Whether the page before this one, in this tab, was that. Browsers without the
// Navigation API don't tell.
function cameFrom(path: string): boolean {
  const { navigation } = window as { navigation?: { entries(): { url: string | null }[]; currentEntry: { index: number } | null } }
  const before = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url
  return !!before && new URL(before).pathname === path
}

// On a phone just the arrow, in a round of its own like the menu's (MobileMenu).
const ROUND = 'relative max-lg:size-10 max-lg:bg-secondary max-lg:px-0 max-lg:after:absolute max-lg:after:-inset-0.5 max-lg:hover:bg-accent max-lg:group-data-over-photo/header:glass'

// Pages that know their recipe's room (detail/edit) pass roomId so "back" lands
// on the right recipe list.
export function BackButton({ roomId: roomIdProp }: { roomId?: string | null } = {}) {
  const router = useRouter()
  const pathname = usePathname()
  const t = useT()
  const hookRoomId = useCurrentRoomId()
  const roomId = roomIdProp !== undefined ? roomIdProp : hookRoomId

  // Top-level lists have no back button: the personal home and a room's recipe
  // page (you got there from the switcher, so there's nowhere to go "back" to).
  if (pathname === '/' || /^\/rooms\/[^/]+$/.test(pathname)) return null

  const label = <><ChevronLeft className="max-lg:size-6 max-lg:-ml-0.5" /> <span className="max-lg:sr-only">{t('common.back')}</span></>
  // Where the page before this one is the one it leads to, or another that leads
  // here, it goes back there, which finds the page as it was left: a list scrolled
  // to where it was. A new one starts at its top.
  const back = (href: string, others: string[] = []) => (
    <Button asChild variant="ghost" size="sm" className={ROUND}>
      <Link
        href={href}
        onNavigate={(e) => {
          if (![href.split('?')[0], ...others].some(cameFrom)) return
          e.preventDefault()
          router.back()
        }}
      >
        {label}
      </Link>
    </Button>
  )

  // Editing a recipe → back to that recipe.
  const editMatch = pathname.match(/^\/recipes\/([^/]+)\/edit$/)
  if (editMatch) return back(`/recipes/${editMatch[1]}`)

  // Any other recipe page (detail, new) → back to the recipe list it belongs to
  // ("/" alone would go to the room used last), or to the cards it was drawn from,
  // or what there is at home to cook it with.
  const base = roomId ? `/rooms/${roomId}` : ''
  const list = base || '/?home=1'
  if (pathname.startsWith('/recipes/')) return back(list, [`${base}/spin`, `${base}/cook`])

  // Everything else → normal browser back, or to the recipes without one. A page
  // that's in the bar at the foot of a phone's screen (BottomNav) has none there:
  // the bar is the way on from it.
  const inBar = navPages(roomId).some((page) => isPage(page, pathname))
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => (canGoBack() ? router.back() : router.push(list))}
      aria-label={t('common.back')}
      className={cn(ROUND, inBar && 'max-lg:hidden')}
    >
      {label}
    </Button>
  )
}
