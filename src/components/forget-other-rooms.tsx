'use client'
import { useEffect } from 'react'
import { keepOnlyRooms } from '@/lib/offline-list'

// On the page of their rooms, where leaving or deleting one leads: the shopping
// lists this phone keeps for offline are of these rooms only.
export function ForgetOtherRooms({ rooms }: { rooms: string[] }) {
  const ids = rooms.join()
  useEffect(() => keepOnlyRooms(ids.split(',')), [ids])
  return null
}
