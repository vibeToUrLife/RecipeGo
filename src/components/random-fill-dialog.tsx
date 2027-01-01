'use client'
import { useId, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Dices, House } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/chip'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'
import { Stepper } from '@/components/stepper'
import { attempt } from '@/lib/attempt'
import { randomFillAction, removePlanEntriesAction } from '@/app/plan/actions'
import { MEAL_SLOTS, fromISODate, toISODate, weekDays, weekdayName, type MealSlot } from '@/lib/plan/week'
import { MAX_PER_MEAL, toPickFrom, WEEKS_BACK, type FillPick } from '@/lib/plan/random-fill'
import { asFilter, matches, NO_FILTER, type RecipeFilter } from '@/lib/recipe/filter'
import type { LibraryRecipe } from '@/lib/db-types'
import { useRequest } from '@/lib/use-request'
import { useLocale, useT } from '@/components/i18n-provider'

// How many dishes a meal, which meals and which days, from which recipes and
// whether with what's at home first, as last chosen on this device, each kept as
// it's chosen, so the dialog opens as it was left: someone who plans two dishes
// for the weekdays' lunches and dinners does so every week. The days are kept as
// days of the week (0 = Sunday), for whichever week is in view, and only once
// they've been changed: until then they start from the week itself (see
// openDialog).
const KEY = 'recipego:random-fill'
type Remembered = { perMeal: number; slots: MealSlot[]; weekdays?: number[]; filter: RecipeFilter; homeFirst: boolean }
const FRESH: Remembered = { perMeal: 1, slots: [...MEAL_SLOTS], filter: NO_FILTER, homeFirst: false }

function remembered(): Remembered {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Remembered> | null
    if (!saved) return FRESH
    const slots = MEAL_SLOTS.filter((slot) => Array.isArray(saved.slots) && saved.slots.includes(slot))
    const weekdays = [0, 1, 2, 3, 4, 5, 6].filter((day) => Array.isArray(saved.weekdays) && saved.weekdays.includes(day))
    return {
      perMeal: Number.isInteger(saved.perMeal) ? (saved.perMeal as number) : FRESH.perMeal,
      // No meal, or no day, is nothing to open on: as if never chosen.
      slots: slots.length ? slots : FRESH.slots,
      ...(weekdays.length ? { weekdays } : {}),
      filter: asFilter(saved.filter),
      homeFirst: saved.homeFirst === true,
    }
  } catch {
    return FRESH
  }
}

function remember(choice: Remembered) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice))
  } catch {
    // Storage blocked: it starts from one dish, every meal and day, next time.
  }
}

// "Random fill" on the plan: its button, and the dialog that asks how many
// dishes a meal, which meals and which days of the week in view, and from which
// recipes, then tops each of those meals up to that many, picked at random
// among those (what was eaten in the weeks before goes last; what uses up what
// there is at home goes first, if that's wanted). A meal that has that many
// already is left alone, so taking a dish off and filling again puts one back,
// and no more: another one, not the dish just taken off (`avoid`, which the
// planner keeps; lib/plan/random-fill.ts). What came can be undone from the
// toast.
export function RandomFillDialog({ weekStartISO, recipes, roomId, atHome, avoid = [], className }: {
  weekStartISO: string
  // The plan's own.
  recipes: LibraryRecipe[]
  roomId: string | null
  // Whether there's anything at home to choose a dish by.
  atHome: boolean
  // Dishes lately taken off a meal of this week.
  avoid?: FillPick[]
  className?: string
}) {
  const t = useT()
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [perMeal, setPerMeal] = useState(1)
  const [slots, setSlots] = useState<MealSlot[]>([...MEAL_SLOTS])
  const [days, setDays] = useState<string[]>([])
  const [filter, setFilter] = useState(NO_FILTER)
  // What's remembered, as it was read on opening and as it's chosen since.
  const [kept, setKept] = useState(FRESH)
  const { homeFirst } = kept
  // Whether days already past were left unticked when the dialog opened.
  const [somePast, setSomePast] = useState(false)
  const [pending, start] = useRequest()
  // Which opening of it this is.
  const times = useRef(0)
  // What names each group of controls.
  const id = useId()

  const week = weekDays(fromISODate(weekStartISO))
  const weekISO = week.map(toISODate)
  const pickFrom = toPickFrom(recipes, filter)
  // A meal never gets the same recipe twice, so no more than there are.
  const most = Math.max(1, Math.min(MAX_PER_MEAL, pickFrom.length))
  const dishes = Math.min(most, perMeal)
  // Desserts and the like are left out (see toPickFrom), and there are some.
  const skipped = !filter.category && recipes.some((recipe) => matches(recipe, filter) && !pickFrom.includes(recipe))
  const slotLabel: Record<MealSlot, string> = {
    breakfast: t('plan.breakfast'), lunch: t('plan.lunch'), dinner: t('plan.dinner'),
  }

  function openDialog() {
    times.current++
    const last = remembered()
    setKept(last)
    setPerMeal(Math.max(1, last.perMeal))
    setSlots(last.slots)
    setFilter(last.filter)
    // The days of the week last chosen, whichever week this is, past days and
    // all. Never chosen: today and after, on the week that has today in it
    // (nobody plans yesterday's dinner, though a past day can still be ticked),
    // and every day of any other week.
    const chosen = last.weekdays && weekISO.filter((_, i) => last.weekdays!.includes(week[i].getDay()))
    const today = toISODate(new Date())
    const ahead = weekISO.includes(today) ? weekISO.filter((day) => day >= today) : weekISO
    setDays(chosen ?? ahead)
    setSomePast(!chosen && ahead.length < weekISO.length)
    setOpen(true)
  }

  // Each choice is kept as it's made.
  function keep(change: Partial<Remembered>) {
    const next = { ...kept, ...change }
    setKept(next)
    remember(next)
  }
  const choosePerMeal = (n: number) => {
    setPerMeal(n)
    keep({ perMeal: n })
  }
  const chooseSlots = (next: MealSlot[]) => {
    setSlots(next)
    keep({ slots: next })
  }
  const chooseDays = (next: string[]) => {
    setDays(next)
    keep({ weekdays: week.filter((_, i) => next.includes(weekISO[i])).map((date) => date.getDay()) })
  }
  const chooseFrom = (next: RecipeFilter) => {
    setFilter(next)
    keep({ filter: next })
  }
  const toggleSlot = (slot: MealSlot) =>
    chooseSlots(MEAL_SLOTS.filter((s) => (s === slot ? !slots.includes(s) : slots.includes(s))))
  const toggleDay = (day: string) =>
    chooseDays(weekISO.filter((d) => (d === day ? !days.includes(d) : days.includes(d))))
  const allSlots = slots.length === MEAL_SLOTS.length
  const allDays = days.length === weekISO.length

  function fill() {
    const asked = times.current
    start(async () => {
      const res = await attempt(
        () => randomFillAction(weekStartISO, roomId, { perMeal: dishes, slots, days, avoid, filter, homeFirst }), t('plan.randomFailed'),
      )
      if (!res) return
      const ids = res.ids ?? []
      if (ids.length === 0) {
        toast.info(t(res.recipes === 0 ? 'filter.none' : 'plan.randomNothing'))
        return
      }
      // Closed before the answer came, it may be open again, for another go.
      if (times.current === asked) setOpen(false)
      const n = ids.length, home = res.home ?? 0
      toast.success(homeFirst && atHome ? t(home ? 'plan.randomAddedHome' : 'plan.randomAddedNone', { n, home }) : t('plan.randomAdded', { n }), {
        action: {
          label: t('common.undo'),
          onClick: () => start(async () => {
            await attempt(() => removePlanEntriesAction(ids), t('common.errorRetry'))
          }),
        },
      })
    })
  }

  return (
    <>
      <Button variant="secondary" className={className} onClick={openDialog}>
        <Dices /> {t('plan.randomFill')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>{t('plan.randomTitle')}</DialogTitle>
            <DialogDescription>{recipes.length === 0 ? t('plan.randomNoRecipes') : t('plan.randomHint', { n: WEEKS_BACK })}</DialogDescription>
          </DialogHeader>
          {recipes.length > 0 && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                  <span id={`${id}-per-meal`} className="text-muted-foreground">{t('plan.randomPerMeal')}</span>
                  <div role="group" aria-labelledby={`${id}-per-meal`} className="flex items-center gap-3">
                    <Stepper value={dishes} onChange={choosePerMeal} max={most} fewer={t('plan.randomFewer')} more={t('plan.randomMore')} />
                  </div>
                </div>
                {/* Why it stops short of MAX_PER_MEAL, when it does. */}
                {pickFrom.length > 0 && dishes >= most && most < MAX_PER_MEAL && (
                  <p className="text-xs text-muted-foreground">{t('plan.randomFew', { n: pickFrom.length })}</p>
                )}
              </div>

              {/* "All" sits beside the name of what it turns on or off, apart
                  from the choices themselves. */}
              <div role="group" aria-labelledby={`${id}-meals`} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span id={`${id}-meals`} className="text-muted-foreground">{t('plan.randomMeals')}</span>
                  <Chip small on={allSlots} onClick={() => chooseSlots(allSlots ? [] : [...MEAL_SLOTS])}>{t('plan.randomAll')}</Chip>
                </div>
                <div className="flex flex-wrap gap-2">
                  {MEAL_SLOTS.map((slot) => (
                    <Chip key={slot} on={slots.includes(slot)} onClick={() => toggleSlot(slot)}>{slotLabel[slot]}</Chip>
                  ))}
                </div>
              </div>

              <div role="group" aria-labelledby={`${id}-days`} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span id={`${id}-days`} className="text-muted-foreground">{t('plan.randomDays')}</span>
                  <Chip small on={allDays} onClick={() => chooseDays(allDays ? [] : weekISO)}>{t('plan.randomAll')}</Chip>
                </div>
                <div className="flex flex-wrap gap-2">
                  {week.map((date, i) => (
                    <Chip key={weekISO[i]} on={days.includes(weekISO[i])} onClick={() => toggleDay(weekISO[i])}>{weekdayName(date, locale)}</Chip>
                  ))}
                </div>
                {somePast && <p className="text-xs text-muted-foreground">{t('plan.randomPast')}</p>}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span id={`${id}-from`} className="text-muted-foreground">{t('plan.randomFrom')}</span>
                  <Chip small on={!filter.favourite && !filter.quick && !filter.category} onClick={() => chooseFrom(NO_FILTER)}>{t('plan.randomAll')}</Chip>
                </div>
                <RecipeFilterChips recipes={recipes} filter={filter} onChange={chooseFrom} labelledBy={`${id}-from`} />
                {pickFrom.length === 0
                  ? <p className="text-xs text-destructive">{t('filter.none')}</p>
                  : skipped && <p className="text-xs text-muted-foreground">{t('plan.randomSkips')}</p>}
              </div>

              <div className="flex flex-col items-start gap-2">
                <Chip on={homeFirst} onClick={() => keep({ homeFirst: !homeFirst })}>
                  <House className="mr-1 inline size-3.5 align-[-0.125em]" />{t('plan.randomHome')}
                </Chip>
                {homeFirst && (
                  <p className="text-xs text-muted-foreground">
                    {atHome ? t('plan.randomHomeHint') : (
                      <>
                        {t('plan.randomHomeNone')}{' '}
                        <Link href={roomId ? `/rooms/${roomId}/cook` : '/cook'} className="underline underline-offset-2">{t('plan.randomHomeAdd')}</Link>
                      </>
                    )}
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <Button disabled={pending || slots.length === 0 || days.length === 0 || pickFrom.length === 0} onClick={fill}>
                  <Dices className="size-4" /> {t('plan.randomGo')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
