import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { getRoom } from '@/lib/data/rooms'
import { listLibraryRecipes } from '@/lib/data/recipes'
import { RecipeDraw } from '@/components/recipe-draw'
import { getT } from '@/lib/i18n-server'
import { DiceIcon } from '@/components/icons'

export default async function RoomSpinPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params
  const [room, recipes, t] = await Promise.all([getRoom(roomId), listLibraryRecipes(roomId), getT()])
  if (!room) notFound()
  return (
    <>
      <AppNav roomId={roomId} />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <section className="mb-6 rounded-2xl bg-banner p-6 text-primary-foreground shadow-sm">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest wrap-anywhere">{room.name} · <DiceIcon className="size-4" /></p>
          <h1 className="mt-1 font-serif text-3xl">{t('draw.title')}</h1>
          <p className="mt-2 text-sm">{t('draw.subtitle')}</p>
        </section>
        <RecipeDraw recipes={recipes} roomId={roomId} />
      </main>
    </>
  )
}
