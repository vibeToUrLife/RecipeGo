import type { ReactNode } from 'react'
import { OwnRealtime } from '@/components/room-realtime'

// Keeps your own plan live across your devices and tabs (a room's plan gets
// the same from the room layout).
export default function PlanLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <OwnRealtime />
      {children}
    </>
  )
}
