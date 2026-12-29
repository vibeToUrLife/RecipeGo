import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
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
      <AppNav />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <section className="mb-6 rounded-2xl bg-banner p-6 text-primary-foreground shadow-sm">
          <p className="text-xs font-medium uppercase tracking-widest">{t('rooms.cookEyebrow', { room: room.name })}</p>
          <h1 className="mt-1 font-serif text-3xl">{t('cook.title')}</h1>
          <p className="mt-2 max-w-prose text-sm">
            {t('cook.introRoom')}
          </p>
        </section>
        <CookPlanner recipes={cook} hasRecipes={recipes.length > 0} ideas={ideasFrom(cook)} atHome={homeRows(atHome)} listed={listed} roomId={roomId} mine={homeRows(mine)} />
      </main>
    </>
  )
}
