'use client'
import { Button } from '@/components/ui/button'
import { useT } from '@/components/i18n-provider'
import { MAX_SERVINGS } from '@/lib/recipe/limits'

export function ServingsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const t = useT()
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-muted-foreground">{t('detail.servings')}</span>
      <Button size="icon" variant="outline" className="h-7 w-7" disabled={value <= 1} aria-label={t('detail.fewer')} onClick={() => onChange(value - 1)}>–</Button>
      <span className="min-w-6 text-center font-semibold" aria-live="polite">{value}</span>
      <Button size="icon" variant="outline" className="h-7 w-7" disabled={value >= MAX_SERVINGS} aria-label={t('detail.more')} onClick={() => onChange(value + 1)}>＋</Button>
      <span className="text-xs text-muted-foreground">{t('detail.autoScale')}</span>
    </div>
  )
}
