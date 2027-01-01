import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageTitle } from '@/components/page-title'
import { ShoppingListView } from '@/components/shopping-list-view'
import { getRoom } from '@/lib/data/rooms'
import { getShoppingList } from '@/lib/data/shopping'
import { listPantry } from '@/lib/data/pantry'
import { atHomeFor } from '@/lib/cook/at-home'
import { createClient } from '@/utils/supabase/server'
import { getT } from '@/lib/i18n-server'
import { renderedAt } from '@/lib/rendered-at'

export default async function RoomShoppingListPage({
  params,
}: {
  params: Promise<{ roomId: string }>
}) {
  const { roomId } = await params
  const supabase = await createClient()
  const at = renderedAt()
  const [room, items, atHome, { data: { user } }, t] = await Promise.all([
    getRoom(roomId), getShoppingList(roomId), listPantry(roomId), supabase.auth.getUser(), getT(),
  ])
  if (!room) notFound()

  return (
    <>
      <AppNav title={<PageTitle label="nav.shoppingList" room={room} />} />
      <main className="mx-auto max-w-2xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('shop.roomTitle', { room: room.name })}</PageHeading>
        <ShoppingListView items={items} atHome={atHomeFor(items.map((i) => i.name), atHome)} roomId={roomId} userId={user?.id} renderedAt={at} />
      </main>
    </>
  )
}
