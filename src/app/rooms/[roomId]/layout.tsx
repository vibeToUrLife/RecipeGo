import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { RoomRealtime } from '@/components/room-realtime'
import { RememberCollection } from '@/components/remember-collection'
import { isUuid } from '@/lib/is-uuid'

export default async function RoomLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ roomId: string }>
}) {
  const { roomId } = await params
  if (!isUuid(roomId)) notFound()
  return (
    <>
      <RoomRealtime roomId={roomId} />
      <RememberCollection value={roomId} />
      {children}
    </>
  )
}
