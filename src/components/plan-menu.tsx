'use client'
import { useState } from 'react'
import { CalendarCog, CopyPlus, Ellipsis, Printer, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'
import { WeekStartDialog } from '@/components/week-start-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useAfterMenu } from '@/lib/use-after-menu'

// The plan's ⋯: what's done to the week in view now and then. "Delete all" is
// set apart, and asks first: eaten meals go too, and on a room's plan, everyone's.
export function PlanMenu({ dishes, inRoom, copying, clearing, weekStartsOn, onCopyLastWeek, onClear, onWeekStart }: {
  // How many there are this week.
  dishes: number
  inRoom: boolean
  copying: boolean
  clearing: boolean
  weekStartsOn: number
  onCopyLastWeek: () => void
  onClear: () => void
  onWeekStart: (day: number) => void
}) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [onOpenChangeComplete, afterMenu] = useAfterMenu()
  // Nothing left to ask about (someone else just deleted them, say).
  if (asking && dishes === 0) setAsking(false)

  return (
    <>
      <DropdownMenu onOpenChangeComplete={onOpenChangeComplete}>
        <DropdownMenuTrigger render={<Button variant="secondary" size="icon" className="max-sm:ml-auto print:hidden" aria-label={t('common.more')} />}>
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-48">
          <DropdownMenuItem disabled={copying} onClick={onCopyLastWeek}><CopyPlus /> {t('plan.copyLastWeek')}</DropdownMenuItem>
          <DropdownMenuItem title={t('print.hint')} onClick={() => afterMenu(() => window.print())}><Printer /> {t('print.plan')}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => afterMenu(() => setChoosing(true))}>
            <CalendarCog /> {t('plan.weekStarts', { day: t(`weekday.${weekStartsOn}`) })}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={clearing || dishes === 0} onClick={() => afterMenu(() => setAsking(true))}>
            <Trash2 /> {t('plan.clearAll')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <WeekStartDialog open={choosing} value={weekStartsOn} onChanged={onWeekStart} onClose={() => setChoosing(false)} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('plan.clearTitle')}
        body={<>
          {t('plan.clearBody', { n: dishes })}
          {inRoom && <> {t('plan.clearRoom')}</>}
        </>}
        confirm={<><Trash2 className="size-4" /> {t('plan.clearConfirm')}</>}
        onConfirm={onClear}
      />
    </>
  )
}
