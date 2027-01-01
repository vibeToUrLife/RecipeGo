import { listLibraryRecipes } from '@/lib/data/recipes'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageIntro, PageTitle } from '@/components/page-title'
import { RememberCollection } from '@/components/remember-collection'
import { RecipeDraw } from '@/components/recipe-draw'
import { getT } from '@/lib/i18n-server'

export default async function SpinPage() {
  const [recipes, t] = await Promise.all([listLibraryRecipes(), getT()])
  return (
    <>
      <RememberCollection value="personal" />
      <AppNav title={<PageTitle label="draw.button" />} />
      <main className="mx-auto max-w-3xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('draw.button')}</PageHeading>
        <PageIntro label="draw.subtitle" />
        <RecipeDraw recipes={recipes} roomId={null} />
      </main>
    </>
  )
}
