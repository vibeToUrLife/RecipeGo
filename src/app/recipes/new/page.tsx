import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageTitle } from '@/components/page-title'
import { RecipeForm } from '@/components/recipe-form'
import { getSharedRecipe } from '@/lib/data/recipes'
import { getMyId } from '@/lib/data/profile'
import { listMyRooms } from '@/lib/data/rooms'
import { getT } from '@/lib/i18n-server'

// `shared`: someone else's recipe to start from, by its id (components/shared-recipe.tsx).
export default async function NewRecipePage({ searchParams }: { searchParams: Promise<{ room?: string; shared?: string }> }) {
  const { room, shared } = await searchParams
  const site = await headers()
  const link = `https://${site.get('x-forwarded-host') ?? site.get('host')}/recipes/${shared}`
  const [me, rooms, t, imported] = await Promise.all([getMyId(), listMyRooms(), getT(), shared ? getSharedRecipe(shared, link) : null])
  if (shared && !imported) notFound()
  return (
    <>
      <AppNav title={<PageTitle label="form.addRecipe" room={rooms.find((r) => r.id === room)} />} />
      <main className="mx-auto max-w-2xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('form.addRecipe')}</PageHeading>
        <RecipeForm owner={me} rooms={rooms} defaultRoomId={room ?? null} imported={imported} shared={shared} />
      </main>
    </>
  )
}
