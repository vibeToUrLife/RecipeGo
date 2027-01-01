import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

// The size of something round to tap that may hold a long name: 40px high to look
// at and 44 for a finger, which lands beside it too, and smaller under a mouse.
// It's `relative`, or the finger's part of it would be somewhere else.
export const PILL = 'relative min-h-10 max-w-full rounded-[1.25rem] border px-3.5 py-1.5 text-left text-base leading-snug wrap-anywhere transition-colors after:absolute after:-inset-x-px after:-inset-y-0.75 mouse:min-h-9 mouse:px-3 mouse:py-1 mouse:text-sm'

// One choice of several that can each be on or off. Small: "All", beside the
// name of the choices it turns on or off together.
export function Chip({ on, onClick, small = false, disabled = false, children }: {
  on: boolean
  onClick: () => void
  small?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'relative shrink-0 rounded-full border whitespace-nowrap transition-colors after:absolute after:-inset-x-px disabled:opacity-50',
        small
          ? 'h-8 px-3 text-sm after:-inset-y-1.75 mouse:h-7 mouse:px-2.5 mouse:text-xs'
          : 'h-10 px-3.5 text-[0.9375rem] after:-inset-y-0.75 mouse:h-9 mouse:px-3 mouse:text-sm',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-muted',
      )}
    >
      {children}
    </button>
  )
}
