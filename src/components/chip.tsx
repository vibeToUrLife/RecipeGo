import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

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
        'shrink-0 rounded-full border whitespace-nowrap transition-colors disabled:opacity-50',
        small ? 'h-7 px-2.5 text-xs' : 'h-9 px-3 text-sm',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-muted',
      )}
    >
      {children}
    </button>
  )
}
