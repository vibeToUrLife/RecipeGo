import { AppNav } from '@/components/app-nav'
import { listRecipesWithIngredients } from '@/lib/data/recipes'
import { listPantry } from '@/lib/data/pantry'
import { ingredientUniverse } from '@/lib/cook/match'
import { CookPlanner } from '@/components/cook-planner'
import { getLocale, getT } from '@/lib/i18n-server'

export default async function CookPage() {
  const t = await getT()
  const [recipes, atHome] = await Promise.all([listRecipesWithIngredients(), listPantry()])
  const universe = ingredientUniverse(recipes, await getLocale())
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <section className="mb-6 rounded-2xl bg-banner p-6 text-primary-foreground shadow-sm">
          <p className="text-xs font-medium uppercase tracking-widest">{t('cook.eyebrow')}</p>
          <h1 className="mt-1 font-serif text-3xl">{t('cook.title')}</h1>
          <p className="mt-2 max-w-prose text-sm">
            {t('cook.intro')}
          </p>
        </section>
        <CookPlanner recipes={recipes} universe={universe} atHome={atHome} />
      </main>
    </>
  )
}
