'use client'
import { setWeekStartAction } from '@/app/plan/actions'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { useT } from '@/components/i18n-provider'

const DAYS = [0, 1, 2, 3, 4, 5, 6] as const

// onChanged: it's saved, and weeks start on this day now.
export function WeekStartSelector({ value, onChanged }: { value: number; onChanged?: (next: number) => void }) {
  const t = useT()
  const [pending, start] = useRequest()
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      <span>{t('plan.weekStartsOn')}</span>
      <select
        value={value}
        disabled={pending}
        aria-label={t('plan.weekStartsOn')}
        onChange={(e) => {
          const next = Number(e.target.value)
          start(async () => {
            if (await attempt(() => setWeekStartAction(next), t('common.errorRetry'))) onChanged?.(next)
          })
        }}
        className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
      >
        {DAYS.map((d) => (
          <option key={d} value={d}>
            {t(`weekday.${d}`)}
          </option>
        ))}
      </select>
    </label>
  )
}
