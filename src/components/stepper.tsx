'use client'
import { Button } from '@/components/ui/button'

// A whole number with − and ＋ either side, which stop at its limits. `fewer`
// and `more` name the buttons for whoever can't see them. `says`: the number in
// words (2 servings), where there's nothing else to say what it's of.
export function Stepper({ value, onChange, min = 1, max, fewer, more, says }: {
  value: number
  onChange: (value: number) => void
  min?: number
  max: number
  fewer: string
  more: string
  says?: string
}) {
  return (
    <>
      <Button type="button" size="icon" variant="outline" aria-label={fewer} disabled={value <= min} onClick={() => onChange(value - 1)}>–</Button>
      <span className="min-w-6 text-center text-base font-semibold whitespace-nowrap" aria-live="polite">{says ?? value}</span>
      <Button type="button" size="icon" variant="outline" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>＋</Button>
    </>
  )
}
