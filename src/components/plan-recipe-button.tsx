'use client'
import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays } from 'lucide-react'
import { toast } from 'sonner'
import { addPlanEntryAction } from '@/app/plan/actions'
import { Choice } from '@/components/choice'
import { useLocale, useT } from '@/components/i18n-provider'
import { ServingsStepper } from '@/components/servings-stepper'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { attempt } from '@/lib/attempt'
import { planPath } from '@/lib/nav-pages'
import { dayName, MEAL_SLOTS, mealAt, toISODate, weekDays, weekdayName } from '@/lib/plan/week'
import { useRequest } from '@/lib/use-request'

interface ToPlan {
  recipe: { id: string; room_id: string | null }
  servings: number
}

// A recipe onto the plan, from its own page. It goes on the plan its recipe
// belongs to: your own, or its room's.
export function PlanRecipeButton({ recipe, servings, className }: ToPlan & { className?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="secondary" className={className} aria-label={t('plan.addRecipe')} onClick={() => setOpen(true)}>
        <CalendarDays /> <span className="@max-[18.5rem]:sr-only">{t('nav.plan')}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent sheet>
          <DialogHeader><DialogTitle>{t('plan.addRecipe')}</DialogTitle></DialogHeader>
          <PlanRecipe recipe={recipe} servings={servings} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

// What's in the pop-up: which of the next seven days by this phone's clock, which
// meal, and for how many. It starts out at the meal that's next, for as many as
// the recipe is being looked at for.
function PlanRecipe({ recipe, servings: lookedAtFor, onDone }: ToPlan & { onDone: () => void }) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const id = useId()
  const [now] = useState(() => new Date())
  const [day, setDay] = useState(toISODate(now))
  const [slot, setSlot] = useState(mealAt(now.getHours()))
  const [servings, setServings] = useState(lookedAtFor)
  const [pending, start] = useRequest()
  const days = weekDays(now)

  function add() {
    const on = days.find((d) => toISODate(d) === day)!
    start(async (stillHere) => {
      const meal = { recipeId: recipe.id, planDate: day, slot, servings, roomId: recipe.room_id }
      if (!(await attempt(() => addPlanEntryAction(meal), t('common.errorRetry')))) return
      toast.success(t('plan.addedOn', { day: dayName(on, locale), meal: t(`plan.${slot}`) }), {
        action: { label: t('plan.see'), onClick: () => router.push(`${planPath(recipe.room_id)}?week=${day}`) },
      })
      // Closed before the answer came, it may be open again, for another day.
      if (stillHere()) onDone()
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-labelledby={`${id}-day`}>
        <p id={`${id}-day`} className="mb-1.5 text-muted-foreground">{t('plan.day')}</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(2.2rem,1fr))] gap-1.5">
          {days.map((d, i) => {
            const iso = toISODate(d)
            return (
              <Choice
                key={iso}
                on={iso === day}
                aria-label={(i ? '' : `${t('plan.today')} `) + dayName(d, locale)}
                onClick={() => setDay(iso)}
                className="min-h-14 flex-col px-0 mouse:min-h-12"
              >
                <span className="max-w-full truncate text-xs">{i ? weekdayName(d, locale) : t('plan.today')}</span>
                <span className="text-lg/[1.5rem] font-semibold tabular-nums">{d.getDate()}</span>
              </Choice>
            )
          })}
        </div>
      </div>
      <div role="group" aria-labelledby={`${id}-meal`}>
        <p id={`${id}-meal`} className="mb-1.5 text-muted-foreground">{t('plan.meal')}</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-1.5">
          {MEAL_SLOTS.map((s) => <Choice key={s} on={s === slot} onClick={() => setSlot(s)}>{t(`plan.${s}`)}</Choice>)}
        </div>
      </div>
      <ServingsStepper value={servings} onChange={setServings} label={t('plan.forPeople')} />
      <Button type="button" size="lg" disabled={pending} onClick={add}>{t('plan.addRecipe')}</Button>
    </div>
  )
}
