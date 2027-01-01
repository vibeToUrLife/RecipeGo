import type { ComponentProps, ReactNode } from 'react'
import Link from 'next/link'
import { BackButton } from '@/components/back-button'
import { BrandMark } from '@/components/icons'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'

// The header. A computer's has the app's name and, from a request of their own,
// the links; a phone's what page this is, and a menu with the rest, as the pages
// are at the foot of its screen (BottomNav). It's the same on every page, and
// stays where it is while the next one loads (components/skeletons.tsx).
export function HeaderBar({ roomId, title, overPhoto = false, links, menu, ...header }: {
  // Pages that know their room can say so (AppNav), when it isn't in the URL.
  roomId?: string | null
  // On a phone: a PageTitle.
  title?: ReactNode
  // On a phone it lies on the photo the page starts with (app/globals.css).
  overPhoto?: boolean
  links: ReactNode
  menu: ReactNode
} & Pick<ComponentProps<'header'>, 'inert'>) {
  return (
    <header {...header} data-over-photo={overPhoto || undefined} className="group/header edge-to-edge sticky top-0 z-20 bg-background/88 backdrop-blur-lg print:hidden">
      <div className="@container mx-auto max-w-5xl">
        <div className="flex min-h-15 items-center justify-between gap-x-3 px-4 lg:@max-[56rem]:flex-wrap">
          {/* On a computer it's a long room name that gives way, not the app's. On
              a small one with bigger letters, that goes too. */}
          <div className="flex min-w-0 items-center gap-3 lg:shrink-0 lg:gap-2">
            <BackButton roomId={roomId} />
            {title}
            <Link href="/" className="flex min-h-11 items-center gap-2 text-lg font-bold tracking-[-0.01em] max-lg:hidden">
              <BrandMark className="size-7" />
              <span className="@min-[56rem]:@max-[61rem]:sr-only">RecipeGo</span>
            </Link>
          </div>
          {/* As narrow on a big touch screen, for the room's name to have room. With
              letters bigger than that, they have a line of their own. */}
          <nav className="flex min-w-0 items-center justify-end gap-1.5 *:gap-1 *:px-3 *:text-[0.8125rem] max-lg:hidden @max-[56rem]:order-last @max-[56rem]:w-full @max-[56rem]:flex-wrap @max-[56rem]:justify-start @max-[56rem]:pb-2">
            {links}
          </nav>
          <div className="flex shrink-0 items-center gap-2 max-lg:hidden">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
          {menu}
        </div>
      </div>
    </header>
  )
}
