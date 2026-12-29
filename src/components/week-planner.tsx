'use client'
import Link from 'next/link'
import { useEffect, useOptimistic, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { AddMealDialog } from '@/components/add-meal-dialog'
import { EditMealDialog } from '@/components/edit-meal-dialog'
import { RecipeViewDialog } from '@/components/recipe-view-dialog'
import { RandomFillDialog } from '@/components/random-fill-dialog'
import { PlannedMeal } from '@/components/planned-meal'
import { PrintButton } from '@/components/print-button'
import { askUsedUp, mealTicked } from '@/components/used-up'
import {
  weekDays, startOfWeek, fromISODate, toISODate, addWeeks, dayName, dayOfMonth,
  groupEntriesByDayAndSlot, MEAL_SLOTS, type MealSlot,
} from '@/lib/plan/week'
import { goneFrom, MAX_AVOID, type FillPick } from '@/lib/plan/random-fill'
import { pinnedHeight } from '@/lib/pinned-height'
import {
  addWeekToShoppingListAction, clearWeekAction, copyLastWeekAction, removePlanEntriesAction, setPlanEntryEatenAction, updatePlanEntryAction,
} from '@/app/plan/actions'
import { attempt } from '@/lib/attempt'
import { listPath } from '@/lib/nav-pages'
import { keepForOffline } from '@/lib/offline-list'
import { useRequest } from '@/lib/use-request'
import { WeekStartSelector } from '@/components/week-start-selector'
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
  const lastTick = useRef(new Map<string, boolean>())
  const [copying, startCopy] = useRequest()
  const [clearing, startClear] = useRequest()
  const [dropCell, setDropCell] = useState<string | null>(null)
  // The pop-up of a meal that's open: its recipe, or its ✎. It's here rather than
  // with the meal, which is drawn anew in its new place should someone else move
  // it meanwhile, and what was being typed would go with the old one. It goes
  // with its week (below).
  const [popup, setPopup] = useState<{ meal: MealPlanEntryView; edit: boolean } | null>(null)
  const closePopup = () => setPopup(null)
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
  const thisWeek = todayWeekISO
  const slotLabel: Record<MealSlot, string> = {
    breakfast: t('plan.breakfast'), lunch: t('plan.lunch'), dinner: t('plan.dinner'),
  }
  // The week in view, shown between the arrows so the label changes as you
  // navigate.
  const weekRangeLabel = `${dayOfMonth(weekStart, locale)} – ${dayOfMonth(days[days.length - 1], locale)}`
  const onCurrentWeek = weekStartISO === todayWeekISO
  const today = useSyncExternalStore(noSubscribe, localToday, () => null)
  const todayInView = days.some((d) => toISODate(d) === today)
  const todayCard = useRef<HTMLDivElement>(null)

  // Arriving at the week with today in it, bring today's card up under the
  // header — unless it's already in the top half of the screen, or the page has
  // been scrolled (by you, or by the browser putting you back where you were).
  // A refresh for a change on another device keeps the week, so nothing moves.
  useEffect(() => {
    const card = todayCard.current
    if (!card || window.scrollY > 0) return
    const { top } = card.getBoundingClientRect()
    if (top < window.innerHeight / 2) return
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

  // What the week's meals take, onto the shopping list, and on to it. A meal
  // whose recipe isn't there any more can't be shopped for, which is said.
  function addWeekToList() {
    start(async (stillHere) => {
      const res = await attempt(() => addWeekToShoppingListAction(weekStartISO, roomId), t('plan.addWeekFailed'))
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
    <div className="flex flex-col gap-4">
      {/* Everything here is screen-only except the week-range label, which is
          the printed sheet's only clue about which week it covers. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="icon" className="h-8 w-8 print:hidden" aria-label={t('plan.prevWeek')}>
              <Link href={`${base}?week=${prev}`}><ChevronLeft className="size-4" /></Link>
            </Button>
            <span className="min-w-[8rem] text-center text-sm font-medium tabular-nums print:min-w-0 print:text-left" aria-live="polite">
              {weekRangeLabel}
            </span>
            <Button asChild variant="outline" size="icon" className="h-8 w-8 print:hidden" aria-label={t('plan.nextWeek')}>
              <Link href={`${base}?week=${next}`}><ChevronRight className="size-4" /></Link>
            </Button>
            {!onCurrentWeek && (
              <Button asChild variant="outline" size="sm" className="print:hidden">
                <Link href={`${base}?week=${thisWeek}`}>{t('plan.thisWeek')}</Link>
              </Button>
            )}
          </div>
          <div className="print:hidden">
            <WeekStartSelector value={weekStartsOn} onChanged={showSameDays} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button variant="outline" disabled={copying} onClick={copyLastWeek}>{t('plan.copyLastWeek')}</Button>
          <RandomFillDialog key={`fill ${weekStartISO}`} weekStartISO={weekStartISO} recipes={recipes} roomId={roomId} atHome={atHome} avoid={seen.gone} />
          <ClearWeekButton key={weekStartISO} count={optimistic.length} inRoom={!!roomId} disabled={clearing} onConfirm={clearWeek} />
          <PrintButton size="default" label={t('print.plan')} hint={t('print.hint')} />
          {/* Eaten meals have nothing left to buy, so with every meal eaten (or
              none planned) there is nothing to add. */}
          <Button
            disabled={pending || optimistic.every((e) => e.eaten_at)}
            onClick={addWeekToList}
            className="h-auto min-h-8 max-w-full py-1 whitespace-normal"
          >
            {t('plan.addWeekToList')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {days.map((d) => {
          const iso = toISODate(d)
          const day = grouped[iso] ?? { breakfast: [], lunch: [], dinner: [] }
          const isToday = iso === today
          return (
            // Today stands out, outlined and labelled, on screen only.
            <div
              key={iso}
              ref={isToday ? todayCard : undefined}
              aria-current={isToday ? 'date' : undefined}
              className={cn(
                'rounded-xl border bg-card p-3 print:break-inside-avoid',
                isToday && 'relative border-primary ring-1 ring-primary/40 print:border-border print:ring-0',
              )}
            >
              <p className="mb-2 font-serif text-sm font-semibold text-primary">{dayName(d, locale)}</p>
              {isToday && (
                <span className="absolute top-3 right-3 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground print:hidden">
                  {t('plan.today')}
                </span>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {MEAL_SLOTS.map((slot) => {
                  const cell = `${iso} ${slot}`
                  return (
                    // Slot fills don't print, so borrow a border to keep the three
                    // columns readable on paper.
                    <div
                      key={slot}
                      data-plan-cell={cell}
                      className={cn(
                        'rounded-lg bg-muted/40 p-2 print:border',
                        dropCell === cell && 'bg-primary/10 ring-2 ring-primary/40',
                      )}
                    >
                      <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">{slotLabel[slot]}</p>
                      <div className="flex flex-col gap-1">
                        {day[slot].map((e) => (
                          <PlannedMeal
                            key={e.id}
                            entry={e}
                            onView={() => setPopup({ meal: e, edit: false })}
                            onEdit={() => setPopup({ meal: e, edit: true })}
                            onToggleEaten={() => toggleEaten(e)}
                            onDragOver={setDropCell}
                            onDrop={(to) => dropMealOnCell(e.id, to)}
                          />
                        ))}
                        <div className="print:hidden">
                          <AddMealDialog planDate={iso} slot={slot} recipes={recipes} roomId={roomId} />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {popup && !popup.edit && (
        <RecipeViewDialog
          recipeId={popup.meal.recipe_id}
          title={popup.meal.recipe_title ?? t('plan.recipeMissing')}
          plannedServings={popup.meal.servings}
          onClose={closePopup}
        />
      )}
      <EditMealDialog meal={popup?.edit ? popup.meal : null} onClose={closePopup} />
    </div>
  )
}

// "Delete all" for the week in view. It asks first, in a dialog of its own:
// eaten meals go too, and on a room's plan, everyone's.
function ClearWeekButton({ count, inRoom, disabled, onConfirm }: {
  count: number
  inRoom: boolean
  disabled: boolean
  onConfirm: () => void
}) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  // Nothing left to ask about (someone else just deleted them, say).
  if (asking && count === 0) setAsking(false)

  return (
    <>
      <Button type="button" variant="outline" disabled={disabled || count === 0} onClick={() => setAsking(true)}>
        <Trash2 className="size-4" /> {t('plan.clearAll')}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('plan.clearTitle')}
        body={<>
          {t('plan.clearBody', { n: count })}
          {inRoom && <> {t('plan.clearRoom')}</>}
        </>}
        confirm={<><Trash2 className="size-4" /> {t('plan.clearConfirm')}</>}
        onConfirm={onConfirm}
      />
    </>
  )
}
