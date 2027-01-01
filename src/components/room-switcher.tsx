'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Check, ChevronDown, Users } from 'lucide-react'
import type { Room } from '@/lib/db-types'
import { samePage } from '@/lib/nav-pages'
import { useCurrentRoomId } from '@/lib/use-current-room-id'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
import { InvitesWaiting } from '@/components/invites-waiting'
import { useT } from '@/components/i18n-provider'

interface RoomSwitcherProps {
  rooms: Room[]
  roomId?: string | null
  // How many invites wait for an answer, on the page to manage rooms.
  invites?: number
}

export function RoomSwitcher({ rooms, roomId, invites = 0 }: RoomSwitcherProps) {
  const hookRoomId = useCurrentRoomId()
  const t = useT()
  // An explicit prop (even null = personal) wins over the URL-derived value.
  const currentRoomId = roomId !== undefined ? roomId : hookRoomId
  const currentRoom = currentRoomId ? rooms.find((r) => r.id === currentRoomId) : null
  const currentLabel = currentRoom ? currentRoom.name : t('nav.mine')

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'min-w-0 shrink gap-1')}
      >
        <span className="truncate">{currentLabel}</span>
        <InvitesWaiting n={invites} dot />
        <ChevronDown className="size-3.5 shrink-0 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto max-w-80 min-w-(--anchor-width)">
        <RoomItems rooms={rooms} roomId={currentRoomId} invites={invites} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// What's your own, each of your rooms, and the page to manage them: here, and in
// a phone's menu (MobileMenu). Each leads to the page they're on, of its own:
// from your shopping list to the room's.
export function RoomItems({ rooms, roomId, invites }: {
  rooms: Room[]
  // The one they're in, or null among their own.
  roomId: string | null
  invites: number
}) {
  const t = useT()
  const pathname = usePathname()
  const week = useSearchParams().get('week')
  return (
    <>
      {[{ id: null, name: t('nav.mine') }, ...rooms].map(({ id, name }) => {
        const active = id === roomId
        return (
          <DropdownMenuItem
            key={id ?? 'mine'}
            render={<Link href={samePage(pathname, id, week)} />}
            className={cn('wrap-anywhere', active && 'font-semibold')}
          >
            {name}
            {active && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        )
      })}
      <DropdownMenuSeparator />
      <DropdownMenuItem render={<Link href="/rooms" />} className="whitespace-nowrap">
        <Users /> {t('nav.manageRooms')}
        <InvitesWaiting n={invites} className="ml-auto" />
      </DropdownMenuItem>
    </>
  )
}
