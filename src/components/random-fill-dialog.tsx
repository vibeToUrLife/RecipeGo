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

// How many dishes a meal and which meals, as chosen last time on this device:
// someone who plans two dishes for lunch and dinner does so every week. The
// days aren't kept: they start from the week in view each time.
const KEY = 'recipego:random-fill'
type Remembered = { perMeal: number; slots: MealSlot[] }

function remembered(): Remembered {
  const fresh = { perMeal: 1, slots: [...MEAL_SLOTS] }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Remembered> | null
    if (!saved) return fresh
    const slots = MEAL_SLOTS.filter((slot) => Array.isArray(saved.slots) && saved.slots.includes(slot))
    return {
      perMeal: Number.isInteger(saved.perMeal) ? (saved.perMeal as number) : fresh.perMeal,
      slots: slots.length ? slots : fresh.slots,
    }
  } catch {
    return fresh
  }
}

function remember(choice: Remembered) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice))
  } catch {
    // Storage blocked: it starts from one dish, every meal, next time.
  }
}

// One choice of several that can each be on or off.
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'h-9 rounded-full border px-3 text-sm transition-colors',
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
  // Whether some of the week had passed when the dialog opened.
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
    setPerMeal(Math.max(1, Math.min(most, last.perMeal)))
    setSlots(last.slots)
    // Today and after, on the week that has today in it: nobody plans
    // yesterday's dinner, though a past day can still be ticked. Every day of
    // any other week.
    const today = toISODate(new Date())
    const ahead = weekISO.includes(today) ? weekISO.filter((day) => day >= today) : weekISO
    setDays(ahead)
    setSomePast(ahead.length < weekISO.length)
    setOpen(true)
  }

  const toggleSlot = (slot: MealSlot) =>
    setSlots((on) => MEAL_SLOTS.filter((s) => (s === slot ? !on.includes(s) : on.includes(s))))
  const toggleDay = (day: string) =>
    setDays((on) => weekISO.filter((d) => (d === day ? !on.includes(d) : on.includes(d))))
  const allSlots = slots.length === MEAL_SLOTS.length
  const allDays = days.length === weekISO.length

  function fill() {
    start(async () => {
      try {
        const res = await randomFillAction(weekStartISO, roomId, { perMeal, slots, days, avoid })
        if (res.error) { toast.error(t('plan.randomFailed')); return }
        remember({ perMeal, slots })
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
                    <Button size="icon" variant="outline" className="h-8 w-8" aria-label={t('plan.randomFewer')} disabled={perMeal <= 1} onClick={() => setPerMeal((v) => Math.max(1, v - 1))}>–</Button>
                    <span className="w-6 text-center text-base font-semibold" aria-live="polite">{perMeal}</span>
                    <Button size="icon" variant="outline" className="h-8 w-8" aria-label={t('plan.randomMore')} disabled={perMeal >= most} onClick={() => setPerMeal((v) => Math.min(most, v + 1))}>＋</Button>
                  </div>
                </div>
                {/* Why it stops short of MAX_PER_MEAL, when it does. */}
                {perMeal >= most && most < MAX_PER_MEAL && (
                  <p className="text-xs text-muted-foreground">{t('plan.randomFew', { n: recipeCount })}</p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <span id={`${id}-meals`} className="text-muted-foreground">{t('plan.randomMeals')}</span>
                <div role="group" aria-labelledby={`${id}-meals`} className="flex flex-wrap gap-2">
                  <Chip on={allSlots} onClick={() => setSlots(allSlots ? [] : [...MEAL_SLOTS])}>{t('plan.randomAll')}</Chip>
                  {MEAL_SLOTS.map((slot) => (
                    <Chip key={slot} on={slots.includes(slot)} onClick={() => toggleSlot(slot)}>{slotLabel[slot]}</Chip>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span id={`${id}-days`} className="text-muted-foreground">{t('plan.randomDays')}</span>
                <div role="group" aria-labelledby={`${id}-days`} className="flex flex-wrap gap-2">
                  <Chip on={allDays} onClick={() => setDays(allDays ? [] : weekISO)}>{t('plan.randomAll')}</Chip>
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
