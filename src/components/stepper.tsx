'use client'
import { Button } from '@/components/ui/button'

// A whole number with − and ＋ either side, which stop at its limits. `fewer`
// and `more` name the buttons for whoever can't see them.
export function Stepper({ value, onChange, min = 1, max, fewer, more }: {
  value: number
  onChange: (value: number) => void
  min?: number
  max: number
  fewer: string
  more: string
}) {
  return (
    <>
      <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label={fewer} disabled={value <= min} onClick={() => onChange(value - 1)}>–</Button>
      <span className="min-w-6 text-center text-base font-semibold" aria-live="polite">{value}</span>
      <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>＋</Button>
    </>
  )
}
