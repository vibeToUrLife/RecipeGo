import type { ReactNode } from 'react'
import { OwnRealtime } from '@/components/room-realtime'

// Keeps your own shopping list live across your devices and tabs, as your plan
// is.
export default function ShoppingListLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <OwnRealtime />
      {children}
    </>
  )
}
