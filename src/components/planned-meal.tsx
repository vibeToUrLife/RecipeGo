'use client'
import { useRef, useState } from 'react'
import { Check, GripVertical, Pencil } from 'lucide-react'
import { useCarry } from '@/lib/use-carry'
import type { MealPlanEntryView } from '@/lib/db-types'
import { useT } from '@/components/i18n-provider'
import { NoteIcon } from '@/components/icons'
import { cn } from '@/lib/utils'

// onView: tapped, to look at its recipe. onEdit: its ✎. The grid has the pop-ups
// those open. onToggleEaten: the ✓ was pressed. The grid owns the eaten state,
// so it can show the change at once and put it back if the save fails.
// onDragOver and onDrop: carried about, the slot it's over as it goes (null:
// none), and the one it was let go on (see below); without them it stays put.
export function PlannedMeal({ entry, onView, onEdit, onToggleEaten, onDragOver, onDrop }: {
  entry: MealPlanEntryView
  onView: () => void
  onEdit: () => void
  onToggleEaten: () => void
  onDragOver?: (cell: string | null) => void
  onDrop?: (cell: string) => void
}) {
  const t = useT()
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
  // Ticked as eaten: it stays on the plan, set back and with a ✓, so it reads as
  // done at a glance.
  const eaten = !!entry.eaten_at
  const button = 'shrink-0 items-center border-l border-primary/15 px-3 hover:bg-primary/15 mouse:px-2 hidden sm:not-print:flex'

  return (
    <div
      ref={chip}
      className={cn(
        'flex min-h-10 shrink-0 grow items-stretch overflow-hidden rounded-[0.625rem] text-sm/[1.3] sm:min-h-11 mouse:min-h-9',
        eaten ? 'bg-primary/7 text-muted-foreground' : 'bg-primary/15',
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
        onClick={onView}
        title={t('plan.viewRecipe')}
        className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1.5 py-1 text-center hover:bg-primary/10 sm:items-start sm:px-2.5 sm:text-left"
      >
        <span className={cn('line-clamp-3 max-w-full wrap-anywhere print:line-clamp-none', entry.recipe_title === null && 'text-muted-foreground italic')}>
          {/* Where there's room, its button says so. */}
          {eaten && <Check role="img" aria-label={t('plan.eaten')} strokeWidth={3} className="mr-0.5 inline size-3.5 align-[-0.125em] text-primary sm:not-print:hidden" />}
          {/* Its recipe may have been moved out of the room since it was planned. */}
          {entry.recipe_title ?? t('plan.recipeMissing')}
          <span className="text-muted-foreground max-sm:not-print:hidden"> ×&nbsp;{entry.servings}</span>
        </span>
        {/* Shown on the grid itself — a note you have to open a dialog to read
            is no use while you're glancing at the week. */}
        {entry.note && (
          <span className="line-clamp-1 max-w-full text-xs wrap-anywhere text-muted-foreground sm:line-clamp-2 print:line-clamp-none"><NoteIcon className="mr-1" />{entry.note}</span>
        )}
      </button>
      {/* On a phone these two are in the pop-up with its recipe, for the whole
          week to fit the screen. */}
      <button
        type="button"
        onClick={onToggleEaten}
        aria-label={eaten ? t('plan.markNotEaten') : t('plan.markEaten')}
        title={eaten ? t('plan.markNotEaten') : t('plan.markEaten')}
        className={cn(button, eaten ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
      >
        <Check className="size-4" strokeWidth={eaten ? 3 : 2} />
      </button>
      <button type="button" onClick={onEdit} aria-label={t('plan.editMeal')} title={t('plan.editMeal')} className={cn(button, 'text-muted-foreground hover:text-foreground')}>
        <Pencil className="size-4" />
      </button>
    </div>
  )
}
