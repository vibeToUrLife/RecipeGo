import type { ReactNode } from 'react'
import { RememberCollection } from '@/components/remember-collection'
import { OwnRealtime } from '@/components/room-realtime'
import { renderedAt } from '@/lib/rendered-at'

// Keeps your own plan live across your devices and tabs, and remembers that it's
// your own pages you were on (a room's plan gets both from the room layout).
export default function PlanLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <OwnRealtime renderedAt={renderedAt()} />
      <RememberCollection value="personal" />
      {children}
    </>
  )
}
