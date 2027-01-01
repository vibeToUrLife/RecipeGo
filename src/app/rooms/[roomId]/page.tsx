import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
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
      <AppNav />
      <main className="mx-auto max-w-5xl px-4 py-4 lg:py-6">
        <h1 className="mb-2 font-serif text-lg text-primary lg:mb-4 lg:text-2xl">{room.name}</h1>
        <TodayCard {...today} recipes={recipes} roomId={roomId} />
        <RecipeLibrary recipes={recipes} roomId={roomId} />
      </main>
    </>
  )
}
