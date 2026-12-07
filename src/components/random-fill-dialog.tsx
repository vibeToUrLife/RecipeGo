'use client'
import { useId, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Dices } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { randomFillAction, removePlanEntriesAction } from '@/app/plan/actions'
import { MEAL_SLOTS, fromISODate, toISODate, weekDays, type MealSlot } from '@/lib/plan/week'
import { MAX_PER_MEAL, type FillPick } from '@/lib/plan/random-fill'
import { useLocale, useT } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

// How many dishes a meal, which meals and which days, as last chosen on this
// device, each kept as it's chosen, so the dialog opens as it was left: someone
// who plans two dishes for the weekdays' lunches and dinners does so every
// week. The days are kept as days of the week (0 = Sunday), for whichever week
// is in view, and only once they've been changed: until then they start from
// the week itself (see openDialog).
const KEY = 'recipego:random-fill'
type Remembered = { perMeal: number; slots: MealSlot[]; weekdays?: number[] }

function remembered(): Remembered {
  const fresh: Remembered = { perMeal: 1, slots: [...MEAL_SLOTS] }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Remembered> | null
    if (!saved) return fresh
    const slots = MEAL_SLOTS.filter((slot) => Array.isArray(saved.slots) && saved.slots.includes(slot))
    const weekdays = [0, 1, 2, 3, 4, 5, 6].filter((day) => Array.isArray(saved.weekdays) && saved.weekdays.includes(day))
    return {
      perMeal: Number.isInteger(saved.perMeal) ? (saved.perMeal as number) : fresh.perMeal,
      // No meal, or no day, is nothing to open on: as if never chosen.
      slots: slots.length ? slots : fresh.slots,
      ...(weekdays.length ? { weekdays } : {}),
    }
  } catch {
    return fresh
  }
}

function remember(choice: Remembered) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice))
  } catch {
    // Storage blocked: it starts from one dish, every meal and day, next time.
  }
}

// One choice of several that can each be on or off. Small: "All", beside the
// name of the choices it turns on or off together.
function Chip({ on, onClick, small = false, children }: { on: boolean; onClick: () => void; small?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'rounded-full border transition-colors',
        small ? 'h-7 px-2.5 text-xs' : 'h-9 px-3 text-sm',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-muted',
      )}
    >
      {children}
    </button>
  )
}

// "Random fill" on the plan: its button, and the dialog that asks how many
// dishes a meal, which meals and which days of the week in view, then tops each
// of those meals up to that many with recipes picked at random. A meal that has
// that many already is left alone, so taking a dish off and filling again puts
// one back, and no more: another one, not the dish just taken off (`avoid`,
// which the planner keeps; lib/plan/random-fill.ts). What came can be undone
// from the toast.
export function RandomFillDialog({ weekStartISO, recipeCount, roomId, avoid = [] }: {
  weekStartISO: string
  // How many recipes there are to pick from: the plan's own.
  recipeCount: number
  roomId: string | null
  // Dishes lately taken off a meal of this week.
  avoid?: FillPick[]
}) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [perMeal, setPerMeal] = useState(1)
  const [slots, setSlots] = useState<MealSlot[]>([...MEAL_SLOTS])
  const [days, setDays] = useState<string[]>([])
  // What's remembered, as it was read on opening and as it's chosen since.
  const [kept, setKept] = useState<Remembered>({ perMeal: 1, slots: [...MEAL_SLOTS] })
  // Whether days already past were left unticked when the dialog opened.
  const [somePast, setSomePast] = useState(false)
  const [pending, start] = useTransition()
  // What names each group of controls.
  const id = useId()

  const week = weekDays(fromISODate(weekStartISO))
  const weekISO = week.map(toISODate)
  // A meal never gets the same recipe twice, so no more than there are.
  const most = Math.max(1, Math.min(MAX_PER_MEAL, recipeCount))
  const dayName = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-GB', { weekday: 'short' })
  const slotLabel: Record<MealSlot, string> = {
    breakfast: t('plan.breakfast'), lunch: t('plan.lunch'), dinner: t('plan.dinner'),
  }

  function openDialog() {
    const last = remembered()
    setKept(last)
    setPerMeal(Math.max(1, Math.min(most, last.perMeal)))
    setSlots(last.slots)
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
  const toggleSlot = (slot: MealSlot) =>
    chooseSlots(MEAL_SLOTS.filter((s) => (s === slot ? !slots.includes(s) : slots.includes(s))))
  const toggleDay = (day: string) =>
    chooseDays(weekISO.filter((d) => (d === day ? !days.includes(d) : days.includes(d))))
  const allSlots = slots.length === MEAL_SLOTS.length
  const allDays = days.length === weekISO.length

  function fill() {
    start(async () => {
      try {
        const res = await randomFillAction(weekStartISO, roomId, { perMeal, slots, days, avoid })
        if (res.error) { toast.error(t('plan.randomFailed')); return }
        const ids = res.ids ?? []
        if (ids.length === 0) {
          toast.info(t(res.recipes === 0 ? 'plan.randomNoRecipes' : 'plan.randomNothing'))
          return
        }
        setOpen(false)
        toast.success(t('plan.randomAdded', { n: ids.length }), {
          action: {
            label: t('common.undo'),
            onClick: () => start(async () => {
              const undo = await removePlanEntriesAction(ids)
              if (undo.error) toast.error(undo.error)
              router.refresh()
            }),
          },
        })
        router.refresh()
      } catch {
        toast.error(t('plan.randomFailed'))
      }
    })
  }

  return (
    <>
      <Button variant="outline" onClick={openDialog}>
        <Dices className="size-4" /> {t('plan.randomFill')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>{t('plan.randomTitle')}</DialogTitle>
            <DialogDescription>{t(recipeCount === 0 ? 'plan.randomNoRecipes' : 'plan.randomHint')}</DialogDescription>
          </DialogHeader>
          {recipeCount > 0 && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                  <span id={`${id}-per-meal`} className="text-muted-foreground">{t('plan.randomPerMeal')}</span>
                  <div role="group" aria-labelledby={`${id}-per-meal`} className="flex items-center gap-3">
                    <Button size="icon" variant="outline" className="h-8 w-8" aria-label={t('plan.randomFewer')} disabled={perMeal <= 1} onClick={() => choosePerMeal(Math.max(1, perMeal - 1))}>–</Button>
                    <span className="w-6 text-center text-base font-semibold" aria-live="polite">{perMeal}</span>
                    <Button size="icon" variant="outline" className="h-8 w-8" aria-label={t('plan.randomMore')} disabled={perMeal >= most} onClick={() => choosePerMeal(Math.min(most, perMeal + 1))}>＋</Button>
                  </div>
                </div>
                {/* Why it stops short of MAX_PER_MEAL, when it does. */}
                {perMeal >= most && most < MAX_PER_MEAL && (
                  <p className="text-xs text-muted-foreground">{t('plan.randomFew', { n: recipeCount })}</p>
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
                    <Chip key={weekISO[i]} on={days.includes(weekISO[i])} onClick={() => toggleDay(weekISO[i])}>{dayName.format(date)}</Chip>
                  ))}
                </div>
                {somePast && <p className="text-xs text-muted-foreground">{t('plan.randomPast')}</p>}
              </div>

              <div className="flex justify-end">
                <Button disabled={pending || slots.length === 0 || days.length === 0} onClick={fill}>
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
