'use client'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { cancelInviteAction } from '@/app/rooms/actions'
import { attempt } from '@/lib/attempt'
import { Button } from '@/components/ui/button'
import { useT } from '@/components/i18n-provider'

export function InviteCancelButton({ roomId, inviteId }: { roomId: string; inviteId: string }) {
  const [pending, startTransition] = useTransition()
  const t = useT()
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          if (await attempt(() => cancelInviteAction(roomId, inviteId), t('invite.cancelFailed'))) toast.success(t('invite.cancelled'))
        })
      }
    >
      {pending ? t('common.removing') : t('common.cancel')}
    </Button>
  )
}
