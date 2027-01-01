import { Suspense, type ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { RoomRealtime } from '@/components/room-realtime'
import { RememberCollection } from '@/components/remember-collection'
import { getRoom } from '@/lib/data/rooms'
import { isUuid } from '@/lib/is-uuid'
import { renderedAt } from '@/lib/rendered-at'

export default async function RoomLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ roomId: string }>
}) {
  const at = renderedAt()
  const { roomId } = await params
  if (!isUuid(roomId)) notFound()
  return (
    <>
      <RoomRealtime roomId={roomId} renderedAt={at} />
      {/* By itself, for the page not to wait for it. */}
      <Suspense>
        <RememberRoom roomId={roomId} />
      </Suspense>
      {children}
    </>
  )
}

// Opening the app leads to the room used last, so not one that only a link says
// there is, or that isn't theirs: that would be forgotten for it.
async function RememberRoom({ roomId }: { roomId: string }) {
  return (await getRoom(roomId)) && <RememberCollection value={roomId} />
}
