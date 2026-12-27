import { AppNav } from '@/components/app-nav'
import { RecipeForm } from '@/components/recipe-form'
import { listMyRooms } from '@/lib/data/rooms'
import { getT } from '@/lib/i18n-server'

export default async function NewRecipePage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams
  const rooms = await listMyRooms()
  const t = await getT()
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-4 font-serif text-2xl text-primary">{t('form.addRecipe')}</h1>
        <RecipeForm rooms={rooms} defaultRoomId={room ?? null} />
      </main>
    </>
  )
}
