import { AppNav } from '@/components/app-nav'
import { WeekPlanner } from '@/components/week-planner'
import { getWeekPlan } from '@/lib/data/meal-plan'
import { listLibraryRecipes } from '@/lib/data/recipes'
import { isAnyToUseUp } from '@/lib/data/pantry'
import { getWeekStartsOn } from '@/lib/data/profile'
import { weekToOpen } from '@/lib/plan/week'
import { thisWeekISO } from '@/lib/today'
import { getT } from '@/lib/i18n-server'

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>
}) {
  const { week } = await searchParams
  const weekStartsOn = await getWeekStartsOn()
  const todayWeekISO = await thisWeekISO(weekStartsOn)
  const weekStartISO = weekToOpen(week, todayWeekISO, weekStartsOn)

  const [entries, recipes, atHome, t] = await Promise.all([
    getWeekPlan(weekStartISO), listLibraryRecipes(), isAnyToUseUp(), getT(),
  ])
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-3xl px-4 py-4 lg:py-6">
        {/* On a phone the bar at its foot says so. */}
        <h1 className="mb-4 font-serif text-2xl text-primary max-lg:not-print:sr-only">{t('plan.title')}</h1>
        <WeekPlanner weekStartISO={weekStartISO} todayWeekISO={todayWeekISO} entries={entries} recipes={recipes} roomId={null} weekStartsOn={weekStartsOn} atHome={atHome} />
      </main>
    </>
  )
}
