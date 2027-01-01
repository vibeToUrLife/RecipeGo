import { AppNav } from '@/components/app-nav'
import { PageHeading, PageIntro, PageTitle } from '@/components/page-title'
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
      <AppNav title={<PageTitle label="nav.ingredients" />} />
      <main className="mx-auto max-w-5xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('nav.ingredients')}</PageHeading>
        <PageIntro label="cook.intro" />
        <CookPlanner recipes={cook} hasRecipes={recipes.length > 0} ideas={ideasFrom(cook)} atHome={homeRows(atHome)} listed={listed} />
      </main>
    </>
  )
}
