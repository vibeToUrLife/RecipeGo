'use client'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button, GROWS } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Choice } from '@/components/choice'
import { ServingsStepper } from '@/components/servings-stepper'
import { updatePlanEntryAction } from '@/app/plan/actions'
import { attempt } from '@/lib/attempt'
import { NOTE_MAX } from '@/lib/plan/note'
import { FIRST_DAY, isPlanDay, LAST_DAY, MEAL_SLOTS, type MealSlot } from '@/lib/plan/week'
import { useRequest } from '@/lib/use-request'
import type { MealPlanEntryView } from '@/lib/db-types'
import { useT } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

// A planned meal's ✎: for how many, its note, another day or meal of the day,
// or off the plan (onRemove). meal: as it was when this was opened, null while
// it's closed. Someone else may change it meanwhile, and only what's changed here
// is saved.
export function EditMealDialog({ meal, onRemove, onClose }: {
  meal: MealPlanEntryView | null
  onRemove: () => void
  onClose: () => void
}) {
  // The one last opened, still on show while it slides away.
  const [shown, setShown] = useState({ meal, times: 0 })
  if (meal && meal !== shown.meal) setShown({ meal, times: shown.times + 1 })
  return (
    <Dialog open={meal !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        {shown.meal && <EditMeal key={shown.times} meal={shown.meal} onRemove={onRemove} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function EditMeal({ meal, onRemove, onDone }: { meal: MealPlanEntryView; onRemove: () => void; onDone: () => void }) {
  const t = useT()
  const [servings, setServings] = useState(meal.servings)
  const [date, setDate] = useState(meal.plan_date)
  const [slot, setSlot] = useState<MealSlot>(meal.meal_slot)
  const [note, setNote] = useState(meal.note ?? '')
  const [pending, start] = useRequest()

  const slotLabel: Record<MealSlot, string> = {
    breakfast: t('plan.breakfast'), lunch: t('plan.lunch'), dinner: t('plan.dinner'),
  }

  // Only what was changed is saved, all of it at once. The note is compared the
  // way it's stored, so whitespace either side of it is no change.
  function save() {
    const moved = date !== meal.plan_date || slot !== meal.meal_slot
    const newNote = note.trim() || null
    const change = {
      ...(moved && { planDate: date, slot }),
      ...(servings !== meal.servings && { servings }),
      ...(newNote !== meal.note && { note: newNote }),
    }
    if (Object.keys(change).length === 0) {
      onDone()
      return
    }
    start(async (stillHere) => {
      if (!(await attempt(() => updatePlanEntryAction(meal.id, change), t('common.errorRetry')))) return
      if (moved) toast.success(t('plan.moved'))
      // Closed before the answer came, it may be open again, for the next change.
      if (stillHere()) onDone()
    })
  }

  return (
    <>
      <DialogHeader><DialogTitle>{meal.recipe_title ?? t('plan.recipeMissing')}</DialogTitle></DialogHeader>
      <ServingsStepper value={servings} onChange={setServings} label={t('plan.forPeople')} />

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">{t('plan.note')}</span>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX}
          rows={2}
          placeholder={t('plan.notePlaceholder')}
          className="min-h-14"
        />
      </label>

      <div className="flex flex-col gap-2">
        <span className="text-sm text-muted-foreground">{t('plan.moveTo')}</span>
        <label className="flex items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">{t('plan.day')}</span>
          <Input
            type="date"
            value={date}
            min={FIRST_DAY}
            max={LAST_DAY}
            onChange={(e) => setDate(e.target.value)}
            className="w-44 mouse:w-40"
          />
        </label>
        <div role="group" aria-label={t('plan.meal')} className="grid grid-cols-[repeat(auto-fit,minmax(4.75rem,1fr))] gap-1.5">
          {MEAL_SLOTS.map((s) => <Choice key={s} on={slot === s} onClick={() => setSlot(s)}>{slotLabel[s]}</Choice>)}
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" className={cn(GROWS, '-ml-2 px-2 text-left text-destructive')} disabled={pending} onClick={onRemove}>
          <Trash2 /> {t('plan.remove')}
        </Button>
        {/* A date box can be cleared, or have half a year typed in it: no day to
            move it to. */}
        <Button disabled={pending || !isPlanDay(date)} onClick={save}>
          {t('common.save')}
        </Button>
      </div>
    </>
  )
}
