import { notFound } from 'next/navigation'
import { getRecipe } from '@/lib/data/recipes'
import { mealsToCook } from '@/lib/data/meal-plan'
import { CookMode } from '@/components/cook-mode'
import { MAX_SERVINGS } from '@/lib/recipe/limits'

// Full-screen cooking view. No AppNav — the point is that nothing competes with
// the current step. `?servings=` carries whatever the detail page's scaler was
// set to, so the quantities you cook from are the ones you were just reading, and
// `?meal=` the planned meal it was started from.
export default async function CookModePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ servings?: string; meal?: string | string[] }>
}) {
  const [{ id }, { servings, meal }] = await Promise.all([params, searchParams])
  const recipe = await getRecipe(id)
  if (!recipe) notFound()
  // Cooking doesn't wait on the plan: without its ✓, if that can't be told.
  const meals = await mealsToCook(recipe.id, String(meal ?? '')).catch(() => [])

  const asked = Number(servings)
  const target = Number.isFinite(asked) && asked >= 1 && asked <= MAX_SERVINGS ? Math.round(asked) : recipe.servings

  return <CookMode recipe={recipe} servings={target} meals={meals} />
}
