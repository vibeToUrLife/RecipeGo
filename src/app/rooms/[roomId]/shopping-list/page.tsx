import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { RoomSubNav } from '@/components/room-subnav'
import { ShoppingListView } from '@/components/shopping-list-view'
import { getRoom } from '@/lib/data/rooms'
import { getShoppingList } from '@/lib/data/shopping'
import { listPantry } from '@/lib/data/pantry'
import { createClient } from '@/utils/supabase/server'
import { getT } from '@/lib/i18n-server'
import { CartIcon } from '@/components/icons'

export default async function RoomShoppingListPage({
  params,
}: {
  params: Promise<{ roomId: string }>
}) {
  const { roomId } = await params
  const supabase = await createClient()
  const [room, items, atHome, { data: { user } }, t] = await Promise.all([
    getRoom(roomId), getShoppingList(roomId), listPantry(roomId), supabase.auth.getUser(), getT(),
  ])
  if (!room) notFound()

  // When this was rendered, so a copy kept for offline can tell it's old.
  // eslint-disable-next-line react-hooks/purity -- a server page renders once per request
  const renderedAt = Date.now()
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-4 flex items-center gap-2 font-serif text-2xl wrap-anywhere text-primary"><CartIcon className="size-6" />{t('shop.roomTitle', { room: room.name })}</h1>
        <RoomSubNav roomId={roomId} />
        <ShoppingListView items={items} atHome={atHome} roomId={roomId} userId={user?.id} renderedAt={renderedAt} />
      </main>
    </>
  )
}
