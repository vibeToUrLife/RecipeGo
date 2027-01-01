import { listLibraryRecipes } from '@/lib/data/recipes'
import { getToday } from '@/lib/data/meal-plan'
import { AppNav } from '@/components/app-nav'
import { PageTitle } from '@/components/page-title'
import { RecipeLibrary } from '@/components/recipe-library'
import { RememberCollection } from '@/components/remember-collection'
import { OwnRealtime } from '@/components/room-realtime'
import { TodayCard } from '@/components/today-card'
import { getT } from '@/lib/i18n-server'
import { renderedAt } from '@/lib/rendered-at'

// A fresh visit lands in the room used last instead: the proxy sends it there
// (utils/supabase/middleware.ts) before this page is rendered.
export default async function HomePage() {
  const at = renderedAt()
  const [recipes, today, t] = await Promise.all([listLibraryRecipes(), getToday(), getT()])
  return (
    <>
      {/* Landing here means personal is the active collection now. */}
      <RememberCollection value="personal" />
      <OwnRealtime renderedAt={at} />
      <AppNav title={<PageTitle label="nav.myRecipes" />} />
      <main className="mx-auto max-w-5xl px-4 pt-2 pb-6 lg:pt-6">
        <h1 className="sr-only max-lg:hidden">{t('nav.myRecipes')}</h1>
        <TodayCard {...today} recipes={recipes} />
        <RecipeLibrary recipes={recipes} />
      </main>
    </>
  )
}
