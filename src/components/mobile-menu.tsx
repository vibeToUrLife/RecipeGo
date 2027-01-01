'use client'
import { useState } from 'react'
import { Languages, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import type { Room } from '@/lib/db-types'
import { useCurrentRoomId } from '@/lib/use-current-room-id'
import { useLocale, useT } from '@/components/i18n-provider'
import { InvitesWaiting } from '@/components/invites-waiting'
import { useChooseLanguage } from '@/components/language-switcher'
import { RoomItems } from '@/components/room-switcher'
import { useSignOut } from '@/components/sign-out-button'
import { useDark } from '@/components/theme-toggle'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// The hamburger menu, below lg, with what the header has no room for: the rooms,
// light or dark, the language and signing out. The pages are at the foot of the
// screen (BottomNav). Pages that know their room (a recipe's, say) can pass
// roomId, when it isn't in the URL. `invites` is how many wait for an answer, on
// the page to manage rooms.
export function MobileMenu({ rooms, roomId, invites = 0 }: { rooms: Room[]; roomId?: string | null; invites?: number }) {
  const [open, setOpen] = useState(false)
  const hookRoomId = useCurrentRoomId()
  const { leaving, leave } = useSignOut()
  const t = useT()
  const [dark, flip] = useDark()
  const other = useLocale() === 'zh' ? 'en' : 'zh'
  const choose = useChooseLanguage()

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={invites ? `${t('nav.menu')} (${t('invite.waiting', { n: invites })})` : t('nav.menu')}
        className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary outline-none transition-colors after:absolute after:-inset-0.5 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 group-data-over-photo/header:glass lg:hidden"
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
        {!open && <InvitesWaiting n={invites} dot className="absolute top-0 right-0 ring-2 ring-background" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-60">
        {/* An explicit prop (even null = personal) wins over the URL-derived value. */}
        <RoomItems rooms={rooms} roomId={roomId !== undefined ? roomId : hookRoomId} invites={invites} />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={flip}>{dark ? <Sun /> : <Moon />} {t(dark ? 'theme.light' : 'theme.dark')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => choose(other)}><Languages /> <span lang={other}>{t('lang.' + other)}</span></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem closeOnClick={false} disabled={leaving} onClick={leave}><LogOut /> {t('nav.signOut')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
