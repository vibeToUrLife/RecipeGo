'use client'
import { Stepper } from '@/components/stepper'
import { useT } from '@/components/i18n-provider'
import { MAX_SERVINGS } from '@/lib/recipe/limits'

// How many to cook for: on a recipe, whose quantities follow it, or (with a
// label of its own) on a planned meal.
export function ServingsStepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label?: string }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground">{label ?? t('detail.servings')}</span>
      <Stepper value={value} onChange={onChange} max={MAX_SERVINGS} fewer={t('detail.fewer')} more={t('detail.more')} />
      {!label && <span className="text-xs text-muted-foreground">{t('detail.autoScale')}</span>}
    </div>
  )
}
