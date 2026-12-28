'use client'
import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import type { Room } from '@/lib/db-types'
import { useCurrentRoomId } from '@/lib/use-current-room-id'
import { useT } from '@/components/i18n-provider'
import { InvitesWaiting } from '@/components/invites-waiting'
import { RoomItems } from '@/components/room-switcher'
import { useSignOut } from '@/components/sign-out-button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// A finger's height for each.
const item = 'px-3 py-2.5'

// The hamburger menu, below lg, where the header has no room for the rooms and
// signing out; the pages are at the foot of the screen (BottomNav). Pages that
// know their room (a recipe's, say) can pass roomId, when it isn't in the URL.
// `invites` is how many wait for an answer, on the page to manage rooms.
export function MobileMenu({ rooms, roomId, invites = 0 }: { rooms: Room[]; roomId?: string | null; invites?: number }) {
  const [open, setOpen] = useState(false)
  const hookRoomId = useCurrentRoomId()
  const { leaving, leave } = useSignOut()
  const t = useT()

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={invites ? `${t('nav.menu')} (${t('invite.waiting', { n: invites })})` : t('nav.menu')}
        className="relative flex items-center rounded-md p-2 text-foreground hover:bg-muted lg:hidden"
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
        {!open && <InvitesWaiting n={invites} dot className="absolute top-1 right-1 ring-2 ring-card" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-56">
        {/* An explicit prop (even null = personal) wins over the URL-derived value. */}
        <RoomItems rooms={rooms} roomId={roomId !== undefined ? roomId : hookRoomId} invites={invites} className={item} />
        <DropdownMenuSeparator />
        <DropdownMenuItem closeOnClick={false} disabled={leaving} onClick={leave} className={item}>{t('nav.signOut')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
