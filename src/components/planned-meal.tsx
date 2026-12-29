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
  // Ticked as eaten: it stays on the plan, the meal faded well back and its card
  // see-through, so it reads as done at a glance. The ✓ and ✎ keep full
  // strength, so it's plain the tick is on and can come off again.
  const eaten = !!entry.eaten_at

  // Its recipe may have been moved out of the room since it was planned: it
  // says so, and all there is to do is to take it off.
  const title = entry.recipe_title ?? t('plan.recipeMissing')

  return (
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
        onClick={onView}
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
        onClick={onEdit}
        aria-label={t('plan.editMeal')}
        className="flex shrink-0 items-center border-l px-2 text-muted-foreground hover:bg-muted hover:text-foreground print:hidden"
      >
        <Pencil className="size-3.5" />
      </button>
    </div>
  )
}
