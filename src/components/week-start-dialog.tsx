'use client'
import { setWeekStartAction } from '@/app/plan/actions'
import { Choice } from '@/components/choice'
import { useT } from '@/components/i18n-provider'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'

const DAYS = [1, 2, 3, 4, 5, 6, 0] as const

// Which day weeks start on. onChanged: it's saved, and they start on this day now.
export function WeekStartDialog({ open, value, onChanged, onClose }: {
  open: boolean
  value: number
  onChanged: (next: number) => void
  onClose: () => void
}) {
  const t = useT()
  const [pending, start] = useRequest()

  function choose(day: number) {
    if (day === value) return onClose()
    start(async (stillHere) => {
      if (!(await attempt(() => setWeekStartAction(day), t('common.errorRetry'))) || !stillHere()) return
      onClose()
      onChanged(day)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent sheet>
        <DialogHeader><DialogTitle>{t('plan.weekStartsOn')}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(6.25rem,1fr))] gap-1.5">
          {DAYS.map((day) => (
            <Choice key={day} on={day === value} disabled={pending} onClick={() => choose(day)}>{t(`weekday.${day}`)}</Choice>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
