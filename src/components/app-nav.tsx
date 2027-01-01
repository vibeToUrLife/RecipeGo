import type { ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { listMyPendingInvites, listMyRooms } from '@/lib/data/rooms'
import { HeaderBar } from '@/components/header-bar'
import { InviteBanner } from '@/components/invite-banner'
import { RoomSwitcher } from '@/components/room-switcher'
import { BottomNav } from '@/components/bottom-nav'
import { NavLinks } from '@/components/nav-links'
import { MobileMenu } from '@/components/mobile-menu'
import { SignOutButton } from '@/components/sign-out-button'
import { PushSync } from '@/components/push-sync'

// Pages that know their room (e.g. a recipe's detail/edit page) can pass
// roomId so the nav keeps the room context even when it isn't in the URL. `title`
// is what a phone's header says of the page (PageTitle); one that starts with a
// photo says it on that, and the header lies on it.
export async function AppNav({ roomId, title, overPhoto }: { roomId?: string | null; title?: ReactNode; overPhoto?: boolean } = {}) {
  const [myRooms, invites] = await Promise.all([listMyRooms(), listMyPendingInvites()])
  return (
    <>
      <PushSync />
      <HeaderBar
        roomId={roomId}
        title={title}
        overPhoto={overPhoto}
        links={
          <>
            <RoomSwitcher rooms={myRooms} roomId={roomId} invites={invites.length} />
            <NavLinks roomId={roomId} />
            <SignOutButton className={buttonVariants({ variant: 'ghost', size: 'sm' })} />
          </>
        }
        menu={<MobileMenu rooms={myRooms} roomId={roomId} invites={invites.length} />}
      />
      <InviteBanner invites={invites} overPhoto={overPhoto} />
      <BottomNav roomId={roomId} />
    </>
  )
}
