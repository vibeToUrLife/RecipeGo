'use client'
import Link from 'next/link'
import { useEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition, type DragEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AddMealDialog } from '@/components/add-meal-dialog'
import { RandomFillDialog } from '@/components/random-fill-dialog'
import { PlannedMeal } from '@/components/planned-meal'
import { PrintButton } from '@/components/print-button'
import {
  weekDays, fromISODate, toISODate, addWeeks,
  groupEntriesByDayAndSlot, MEAL_SLOTS, type MealSlot,
} from '@/lib/plan/week'
import { PLAN_ENTRY_DRAG_TYPE } from '@/lib/plan/drag'
import { goneFrom, MAX_AVOID, type FillPick } from '@/lib/plan/random-fill'
import { pinnedHeight } from '@/lib/pinned-height'
import {
  addWeekToShoppingListAction, clearWeekAction, copyLastWeekAction, movePlanEntryAction, removePlanEntriesAction, setPlanEntryEatenAction,
} from '@/app/plan/actions'
import { WeekStartSelector } from '@/components/week-start-selector'
import type { Recipe, MealPlanEntryView } from '@/lib/db-types'
import { useT, useLocale } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

// Within a slot, meals keep the order they were added in (the server only sorts
// by day), so one dropped into a busy slot lands where it will stay.
function byAdded(a: MealPlanEntryView, b: MealPlanEntryView) {
  return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0
}

// Today by the phone's own clock — the server's can be a day out. Nothing on the
// server and for the hydration render, so the two render alike.
const noSubscribe = () => () => {}
const localToday = () => toISODate(new Date())

export function WeekPlanner({
  weekStartISO, todayWeekISO, entries, recipes, roomId, weekStartsOn,
}: {
  weekStartISO: string
  todayWeekISO: string
  entries: MealPlanEntryView[]
  recipes: Recipe[]
  roomId: string | null
  weekStartsOn: number
}) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [optimistic, setOptimistic] = useOptimistic(entries)
  const [, startMove] = useTransition()
  const [, startEaten] = useTransition()
  const [copying, startCopy] = useTransition()
  const [clearing, startClear] = useTransition()
  const [dropCell, setDropCell] = useState<string | null>(null)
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
  // Pin an explicit locale (matching the app's i18n locale, which is identical
  // on server and client) so both renders produce the same date string. Passing
  // `undefined` resolves to the runtime default — different on Node vs the
  // browser — which caused a hydration mismatch.
  const dayFmt = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-GB', {
    weekday: 'short', day: 'numeric', month: 'short',
  })
  // Date range of the week currently in view (start – end), shown between the
  // arrows so the label changes as you navigate. Same pinned locale as dayFmt to
  // stay hydration-safe (two .format() calls, matching the proven day-cell pattern).
  const rangeFmt = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-GB', {
    day: 'numeric', month: 'short',
  })
  const weekRangeLabel = `${rangeFmt.format(weekStart)} – ${rangeFmt.format(days[days.length - 1])}`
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

  // Drag and drop: a slot takes a meal dragged from the grid, and lights up
  // while one is held over it. With a mouse that's the browser's drag and drop;
  // with a finger, PlannedMeal finds the slot by its data-plan-cell and says
  // which (see PlannedMeal).
  function allowMealDrop(e: DragEvent, cell: string) {
    if (!e.dataTransfer.types.includes(PLAN_ENTRY_DRAG_TYPE)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDropCell(cell)
  }

  function dropMeal(e: DragEvent, planDate: string, slot: MealSlot) {
    const id = e.dataTransfer.getData(PLAN_ENTRY_DRAG_TYPE)
    if (!id) return
    e.preventDefault()
    setDropCell(null)
    moveMeal(id, planDate, slot)
  }

  // A finger let go of the meal over a slot: its cell, "YYYY-MM-DD slot".
  function dropMealOnCell(id: string, cell: string) {
    const [planDate, slot] = cell.split(' ')
    if (!(MEAL_SLOTS as readonly string[]).includes(slot)) return
    moveMeal(id, planDate, slot as MealSlot)
  }

  function moveMeal(id: string, planDate: string, slot: MealSlot) {
    const entry = optimistic.find((x) => x.id === id)
    // Only a meal from this week's grid (one dragged in from another tab would be
    // moved without ever showing here), and only to somewhere new.
    if (!entry || (entry.plan_date === planDate && entry.meal_slot === slot)) return
    startMove(async () => {
      setOptimistic((prev) => prev.map((x) => (x.id === id ? { ...x, plan_date: planDate, meal_slot: slot } : x)))
      try {
        const res = await movePlanEntryAction(id, planDate, slot)
        if (res.error) toast.error(res.error)
      } catch {
        toast.error(t('common.errorRetry'))
      }
    })
  }

  // Last week's meals onto this one. A whole week can land at once, so the toast
  // offers to take back exactly what came.
  function copyLastWeek() {
    startCopy(async () => {
      try {
        const res = await copyLastWeekAction(weekStartISO, roomId)
        if (res.error) { toast.error(res.error); return }
        if (!res.found) { toast.info(t('plan.nothingLastWeek')); return }
        const ids = res.ids ?? []
        if (ids.length === 0) { toast.info(t('plan.lastWeekAlreadyHere')); return }
        toast.success(t('plan.copiedLastWeek', { n: ids.length }), {
          action: {
            label: t('common.undo'),
            onClick: () => startCopy(async () => {
              const undo = await removePlanEntriesAction(ids)
              if (undo.error) toast.error(undo.error)
              router.refresh()
            }),
          },
        })
        router.refresh()
      } catch {
        toast.error(t('common.errorRetry'))
      }
    })
  }

  // "Delete all": every meal off the week in view, gone from the screen at
  // once. They come back, with the reason, if they couldn't be deleted.
  function clearWeek() {
    startClear(async () => {
      setOptimistic([])
      try {
        const res = await clearWeekAction(weekStartISO, roomId)
        if (res.error) { toast.error(t('plan.clearFailed')); return }
        toast.success(t('plan.clearedAll', { n: res.removed ?? 0 }))
        router.refresh()
      } catch {
        toast.error(t('plan.clearFailed'))
      }
    })
  }

  // ✓ ticks a meal as eaten, or unticks it. It stays where it is either way,
  // shown faded while ticked, and changes at once.
  function toggleEaten(entry: MealPlanEntryView) {
    const eaten = !entry.eaten_at
    startEaten(async () => {
      setOptimistic((prev) => prev.map((x) => (x.id === entry.id
        ? { ...x, eaten_at: eaten ? new Date().toISOString() : null }
        : x)))
      try {
        const res = await setPlanEntryEatenAction(entry.id, eaten)
        if (res.error) toast.error(res.error)
      } catch {
        toast.error(t('common.errorRetry'))
      }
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
            <WeekStartSelector value={weekStartsOn} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button variant="outline" disabled={copying} onClick={copyLastWeek}>{t('plan.copyLastWeek')}</Button>
          <RandomFillDialog weekStartISO={weekStartISO} recipeCount={recipes.length} roomId={roomId} avoid={seen.gone} />
          <ClearWeekButton key={weekStartISO} count={optimistic.length} inRoom={!!roomId} disabled={clearing} onConfirm={clearWeek} />
          <PrintButton size="default" label={t('print.plan')} hint={t('print.hint')} />
          {/* Eaten meals have nothing left to buy, so with every meal eaten (or
              none planned) there is nothing to add. */}
          <Button
            disabled={pending || optimistic.every((e) => e.eaten_at)}
            onClick={() => start(async () => {
              const res = await addWeekToShoppingListAction(weekStartISO, roomId)
              if (res.error) { toast.error(res.error); return }
              toast.success(t('plan.addedMeals', { n: res.meals ?? 0 }))
              router.push(roomId ? `/rooms/${roomId}/shopping-list` : '/shopping-list')
            })}
          >
            {t('plan.addWeekToList')}
          </Button>
        </div>
      </div>

      <div className="grid gap-3" onDragEnd={() => setDropCell(null)}>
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
              <p className="mb-2 font-serif text-sm font-semibold text-primary">{dayFmt.format(d)}</p>
              {isToday && (
                <span className="absolute top-3 right-3 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground print:hidden">
                  {t('plan.today')}
                </span>
              )}
              <div className="grid gap-2 sm:grid-cols-3">
                {MEAL_SLOTS.map((slot) => {
                  const cell = `${iso} ${slot}`
                  return (
                    // Slot fills don't print, so borrow a border to keep the three
                    // columns readable on paper.
                    <div
                      key={slot}
                      data-plan-cell={cell}
                      onDragEnter={(e) => allowMealDrop(e, cell)}
                      onDragOver={(e) => allowMealDrop(e, cell)}
                      onDragLeave={(e) => {
                        // Moving onto one of its own children isn't leaving.
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                          setDropCell((c) => (c === cell ? null : c))
                        }
                      }}
                      onDrop={(e) => dropMeal(e, iso, slot)}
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
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t('plan.clearTitle')}</DialogTitle>
            <DialogDescription>
              {t('plan.clearBody', { n: count })}
              {inRoom && <> {t('plan.clearRoom')}</>}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            {/* Focus lands on the safe choice, so Enter backs out. */}
            <Button type="button" variant="outline" autoFocus onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setAsking(false)
                onConfirm()
              }}
            >
              <Trash2 className="size-4" /> {t('plan.clearConfirm')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
