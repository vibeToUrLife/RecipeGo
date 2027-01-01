'use client'
import { useEffect, type ComponentType } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, CalendarDays, Users } from 'lucide-react'
import { BasketIcon, CartIcon } from '@/components/icons'
import { useLocale, useT } from '@/components/i18n-provider'
import { isPage, isWriting, navPages } from '@/lib/nav-pages'
import { useCurrentRoomId } from '@/lib/use-current-room-id'
import { useKeyboardUp } from '@/lib/use-keyboard-up'
import { cn } from '@/lib/utils'

// Each page's icon, and a shorter name where the bar has no room for its own.
const LOOKS: Record<string, { Icon: ComponentType<{ className?: string }>; short?: string }> = {
  'nav.recipes': { Icon: BookOpen },
  'nav.plan': { Icon: CalendarDays },
  'nav.ingredients': { Icon: BasketIcon },
  'nav.shoppingList': { Icon: CartIcon, short: 'nav.shopping' },
  'rooms.members': { Icon: Users },
}

// Part of the recipes, at an address of its own: one of them, or the cards that
// pick one.
const AMONG_RECIPES = /^\/recipes\/|\/spin$/

// Whose pages it led to last: a room's id, null for your own, or undefined
// before it has been anywhere.
let last: string | null | undefined

// The tab they're on, tapped again, goes to the top of its page.
function toTop() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: still ? 'instant' : 'smooth' })
}

// The main pages on a phone, at the foot of the screen, where a thumb reaches
// them. A computer's header has them (NavLinks), so from lg up it's not there.
// The page's end, and toasts, keep clear of it (--pinned-foot, app/globals.css).
export function BottomNav({ roomId: roomIdProp, loading = false }: {
  // Pages that know their room can say so (a recipe's does), when it isn't in
  // the URL; even null = personal wins over that.
  roomId?: string | null
  // On a page that's still on its way (components/skeletons.tsx).
  loading?: boolean
}) {
  const pathname = usePathname()
  const hookRoomId = useCurrentRoomId()
  const typing = useKeyboardUp()
  const t = useT()
  const locale = useLocale()
  // A recipe's address doesn't say whose it is. Till its page does, the bar
  // stays as it was or, when that's the first page opened, has nothing on it.
  const unsaid = loading && pathname.startsWith('/recipes/')
  const roomId = unsaid ? last : roomIdProp !== undefined ? roomIdProp : hookRoomId
  useEffect(() => { last = roomId }, [roomId])

  if (isWriting(pathname)) return null
  const pages = roomId === undefined ? [] : navPages(roomId)
  return (
    <nav
      aria-label={t('nav.pages')}
      data-bottom-nav
      hidden={typing}
      className="fixed inset-x-0 bottom-[calc(var(--foot)-var(--foot-most))] z-15 border-t bg-card pb-(--foot-most) print:hidden lg:hidden"
    >
      <ul className="mx-auto flex h-(--bottom-nav) max-w-lg">
        {pages.map((page, i) => {
          const { Icon, short } = LOOKS[page.label]
          const here = isPage(page, pathname) ? 'page' : i === 0 && AMONG_RECIPES.test(pathname) ? true : undefined
          return (
            <li key={page.label} className="min-w-0 flex-1">
              <Link
                href={page.href}
                onClick={here === 'page' ? toTop : undefined}
                aria-current={here}
                // As an app's own would: no zooming in on two quick taps, nor a
                // look at the link on a long press.
                className={cn(
                  'flex h-full touch-manipulation flex-col items-center justify-center gap-0.5 rounded-md -outline-offset-2 select-none [-webkit-touch-callout:none] active:bg-muted low:flex-row',
                  here ? 'font-semibold text-primary' : 'text-muted-foreground',
                )}
              >
                <span className={cn('flex h-6 w-12 items-center justify-center rounded-full', here && 'bg-primary/12')}>
                  <Icon className="size-5" />
                </span>
                {/* No bigger than there's room for five of. */}
                <span className={cn('max-w-full truncate text-[min(0.6875rem,3.4vw)]/4', locale === 'zh' && 'text-[min(0.6875rem,4.6vw)]/4')}>{t(short ?? page.label)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
