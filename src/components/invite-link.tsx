'use client'
import { toast } from 'sonner'
import { roomLinkAction, stopRoomLinkAction } from '@/app/rooms/actions'
import { ConfirmButton } from '@/components/confirm-dialog'
import { LinkIcon } from '@/components/icons'
import { useT } from '@/components/i18n-provider'
import { Button, GROWS } from '@/components/ui/button'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import type { RoomLink } from '@/lib/db-types'

const address = (token: string) => `${window.location.origin}/join/${token}`

// A link to a room, to send in whatever chat you have with someone, for them to
// join by. `link` is the one that's out already, if any.
export function InviteLink({ room, link }: { room: { id: string; name: string }; link: RoomLink | null }) {
  const [pending, start] = useRequest()
  const t = useT()

  function send() {
    start(async () => {
      // A phone only opens its share sheet right after a tap: one that's out
      // goes straight there, and gets its new week meanwhile.
      if (link && Date.parse(link.expires_at) > Date.now()) {
        await Promise.all([share(link.token), roomLinkAction(room.id).catch(() => {})])
        return
      }
      const made = await attempt(() => roomLinkAction(room.id), t('common.errorRetry'))
      if (made?.token) await share(made.token)
    })
  }

  async function share(token: string) {
    const url = address(token)
    const text = t('invite.linkText', { room: room.name })
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ text, url })
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return // closed it without picking anyone
      }
    }
    await copy(`${text}\n${url}`, url)
  }

  async function copy(what: string, url: string) {
    try {
      await navigator.clipboard.writeText(what)
      toast.success(t('invite.linkCopied'))
    } catch {
      toast.message(t('detail.shareCopyManual'), { description: url })
    }
  }

  async function stop() {
    const answer = await stopRoomLinkAction(room.id)
    if (!answer.error) toast.success(t('invite.linkStopped'))
    return answer
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">{t('invite.linkIntro')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className={GROWS} disabled={pending} onClick={send}>
          <LinkIcon />
          {t('invite.sendLink')}
        </Button>
        {link && (
          <>
            <Button type="button" variant="secondary" onClick={() => copy(address(link.token), address(link.token))}>{t('invite.copyLink')}</Button>
            <ConfirmButton
              variant="ghost"
              title={t('invite.stopTitle')}
              body={t('invite.stopBody')}
              confirm={t('invite.stopLink')}
              action={stop}
              failed={t('common.errorRetry')}
              busy={t('common.saving')}
            >
              {t('invite.stopLink')}
            </ConfirmButton>
          </>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t('invite.linkFor')}</p>
    </div>
  )
}
