import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { RecipeForm } from '@/components/recipe-form'
import { getSharedRecipe } from '@/lib/data/recipes'
import { listMyRooms } from '@/lib/data/rooms'
import { getT } from '@/lib/i18n-server'

// `shared`: someone else's recipe to start from, by its id (components/shared-recipe.tsx).
export default async function NewRecipePage({ searchParams }: { searchParams: Promise<{ room?: string; shared?: string }> }) {
  const { room, shared } = await searchParams
  const site = await headers()
  const link = `https://${site.get('x-forwarded-host') ?? site.get('host')}/recipes/${shared}`
  const [rooms, t, imported] = await Promise.all([listMyRooms(), getT(), shared ? getSharedRecipe(shared, link) : null])
  if (shared && !imported) notFound()
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-4 font-serif text-2xl text-primary">{t('form.addRecipe')}</h1>
        <RecipeForm rooms={rooms} defaultRoomId={room ?? null} imported={imported} shared={shared} />
      </main>
    </>
  )
}
