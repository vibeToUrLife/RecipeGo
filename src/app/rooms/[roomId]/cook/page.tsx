import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageIntro, PageTitle } from '@/components/page-title'
import { getRoom } from '@/lib/data/rooms'
import { listRecipesWithIngredients } from '@/lib/data/recipes'
import { listPantry } from '@/lib/data/pantry'
import { listedFor } from '@/lib/data/shopping'
import { cookRecipes, homeRows, ideasFrom } from '@/lib/cook/at-home'
import { CookPlanner } from '@/components/cook-planner'
import { getT } from '@/lib/i18n-server'

export default async function RoomCookPage({ params }: { params: Promise<{ roomId: string }> }) {
  const t = await getT()
  const { roomId } = await params
  const [room, recipes, atHome, mine, listed] = await Promise.all([
    getRoom(roomId),
    listRecipesWithIngredients(roomId),
    listPantry(roomId),
    listPantry(),
    listedFor(roomId).catch(() => ({})),
  ])
  if (!room) notFound()
  const cook = cookRecipes(recipes)
  return (
    <>
      <AppNav title={<PageTitle label="nav.ingredients" room={room} />} />
      <main className="mx-auto max-w-5xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('cook.roomTitle', { room: room.name })}</PageHeading>
        <PageIntro label="cook.introRoom" />
        <CookPlanner recipes={cook} hasRecipes={recipes.length > 0} ideas={ideasFrom(cook)} atHome={homeRows(atHome)} listed={listed} roomId={roomId} mine={homeRows(mine)} />
      </main>
    </>
  )
}
