'use client'
import Link from 'next/link'
import { useEffect, useOptimistic, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AddMealDialog, type MealSpot } from '@/components/add-meal-dialog'
import { EditMealDialog } from '@/components/edit-meal-dialog'
import { RecipeViewDialog } from '@/components/recipe-view-dialog'
import { RandomFillDialog } from '@/components/random-fill-dialog'
import { PlannedMeal } from '@/components/planned-meal'
import { PlanMenu } from '@/components/plan-menu'
import { CartIcon } from '@/components/icons'
import { askUsedUp, mealTicked } from '@/components/used-up'
import {
  weekDays, startOfWeek, fromISODate, toISODate, addWeeks, dayName, dayOfMonth, weekdayName,
  groupEntriesByDayAndSlot, MEAL_SLOTS, type MealSlot,
} from '@/lib/plan/week'
import { goneFrom, MAX_AVOID, type FillPick } from '@/lib/plan/random-fill'
import { UNDO_MS } from '@/lib/plan/undo'
import { pinnedFoot, pinnedHeight } from '@/lib/pinned-height'
import {
  addWeekToShoppingListAction, clearWeekAction, copyLastWeekAction, putBackPlanEntryAction, removePlanEntriesAction, removePlanEntryAction,
  setPlanEntryEatenAction, updatePlanEntryAction,
} from '@/app/plan/actions'
import { attempt } from '@/lib/attempt'
import { listPath } from '@/lib/nav-pages'
import { keepForOffline } from '@/lib/offline-list'
import { useRequest } from '@/lib/use-request'
import type { LibraryRecipe, MealPlanEntryView } from '@/lib/db-types'
import { useT, useLocale } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

// Within a slot, meals keep the order they were added in (the server only sorts
// by day), so one dropped into a busy slot lands where it will stay. Those of
// one go, at random or from last week, were all added at the same moment: by
// their ids, or a tick on one could have it change places with another.
function byAdded(a: MealPlanEntryView, b: MealPlanEntryView) {
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1
  return a.id < b.id ? -1 : 1
}

// Today by the phone's own clock — the server's can be a day out. Nothing on the
// server and for the hydration render, so the two render alike.
const noSubscribe = () => () => {}
const localToday = () => toISODate(new Date())

// A day, or the names of the meals above them all: a timetable, the whole week of
// which shows at once on a phone. How high a day is at least, --plan-row, is in
// app/globals.css; one with many dishes is higher.
const ROW = 'grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] gap-1.5 sm:grid-cols-[4rem_repeat(3,minmax(0,1fr))] sm:gap-2'

export function WeekPlanner({
  weekStartISO, todayWeekISO, entries, recipes, roomId, weekStartsOn, atHome,
}: {
  weekStartISO: string
  todayWeekISO: string
  entries: MealPlanEntryView[]
  recipes: LibraryRecipe[]
  roomId: string | null
  weekStartsOn: number
  // Whether there's anything at home to choose a dish by.
  atHome: boolean
}) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const [pending, start] = useRequest()
  const [optimistic, setOptimistic] = useOptimistic(entries)
  const [, startMove] = useRequest()
  const [, startEaten] = useRequest()
  const [, startRemove] = useRequest()
  const lastTick = useRef(new Map<string, boolean>())
  const [copying, startCopy] = useRequest()
  const [clearing, startClear] = useRequest()
  const [dropCell, setDropCell] = useState<string | null>(null)
  // The pop-up that's open: a meal's recipe, or what there is to change about it,
  // or a dish to add. It's here rather than with the meal, which is drawn anew in
  // its new place should someone else move it meanwhile, and what was being typed
  // would go with the old one. It goes with its week (below).
  const [popup, setPopup] = useState<{ meal: MealPlanEntryView; edit: boolean } | { add: MealSpot } | null>(null)
  const closePopup = () => setPopup(null)
  const picked = popup && 'meal' in popup ? popup : null
  // As it is now: ticked meanwhile, say, or changed by someone else.
  const open = picked && (optimistic.find((e) => e.id === picked.meal.id) ?? picked.meal)
  // Which dish has gone from which meal of this week while the plan has been
  // open, taken off or moved elsewhere, by anyone: filling at random doesn't
  // put the same one straight back there (RandomFillDialog). Worked out as the
  // week's meals change, and started afresh on another week or plan.
  const [seen, setSeen] = useState({ weekStartISO, roomId, entries, gone: [] as FillPick[] })
  if (seen.entries !== entries || seen.weekStartISO !== weekStartISO || seen.roomId !== roomId) {
    const sameWeek = seen.weekStartISO === weekStartISO && seen.roomId === roomId
    setSeen({
      weekStartISO,
      roomId,
      entries,
      gone: sameWeek ? [...seen.gone, ...goneFrom(seen.entries, entries)].slice(-MAX_AVOID) : [],
    })
    if (!sameWeek) closePopup()
  }
  const base = roomId ? `/rooms/${roomId}/plan` : '/plan'
  const weekStart = fromISODate(weekStartISO)
  const days = weekDays(weekStart)
  const grouped = groupEntriesByDayAndSlot([...optimistic].sort(byAdded))
  const prev = toISODate(addWeeks(weekStart, -1))
  const next = toISODate(addWeeks(weekStart, 1))
  const slotLabel: Record<MealSlot, string> = {
    breakfast: t('plan.breakfast'), lunch: t('plan.lunch'), dinner: t('plan.dinner'),
  }
  // The week in view, shown between the arrows so the label changes as you
  // navigate.
  const weekRangeLabel = `${dayOfMonth(weekStart, locale)} – ${dayOfMonth(days[days.length - 1], locale)}`
  const onCurrentWeek = weekStartISO === todayWeekISO
  const today = useSyncExternalStore(noSubscribe, localToday, () => null)
  const todayInView = days.some((d) => toISODate(d) === today)
  const todayRow = useRef<HTMLDivElement>(null)

  // Arriving at the week with today in it, bring today up under the header —
  // unless all of it shows already, or the page has been scrolled (by you, or by
  // the browser putting you back where you were). A refresh for a change on
  // another device keeps the week, so nothing moves.
  useEffect(() => {
    const row = todayRow.current
    if (!row || window.scrollY > 0) return
    const { top, bottom } = row.getBoundingClientRect()
    if (bottom <= window.innerHeight - pinnedFoot()) return
    window.scrollTo({ top: top + window.scrollY - pinnedHeight() - 12 })
  }, [weekStartISO, todayInView])

  // Drag and drop: a slot takes a meal carried there from the grid (with the
  // mouse or a finger), and lights up while one is held over it. PlannedMeal
  // finds the slot by its data-plan-cell and says which: its cell,
  // "YYYY-MM-DD slot".
  function dropMealOnCell(id: string, cell: string) {
    const [planDate, slot] = cell.split(' ')
    if (!(MEAL_SLOTS as readonly string[]).includes(slot)) return
    moveMeal(id, planDate, slot as MealSlot)
  }

  function moveMeal(id: string, planDate: string, slot: MealSlot) {
    const entry = optimistic.find((x) => x.id === id)
    // Only a meal still on this week's grid, and only to somewhere new.
    if (!entry || (entry.plan_date === planDate && entry.meal_slot === slot)) return
    startMove(async () => {
      setOptimistic((prev) => prev.map((x) => (x.id === id ? { ...x, plan_date: planDate, meal_slot: slot } : x)))
      await attempt(() => updatePlanEntryAction(id, { planDate, slot }), t('common.errorRetry'))
    })
  }

  // Last week's meals onto this one. A whole week can land at once, so the toast
  // offers to take back exactly what came.
  function copyLastWeek() {
    startCopy(async () => {
      const res = await attempt(() => copyLastWeekAction(weekStartISO, roomId), t('common.errorRetry'))
      if (!res) return
      if (!res.found) { toast.info(t('plan.nothingLastWeek')); return }
      const ids = res.ids ?? []
      if (ids.length === 0) { toast.info(t('plan.lastWeekAlreadyHere')); return }
      toast.success(t('plan.copiedLastWeek', { n: ids.length }), {
        action: {
          label: t('common.undo'),
          onClick: () => startCopy(async () => {
            await attempt(() => removePlanEntriesAction(ids), t('common.errorRetry'))
          }),
        },
      })
    })
  }

  // "Delete all": every meal off the week in view, gone from the screen at
  // once. They come back, with the reason, if they couldn't be deleted.
  function clearWeek() {
    startClear(async () => {
      setOptimistic([])
      const res = await attempt(() => clearWeekAction(weekStartISO, roomId), t('plan.clearFailed'))
      if (res) toast.success(t('plan.clearedAll', { n: res.removed ?? 0 }))
    })
  }

  // Weeks start on another day now. The one to show has today in it, if this one
  // did, or else most of its days: its first may belong to the week before.
  function showSameDays(weekStartsOn: number) {
    const day = todayInView ? fromISODate(today!) : days[3]
    router.replace(`${base}?week=${toISODate(startOfWeek(day, weekStartsOn))}`)
  }

  // ✓ ticks a meal as eaten, or unticks it. It stays where it is either way,
  // shown faded while ticked, and changes at once. What it took of what there is
  // at home may be used up now, which is asked about, unless it's unticked again.
  function toggleEaten(entry: MealPlanEntryView) {
    const eaten = !entry.eaten_at
    lastTick.current.set(entry.id, eaten)
    mealTicked(roomId, entry.id, eaten)
    startEaten(async () => {
      setOptimistic((prev) => prev.map((x) => (x.id === entry.id
        ? { ...x, eaten_at: eaten ? new Date().toISOString() : null }
        : x)))
      const res = await attempt(() => setPlanEntryEatenAction(entry.id, eaten), t('common.errorRetry'))
      if (res?.used && lastTick.current.get(entry.id)) askUsedUp(roomId, entry.id, res.used)
    })
  }

  // A meal off the plan, gone from the screen at once. Nobody is asked first, so
  // it can be undone: it comes back as it was, where it was. Not one whose recipe
  // has gone, which can't be planned any more.
  function removeMeal(entry: MealPlanEntryView) {
    closePopup()
    startRemove(async () => {
      setOptimistic((prev) => prev.filter((x) => x.id !== entry.id))
      const res = await attempt(() => removePlanEntryAction(entry.id), t('plan.removeFailed'))
      if (!res) return
      const { meal } = res
      if (!meal?.recipe_title) {
        toast(t('plan.removedNameless'))
        return
      }
      toast(t('plan.removed', { name: meal.recipe_title }), {
        duration: UNDO_MS,
        action: {
          label: t('common.undo'),
          onClick: () => startRemove(async () => {
            setOptimistic((prev) => [...prev.filter((x) => x.id !== meal.id), meal])
            await attempt(() => putBackPlanEntryAction(meal), t('plan.putBackFailed'))
          }),
        },
      })
    })
  }

  // What the week's meals take, onto the shopping list, and on to it. A meal
  // whose recipe isn't there any more can't be shopped for, which is said.
  function addWeekToList() {
    start(async (stillHere) => {
      const res = await attempt(() => addWeekToShoppingListAction(weekStartISO, roomId), t('plan.addWeekFailed'), t('shop.addUnsure'))
      if (!res) return
      const left = res.missing ? t('plan.mealsLeftOut', { n: res.missing }) : undefined
      if (!res.meals) { toast.info(left ?? t('plan.nothingToAdd')); return }
      toast.success(t('plan.addedMeals', { n: res.meals }), { description: left })
      const list = listPath(roomId)
      if (stillHere()) router.push(list)
      else keepForOffline(list)
    })
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Everything here is screen-only except the week's own dates, which are
          the printed sheet's only clue about which week it covers. On a phone the
          two big buttons have a line of their own, under the rest, and the
          arrows reach in over the ends of the dates, to keep that on one line. */}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-3 sm:gap-x-2">
        <div className="flex items-center">
          <Button asChild variant="ghost" size="icon" className="-mr-1.5 -ml-3 mouse:mr-0 mouse:-ml-1.5 print:hidden" aria-label={t('plan.prevWeek')}>
            <Link href={`${base}?week=${prev}`}><ChevronLeft className="size-5" /></Link>
          </Button>
          <span className="pointer-events-none text-center text-lg font-bold break-keep tabular-nums" aria-live="polite">{weekRangeLabel}</span>
          <Button asChild variant="ghost" size="icon" className="-mr-1 -ml-1.5 mouse:ml-0 print:hidden" aria-label={t('plan.nextWeek')}>
            <Link href={`${base}?week=${next}`}><ChevronRight className="size-5" /></Link>
          </Button>
        </div>
        {!onCurrentWeek && (
          <Button asChild variant="ghost" className="-ml-1 px-2 font-semibold print:hidden">
            <Link href={base}>{t('plan.thisWeek')}</Link>
          </Button>
        )}
        <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(8.75rem,100%),1fr))] gap-2 max-sm:order-1 sm:ml-auto sm:w-auto sm:grid-cols-[auto_auto] print:hidden">
          <RandomFillDialog key={`fill ${weekStartISO}`} className="px-2 sm:px-4" weekStartISO={weekStartISO} recipes={recipes} roomId={roomId} atHome={atHome} avoid={seen.gone} />
          {/* Eaten meals have nothing left to buy, so with every meal eaten (or
              none planned) there is nothing to add. */}
          <Button
            aria-label={t('plan.addWeekToList')}
            title={t('plan.addWeekToList')}
            disabled={pending || optimistic.every((e) => e.eaten_at)}
            onClick={addWeekToList}
            className="px-2 sm:px-4"
          >
            <CartIcon /> {t('plan.addWeekShort')}
          </Button>
        </div>
        <PlanMenu
          key={`menu ${weekStartISO}`}
          dishes={optimistic.length}
          inRoom={!!roomId}
          copying={copying}
          clearing={clearing}
          weekStartsOn={weekStartsOn}
          onCopyLastWeek={copyLastWeek}
          onClear={clearWeek}
          onWeekStart={showSameDays}
        />
      </div>

      <div role="table" aria-label={weekRangeLabel} className="flex flex-col gap-1.5 sm:gap-2">
        {/* In English these are long, for big letters. */}
        <div role="row" className={cn(ROW, 'text-muted-foreground', locale === 'zh' ? 'text-[0.8125rem]/[1.25rem]' : 'text-[min(0.8125rem,max(13px,3.7vw))]/[1.25rem]')}>
          <span role="columnheader"><span className="sr-only">{t('plan.day')}</span></span>
          {MEAL_SLOTS.map((slot) => <span key={slot} role="columnheader" className="truncate text-center">{slotLabel[slot]}</span>)}
        </div>
        {days.map((d) => {
          const iso = toISODate(d)
          const day = grouped[iso] ?? { breakfast: [], lunch: [], dinner: [] }
          const isToday = iso === today
          const name = dayName(d, locale)
          return (
            // Today stands out, on screen only: its date in a black circle, and
            // its dishes the other way round (PlannedMeal).
            <div
              key={iso}
              role="row"
              ref={isToday ? todayRow : undefined}
              aria-current={isToday ? 'date' : undefined}
              className={cn(ROW, 'print:break-inside-avoid')}
            >
              <div
                role="rowheader"
                aria-label={isToday ? `${name} ${t('plan.today')}` : name}
                className={cn('flex flex-col items-center justify-center text-[0.8125rem]/[1.25rem] max-sm:tracking-tight', isToday ? 'not-print:font-bold' : 'text-muted-foreground')}
              >
                <span className={cn(isToday && 'hidden print:inline')}>{weekdayName(d, locale)}</span>
                {isToday && <span className="print:hidden">{t('plan.today')}</span>}
                <span className={cn('text-lg/[1.5rem] font-semibold text-foreground tabular-nums', isToday && 'not-print:flex not-print:min-h-8 not-print:min-w-8 not-print:items-center not-print:justify-center not-print:rounded-2xl not-print:bg-primary not-print:px-1 not-print:text-primary-foreground')}>{d.getDate()}</span>
              </div>
              {MEAL_SLOTS.map((slot) => {
                const cell = `${iso} ${slot}`
                const empty = day[slot].length === 0
                return (
                  // Fills don't print, so borrow a border to keep the three
                  // columns readable on paper.
                  <div
                    key={slot}
                    role="cell"
                    data-plan-cell={cell}
                    className={cn(
                      'flex min-h-(--plan-row) min-w-0 flex-col gap-1 rounded-md print:min-h-10 print:border print:p-1',
                      dropCell === cell && 'bg-accent ring-2 ring-primary',
                    )}
                  >
                    {day[slot].map((e) => (
                      <PlannedMeal
                        key={e.id}
                        entry={e}
                        today={isToday}
                        onView={() => setPopup({ meal: e, edit: false })}
                        onEdit={() => setPopup({ meal: e, edit: true })}
                        onToggleEaten={() => toggleEaten(e)}
                        onDragOver={setDropCell}
                        onDrop={(to) => dropMealOnCell(e.id, to)}
                      />
                    ))}
                    {/* On a phone one more is added from a dish's own pop-up, as
                        there's no room here for a button that's easy to hit. */}
                    <button
                      type="button"
                      aria-label={t('plan.addTo', { day: name, meal: slotLabel[slot] })}
                      onClick={() => setPopup({ add: { planDate: iso, slot } })}
                      className={cn(
                        'items-center justify-center gap-1 rounded-md text-sm text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 print:hidden',
                        empty ? 'flex flex-1 border' : 'hidden min-h-11 sm:flex mouse:min-h-7',
                      )}
                    >
                      <Plus className={empty ? 'size-4.5' : 'size-3.5'} />{!empty && t('plan.addMeal')}
                    </button>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      {picked && !picked.edit && (
        <RecipeViewDialog
          meal={open!}
          onToggleEaten={() => {
            toggleEaten(open!)
            closePopup()
          }}
          onEdit={() => setPopup({ meal: open!, edit: true })}
          onAddAnother={() => setPopup({ add: { planDate: open!.plan_date, slot: open!.meal_slot } })}
          onRemove={() => removeMeal(open!)}
          onClose={closePopup}
        />
      )}
      <EditMealDialog meal={picked?.edit ? picked.meal : null} onRemove={() => picked && removeMeal(picked.meal)} onClose={closePopup} />
      <AddMealDialog to={popup && 'add' in popup ? popup.add : null} recipes={recipes} roomId={roomId} onClose={closePopup} />
    </div>
  )
}
