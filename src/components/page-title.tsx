'use client'
import { useEffect, type ReactNode } from 'react'
import { useT } from '@/components/i18n-provider'
import { useCurrentRoomId } from '@/lib/use-current-room-id'
import { cn } from '@/lib/utils'

// The rooms whose pages have been open, by their ids, for the next page of one to
// have its name in the header while it's still on its way.
const names = new Map<string, string>()

const TITLE = 'block truncate text-[1.625rem]/[1.23] font-bold tracking-[-0.02em]'

// What page this is, in a phone's header, where a computer's has the app's name
// (components/header-bar.tsx): by its key in lib/i18n.ts or, without one, by its
// room's name. A page in a room has that above it. `loading`: the page is still on
// its way (components/skeletons.tsx), and its room is known by the address alone.
// That's no heading, as the page brings one: the first in a page kept for offline
// is what it's called there (public/sw.js).
export function PageTitle({ label, room, loading = false }: {
  label?: string
  room?: { id: string; name: string }
  loading?: boolean
}) {
  const t = useT()
  const here = useCurrentRoomId()
  useEffect(() => { if (room) names.set(room.id, room.name) }, [room])

  const inRoom = loading ? !!here : !!room
  const name = room?.name ?? names.get(here ?? '') ?? ''
  const shimmer = (className: string) => <span className={cn('block animate-pulse rounded-md bg-shimmer', className)} />
  const Title = loading ? 'div' : 'h1'
  if (!label) return <Title className="min-w-0 lg:hidden">{name ? <span className={TITLE}>{name}</span> : shimmer('h-7 w-32')}</Title>
  return (
    <Title className="min-w-0 lg:hidden">
      {inRoom && (name
        ? <><span className="block truncate text-xs/[1.33] font-medium tracking-normal text-muted-foreground">{name}</span><span className="sr-only"> — </span></>
        : shimmer('mb-1 h-3 w-20'))}
      <span className={cn(TITLE, inRoom && 'text-[1.375rem]/[1.27]')}>{t(label)}</span>
    </Title>
  )
}

// What the page is for, in a line or two under its name: the same on the page and
// while that's still on its way.
export function PageIntro({ label }: { label: string }) {
  const t = useT()
  return <p className="mb-5 max-w-prose text-[0.9375rem] text-muted-foreground lg:-mt-3">{t(label)}</p>
}

// And on the page itself, on a computer and on paper.
export function PageHeading({ children }: { children: ReactNode }) {
  return <h1 className="mb-5 text-3xl wrap-anywhere max-lg:not-print:hidden print:mb-3 print:text-2xl">{children}</h1>
}
