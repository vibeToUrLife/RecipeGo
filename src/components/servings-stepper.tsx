'use client'
import { Stepper } from '@/components/stepper'
import { useT } from '@/components/i18n-provider'
import { MAX_SERVINGS } from '@/lib/recipe/limits'

// How many to cook for: beside a recipe's ingredients, whose amounts follow it,
// or (with a label of its own) for a planned meal.
export function ServingsStepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label?: string }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {label && <span className="text-muted-foreground">{label}</span>}
      <div className="flex items-center gap-2">
        <Stepper
          value={value}
          onChange={onChange}
          max={MAX_SERVINGS}
          fewer={t('detail.fewer')}
          more={t('detail.more')}
          says={label ? undefined : `${value} ${t('form.people', { n: value })}`}
        />
      </div>
    </div>
  )
}
