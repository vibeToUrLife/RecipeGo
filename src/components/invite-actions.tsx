'use client'
import { acceptInviteAction, declineInviteAction } from '@/app/rooms/actions'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useT } from '@/components/i18n-provider'

export function InviteActions({ inviteId }: { inviteId: string }) {
  const [accepting, startAccept] = useRequest()
  const [declining, startDecline] = useRequest()
  const t = useT()

  // Goes on into the room.
  function accept() {
    startAccept(async () => { await attempt(() => acceptInviteAction(inviteId), t('common.errorRetry')) })
  }
  function decline() {
    startDecline(async () => {
      if (await attempt(() => declineInviteAction(inviteId), t('common.errorRetry'))) toast.success(t('invite.declined'))
    })
  }

  return (
    <div className="flex shrink-0 gap-2">
      <Button size="sm" disabled={accepting || declining} onClick={accept}>
        {accepting ? t('common.saving') : t('invite.accept')}
      </Button>
      <Button size="sm" variant="secondary" disabled={accepting || declining} onClick={decline}>
        {declining ? t('invite.declining') : t('invite.decline')}
      </Button>
    </div>
  )
}
