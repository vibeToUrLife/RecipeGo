import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageIntro, PageTitle } from '@/components/page-title'
import { getRoom } from '@/lib/data/rooms'
import { listLibraryRecipes } from '@/lib/data/recipes'
import { RecipeDraw } from '@/components/recipe-draw'
import { getT } from '@/lib/i18n-server'

export default async function RoomSpinPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params
  const [room, recipes, t] = await Promise.all([getRoom(roomId), listLibraryRecipes(roomId), getT()])
  if (!room) notFound()
  return (
    <>
      <AppNav roomId={roomId} title={<PageTitle label="draw.button" room={room} />} />
      <main className="mx-auto max-w-3xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('draw.roomTitle', { room: room.name })}</PageHeading>
        <PageIntro label="draw.subtitle" />
        <RecipeDraw recipes={recipes} roomId={roomId} />
      </main>
    </>
  )
}
