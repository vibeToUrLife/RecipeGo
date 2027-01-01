import { listLibraryRecipes } from '@/lib/data/recipes'
import { AppNav } from '@/components/app-nav'
import { RememberCollection } from '@/components/remember-collection'
import { RecipeDraw } from '@/components/recipe-draw'
import { getT } from '@/lib/i18n-server'
import { DiceIcon } from '@/components/icons'

export default async function SpinPage() {
  const [recipes, t] = await Promise.all([listLibraryRecipes(), getT()])
  return (
    <>
      <RememberCollection value="personal" />
      <AppNav />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <section className="mb-6 rounded-2xl bg-banner p-6 text-primary-foreground shadow-sm">
          <DiceIcon className="block size-5 opacity-90" />
          <h1 className="mt-1 font-serif text-3xl">{t('draw.title')}</h1>
          <p className="mt-2 text-sm">{t('draw.subtitle')}</p>
        </section>
        <RecipeDraw recipes={recipes} roomId={null} />
      </main>
    </>
  )
}
