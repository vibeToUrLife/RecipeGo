import { notFound } from 'next/navigation'
import { getRecipe, getSharedRecipe } from '@/lib/data/recipes'
import { atHomeOf } from '@/lib/data/pantry'
import { AppNav } from '@/components/app-nav'
import { RecipeDetail } from '@/components/recipe-detail'
import { SharedRecipe } from '@/components/shared-recipe'

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const recipe = await getRecipe(id)
  // Not one of theirs: then they were sent the link to it, or it's gone.
  const shared = recipe ? null : await getSharedRecipe(id)
  if (!recipe && !shared) notFound()
  return (
    <>
      <AppNav roomId={recipe?.room_id} />
      <main className="mx-auto max-w-3xl px-4 py-6">
        {recipe ? <RecipeDetail recipe={recipe} atHome={await atHomeOf(recipe)} /> : <SharedRecipe id={id} recipe={shared!} />}
      </main>
    </>
  )
}
