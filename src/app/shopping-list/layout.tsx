import type { ReactNode } from 'react'
import { RememberCollection } from '@/components/remember-collection'
import { OwnRealtime } from '@/components/room-realtime'
import { renderedAt } from '@/lib/rendered-at'

// As your own plan has it (app/plan/layout.tsx).
export default function ShoppingListLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <OwnRealtime renderedAt={renderedAt()} />
      <RememberCollection value="personal" />
      {children}
    </>
  )
}
