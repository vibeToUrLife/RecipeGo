'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { isPage, navPages } from '@/lib/nav-pages'
import { useCurrentRoomId } from '@/lib/use-current-room-id'
import { useT } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

// The main pages in the header, from lg up; the current one is filled in. Below
// that they're in the bar at the foot of the screen (BottomNav).
export function NavLinks({ roomId: roomIdProp }: { roomId?: string | null } = {}) {
  const hookRoomId = useCurrentRoomId()
  const pathname = usePathname()
  const t = useT()
  // An explicit prop (even null = personal) wins over the URL-derived value.
  const pages = navPages(roomIdProp !== undefined ? roomIdProp : hookRoomId)
  return pages.map((page) => {
    const active = isPage(page, pathname)
    return (
      <Button key={page.label} asChild variant={active ? 'secondary' : 'ghost'} size="sm" className={cn(active ? 'font-semibold' : 'text-muted-foreground hover:text-foreground')}>
        <Link href={page.href} aria-current={active ? 'page' : undefined}>{t(page.label)}</Link>
      </Button>
    )
  })
}
