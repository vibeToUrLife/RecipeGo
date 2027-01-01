'use client'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { inviteAction } from '@/app/rooms/actions'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/components/i18n-provider'

// What was typed stays in the box if it can't be sent.
export function InviteForm({ roomId }: { roomId: string }) {
  const [email, setEmail] = useState('')
  const [pending, start] = useRequest()
  const t = useT()

  function submit(e: FormEvent) {
    e.preventDefault()
    start(async () => {
      if (!(await attempt(() => inviteAction(roomId, email), t('invite.failed')))) return
      toast.success(t('invite.sent'))
      setEmail('')
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <div className="min-w-[min(8rem,100%)] flex-1 space-y-1">
        <Label htmlFor="invite-email" className="sr-only">{t('invite.emailLabel')}</Label>
        <Input
          id="invite-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('invite.emailPlaceholder')}
          required
          disabled={pending}
        />
      </div>
      <Button type="submit" disabled={pending}>{pending ? t('invite.inviting') : t('invite.invite')}</Button>
    </form>
  )
}
