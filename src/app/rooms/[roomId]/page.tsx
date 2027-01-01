import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageTitle } from '@/components/page-title'
import { RecipeLibrary } from '@/components/recipe-library'
import { TodayCard } from '@/components/today-card'
import { getToday } from '@/lib/data/meal-plan'
import { getRoom } from '@/lib/data/rooms'
import { listLibraryRecipes } from '@/lib/data/recipes'

export default async function RoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>
}) {
  const { roomId } = await params
  const [room, recipes, today] = await Promise.all([getRoom(roomId), listLibraryRecipes(roomId), getToday(roomId)])
  if (!room) notFound()

  return (
    <>
      <AppNav title={<PageTitle room={room} />} />
      <main className="mx-auto max-w-5xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{room.name}</PageHeading>
        <TodayCard {...today} recipes={recipes} roomId={roomId} />
        <RecipeLibrary recipes={recipes} roomId={roomId} />
      </main>
    </>
  )
}
