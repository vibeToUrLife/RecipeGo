import { AppNav } from '@/components/app-nav'
import { listRecipesWithIngredients } from '@/lib/data/recipes'
import { listPantry } from '@/lib/data/pantry'
import { listedFor } from '@/lib/data/shopping'
import { cookRecipes, homeRows, ideasFrom } from '@/lib/cook/at-home'
import { CookPlanner } from '@/components/cook-planner'
import { RememberCollection } from '@/components/remember-collection'
import { getT } from '@/lib/i18n-server'

export default async function CookPage() {
  const t = await getT()
  const [recipes, atHome, listed] = await Promise.all([listRecipesWithIngredients(), listPantry(), listedFor(null).catch(() => ({}))])
  const cook = cookRecipes(recipes)
  return (
    <>
      <RememberCollection value="personal" />
      <AppNav />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <section className="mb-6 rounded-2xl bg-banner p-6 text-primary-foreground shadow-sm">
          <p className="text-xs font-medium uppercase tracking-widest">{t('cook.eyebrow')}</p>
          <h1 className="mt-1 font-serif text-3xl">{t('cook.title')}</h1>
          <p className="mt-2 max-w-prose text-sm">
            {t('cook.intro')}
          </p>
        </section>
        <CookPlanner recipes={cook} hasRecipes={recipes.length > 0} ideas={ideasFrom(cook)} atHome={homeRows(atHome)} listed={listed} />
      </main>
    </>
  )
}
