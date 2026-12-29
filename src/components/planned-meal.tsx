'use client'
import { useRef, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Check, GripVertical, Pencil } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { RecipeViewDialog } from '@/components/recipe-view-dialog'
import { ServingsStepper } from '@/components/servings-stepper'
import { removePlanEntryAction, updatePlanEntryAction } from '@/app/plan/actions'
import { attempt } from '@/lib/attempt'
import { NOTE_MAX } from '@/lib/plan/note'
import { MEAL_SLOTS, type MealSlot } from '@/lib/plan/week'
import { useCarry } from '@/lib/use-carry'
import type { MealPlanEntryView } from '@/lib/db-types'
import { useT } from '@/components/i18n-provider'
import { NoteIcon } from '@/components/icons'
import { cn } from '@/lib/utils'

// onToggleEaten: the ✓ was pressed. The grid owns the eaten state, so it can
// show the change at once and put it back if the save fails. onDragOver and
// onDrop: carried about, the slot it's over as it goes (null: none), and the
// one it was let go on (see below); without them it stays put.
export function PlannedMeal({ entry, onToggleEaten, onDragOver, onDrop }: {
  entry: MealPlanEntryView
  onToggleEaten: () => void
  onDragOver?: (cell: string | null) => void
  onDrop?: (cell: string) => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [viewOpen, setViewOpen] = useState(false)
  // As it was when the edit dialog was opened: someone else may change it while
  // it's open, and only what's changed here is to be saved.
  const [was, setWas] = useState(entry)
  const [servings, setServings] = useState(entry.servings)
  const [date, setDate] = useState(entry.plan_date)
  const [slot, setSlot] = useState<MealSlot>(entry.meal_slot)
  const [note, setNote] = useState(entry.note ?? '')
  const [pending, start] = useTransition()
  // Drag it onto another slot of the week to move it, with the mouse, or a
  // finger after a long press (lib/use-carry.ts), onto any slot carrying
  // data-plan-cell; the page scrolls meanwhile. The edit dialog moves it too.
  const canDrag = !!onDrop
  const [dragging, setDragging] = useState(false)
  const chip = useRef<HTMLDivElement>(null)
  useCarry(chip, 'data-plan-cell', canDrag, {
    onLift: () => setDragging(true),
    onOver: (cell) => onDragOver?.(cell),
    onDrop: (cell) => {
      if (cell) onDrop?.(cell)
    },
    onEnd: () => {
      setDragging(false)
      onDragOver?.(null)
    },
  })
  // Ticked as eaten: it stays on the plan, the meal faded well back and its card
  // see-through, so it reads as done at a glance. The ✓ and ✎ keep full
  // strength, so it's plain the tick is on and can come off again.
  const eaten = !!entry.eaten_at

  // Its recipe may have been moved out of the room since it was planned: it
  // says so, and all there is to do is to take it off.
  const title = entry.recipe_title ?? t('plan.recipeMissing')

  const slotLabel: Record<MealSlot, string> = {
    breakfast: t('plan.breakfast'), lunch: t('plan.lunch'), dinner: t('plan.dinner'),
  }

  function openDialog() {
    setWas(entry)
    setServings(entry.servings)
    setDate(entry.plan_date)
    setSlot(entry.meal_slot)
    setNote(entry.note ?? '')
    setOpen(true)
  }

  // Only what was changed is saved, all of it at once. The note is compared the
  // way it's stored, so whitespace either side of it is no change.
  function save() {
    const moved = date !== was.plan_date || slot !== was.meal_slot
    const newNote = note.trim() || null
    const change = {
      ...(moved && { planDate: date, slot }),
      ...(servings !== was.servings && { servings }),
      ...(newNote !== was.note && { note: newNote }),
    }
    if (Object.keys(change).length === 0) {
      setOpen(false)
      return
    }
    start(async () => {
      if (!(await attempt(() => updatePlanEntryAction(entry.id, change), t('common.errorRetry')))) return
      if (moved) toast.success(t('plan.moved'))
      setOpen(false)
    })
  }

  function remove() {
    start(async () => {
      if (await attempt(() => removePlanEntryAction(entry.id), t('common.errorRetry'))) setOpen(false)
    })
  }

  return (
    <>
      <div
        ref={chip}
        className={cn(
          'flex items-stretch overflow-hidden rounded-md text-sm',
          eaten ? 'bg-background/40' : 'bg-background',
          dragging && 'opacity-50',
          // Pressing and moving it (or a long press) picks it up, rather than
          // selecting its text or opening the phone's menu for it.
          canDrag && 'select-none [-webkit-touch-callout:none]',
        )}
      >
        {/* The whole chip drags; the grip only shows that it can, and only
            where there's a mouse, not on paper. */}
        {canDrag && (
          <span
            aria-hidden
            title={t('plan.dragToMove')}
            className="hidden cursor-grab items-center pl-1 text-muted-foreground active:cursor-grabbing pointer-fine:not-print:flex"
          >
            <GripVertical className="size-3.5" />
          </span>
        )}
        <button
          type="button"
          onClick={() => setViewOpen(true)}
          disabled={entry.recipe_title === null}
          className={cn('flex min-w-0 flex-1 flex-col gap-0.5 px-2 py-1 text-left enabled:hover:bg-muted', eaten && 'opacity-30')}
          title={t('plan.viewRecipe')}
        >
          <span className="flex w-full items-center justify-between gap-1">
            <span className={cn('truncate print:whitespace-normal', entry.recipe_title === null && 'text-muted-foreground italic')}>{title}</span>
            <span className="shrink-0 text-muted-foreground">× {entry.servings}</span>
          </span>
          {/* Shown on the grid itself — a note you have to open a dialog to read
              is no use while you're glancing at the week. */}
          {entry.note && (
            <span className="line-clamp-2 text-xs text-muted-foreground print:line-clamp-none"><NoteIcon className="mr-1" />{entry.note}</span>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleEaten}
          aria-label={eaten ? t('plan.markNotEaten') : t('plan.markEaten')}
          title={eaten ? t('plan.markNotEaten') : t('plan.markEaten')}
          className={cn(
            'flex shrink-0 items-center border-l px-2 print:hidden',
            eaten ? 'bg-primary/10 text-primary hover:bg-primary/20' : 'text-muted-foreground hover:bg-muted hover:text-primary',
          )}
        >
          <Check className="size-3.5" strokeWidth={eaten ? 3 : 2} />
        </button>
        <button
          type="button"
          onClick={openDialog}
          aria-label={t('plan.editMeal')}
          className="flex shrink-0 items-center border-l px-2 text-muted-foreground hover:bg-muted hover:text-foreground print:hidden"
        >
          <Pencil className="size-3.5" />
        </button>
      </div>
      {viewOpen && (
        <RecipeViewDialog
          recipeId={entry.recipe_id}
          title={title}
          plannedServings={entry.servings}
          onClose={() => setViewOpen(false)}
        />
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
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
                onChange={(e) => setDate(e.target.value)}
                className="h-8 w-40"
              />
            </label>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{t('plan.meal')}</span>
              <div className="flex gap-1">
                {MEAL_SLOTS.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    size="sm"
                    variant={slot === s ? 'default' : 'outline'}
                    className="h-8 px-2"
                    onClick={() => setSlot(s)}
                  >
                    {slotLabel[s]}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-between gap-2">
            <Button variant="ghost" className="text-destructive" disabled={pending} onClick={remove}>
              {t('plan.remove')}
            </Button>
            {/* A date field can be cleared, which is no day to move it to. */}
            <Button disabled={pending || !date} onClick={save}>
              {t('common.save')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
