import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageTitle } from '@/components/page-title'
import { WeekPlanner } from '@/components/week-planner'
import { getRoom } from '@/lib/data/rooms'
import { getWeekPlan } from '@/lib/data/meal-plan'
import { listLibraryRecipes } from '@/lib/data/recipes'
import { isAnyToUseUp } from '@/lib/data/pantry'
import { getWeekStartsOn } from '@/lib/data/profile'
import { weekToOpen } from '@/lib/plan/week'
import { thisWeekISO } from '@/lib/today'
import { getT } from '@/lib/i18n-server'

export default async function RoomPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ roomId: string }>
  searchParams: Promise<{ week?: string }>
}) {
  const { roomId } = await params
  const { week } = await searchParams
  const weekStartsOn = await getWeekStartsOn()
  const todayWeekISO = await thisWeekISO(weekStartsOn)
  const weekStartISO = weekToOpen(week, todayWeekISO, weekStartsOn)

  const [room, entries, recipes, atHome, t] = await Promise.all([
    getRoom(roomId), getWeekPlan(weekStartISO, roomId), listLibraryRecipes(roomId), isAnyToUseUp(roomId), getT(),
  ])
  if (!room) notFound()
  return (
    <>
      <AppNav roomId={roomId} title={<PageTitle label="nav.plan" room={room} />} />
      <main className="mx-auto max-w-3xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('plan.roomTitle', { room: room.name })}</PageHeading>
        <WeekPlanner weekStartISO={weekStartISO} todayWeekISO={todayWeekISO} entries={entries} recipes={recipes} roomId={roomId} weekStartsOn={weekStartsOn} atHome={atHome} />
      </main>
    </>
  )
}
