import { notFound } from 'next/navigation'
import { getRecipe } from '@/lib/data/recipes'
import { getMyId } from '@/lib/data/profile'
import { listMyRooms } from '@/lib/data/rooms'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageTitle } from '@/components/page-title'
import { RecipeForm } from '@/components/recipe-form'
import { DeleteRecipeButton } from '@/components/delete-recipe-button'
import { getT } from '@/lib/i18n-server'

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [recipe, me, rooms, t] = await Promise.all([getRecipe(id), getMyId(), listMyRooms(), getT()])
  if (!recipe) notFound()
  return (
    <>
      <AppNav roomId={recipe.room_id} title={<PageTitle label="form.editRecipe" room={rooms.find((r) => r.id === recipe.room_id)} />} />
      <main className="mx-auto max-w-2xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('form.editRecipe')}</PageHeading>
        <RecipeForm owner={me} recipe={recipe} rooms={rooms}>
          <div className="flex justify-end pt-4">
            <DeleteRecipeButton recipeId={id} />
          </div>
        </RecipeForm>
      </main>
    </>
  )
}
