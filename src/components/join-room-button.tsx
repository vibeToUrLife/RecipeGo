'use client'
import { useTransition } from 'react'
import { joinByLinkAction } from '@/app/rooms/actions'
import { useT } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { attempt } from '@/lib/attempt'

export function JoinRoomButton({ token }: { token: string }) {
  const [pending, start] = useTransition()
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
