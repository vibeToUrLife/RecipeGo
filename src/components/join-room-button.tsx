'use client'
import { joinByLinkAction } from '@/app/rooms/actions'
import { useT } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'

export function JoinRoomButton({ token }: { token: string }) {
  const [pending, start] = useRequest()
  const t = useT()
  return (
    <Button
      type="button"
      className="w-full"
      disabled={pending}
      onClick={() => start(async () => { await attempt(() => joinByLinkAction(token), t('common.errorRetry')) })}
    >
      {pending ? t('join.joining') : t('join.join')}
    </Button>
  )
}
