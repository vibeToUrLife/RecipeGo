'use client'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

// One of a few to choose from, each as wide as there's room for: which day, which
// meal. They wrap, in a grid that's as many across as fit.
export function Choice({ on, className, ...button }: { on: boolean } & Omit<ComponentProps<'button'>, 'type' | 'aria-pressed'>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        'flex min-h-11 min-w-0 items-center justify-center rounded-xl border px-1 text-base transition-colors disabled:pointer-events-none disabled:opacity-50 mouse:min-h-9 mouse:text-sm',
        on ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-input bg-background hover:bg-muted',
        className,
      )}
      {...button}
    />
  )
}
