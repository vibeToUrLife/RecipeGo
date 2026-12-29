import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { listMyPendingInvites, listMyRooms } from '@/lib/data/rooms'
import { InviteBanner } from '@/components/invite-banner'
import { RoomSwitcher } from '@/components/room-switcher'
import { BackButton } from '@/components/back-button'
import { BottomNav } from '@/components/bottom-nav'
import { NavLinks } from '@/components/nav-links'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'
import { MobileMenu } from '@/components/mobile-menu'
import { SignOutButton } from '@/components/sign-out-button'
import { BrandMark } from '@/components/icons'
import { PushSync } from '@/components/push-sync'

// Pages that know their room (e.g. a recipe's detail/edit page) can pass
// roomId so the nav keeps the room context even when it isn't in the URL.
export async function AppNav({ roomId }: { roomId?: string | null } = {}) {
  const [myRooms, invites] = await Promise.all([listMyRooms(), listMyPendingInvites()])
  return (
    <>
      <header className="edge-to-edge sticky top-0 z-20 border-b bg-card/80 backdrop-blur print:hidden">
        <PushSync />
        <nav className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          {/* On a computer it's a long room name that gives way, not the app's. */}
          <div className="flex min-w-0 items-center gap-2 lg:shrink-0">
            <BackButton roomId={roomId} />
            <Link href="/" className="flex min-w-0 items-center gap-2 font-serif text-xl font-semibold text-primary">
              <BrandMark className="size-7" />
              <span className="truncate">RecipeGo</span>
            </Link>
          </div>
          <div className="flex min-w-0 items-center justify-end gap-2 text-sm max-lg:shrink-0">
            {/* Desktop: full inline nav (below lg, the pages are at the foot of the screen — BottomNav) */}
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <RoomSwitcher rooms={myRooms} roomId={roomId} invites={invites.length} />
              <NavLinks roomId={roomId} />
              <SignOutButton className={buttonVariants({ variant: 'ghost', size: 'sm' })} />
            </div>
            {/* Always visible (compact) */}
            <ThemeToggle />
            <LanguageSwitcher />
            {/* Mobile: the rest in a hamburger */}
            <MobileMenu rooms={myRooms} roomId={roomId} invites={invites.length} />
          </div>
        </nav>
      </header>
      <InviteBanner invites={invites} />
      <BottomNav roomId={roomId} />
    </>
  )
}
