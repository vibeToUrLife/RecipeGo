'use client'
import { useState, useTransition } from 'react'
import { removeMemberAction } from '@/app/rooms/actions'
import { attempt } from '@/lib/attempt'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useT } from '@/components/i18n-provider'

interface MemberRowProps {
  roomId: string
  userId: string
  name: string
  role: string
  canRemove: boolean
}

export function MemberRow({ roomId, userId, name, role, canRemove }: MemberRowProps) {
  const [confirming, setConfirming] = useState(false)
  const [pending, start] = useTransition()
  const t = useT()

  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 font-medium">{name}</span>
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
          {t(role === 'owner' ? 'rooms.owner' : 'rooms.defaultMemberName')}
        </span>
      </div>

      {canRemove && (
        confirming ? (
          <div className="flex shrink-0 gap-2">
            <Button
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  if (await attempt(() => removeMemberAction(roomId, userId), t('common.errorRetry'))) toast.success(t('rooms.memberRemoved'))
                })
              }
            >
              {pending ? t('common.removing') : t('common.confirm')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              {t('common.cancel')}
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
            {t('rooms.removeMember')}
          </Button>
        )
      )}
    </div>
  )
}
