import type { ComponentProps, ReactNode } from 'react'
import Link from 'next/link'
import { BackButton } from '@/components/back-button'
import { BrandMark } from '@/components/icons'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'

// The header, around the two things in it that have to be fetched first: the
// links a computer has there, and a phone's menu. All else is the same on every
// page, and stays where it is while the next one loads (components/skeletons.tsx).
export function HeaderBar({ roomId, links, menu, ...header }: {
  // Pages that know their room can say so (AppNav), when it isn't in the URL.
  roomId?: string | null
  links: ReactNode
  menu: ReactNode
} & Pick<ComponentProps<'header'>, 'inert'>) {
  return (
    <header {...header} className="edge-to-edge sticky top-0 z-20 border-b bg-card/80 backdrop-blur print:hidden">
      <nav className="@container mx-auto flex min-h-15 max-w-5xl items-center justify-between gap-2 px-4">
        {/* On a computer it's a long room name that gives way, not the app's.
            On a narrow phone, and on a small computer with big letters, the
            app's goes, all of it at once: with no room beside the egg it's on
            a second line, which is cut off. */}
        <div className="flex min-w-0 items-center gap-1 lg:shrink-0 lg:gap-2">
          <BackButton roomId={roomId} />
          <Link href="/" className="flex min-h-11 min-w-0 items-center font-serif text-xl font-semibold text-primary">
            <span className="flex h-7 min-w-7 flex-wrap gap-x-2 overflow-hidden leading-7 lg:@max-[56rem]:w-7">
              <BrandMark className="size-7 shrink-0" />
              <span>RecipeGo</span>
            </span>
          </Link>
        </div>
        <div className="flex min-w-0 items-center justify-end gap-2 text-sm max-lg:shrink-0">
          {/* Desktop: full inline nav (below lg, the pages are at the foot of the screen — BottomNav).
              As narrow on a big touch screen, for the room's name to have room. */}
          <div className="hidden min-w-0 items-center gap-2 *:gap-1 *:px-2.5 *:text-[0.8rem] lg:flex">{links}</div>
          {/* Always visible (compact) */}
          <ThemeToggle />
          <LanguageSwitcher />
          {/* Mobile: the rest in a hamburger */}
          {menu}
        </div>
      </nav>
    </header>
  )
}
