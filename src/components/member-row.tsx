'use client'
import { toast } from 'sonner'
import { removeMemberAction } from '@/app/rooms/actions'
import { ConfirmButton } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'

interface MemberRowProps {
  roomId: string
  userId: string
  name: string
  role: string
  canRemove: boolean
}

export function MemberRow({ roomId, userId, name, role, canRemove }: MemberRowProps) {
  const t = useT()

  async function remove() {
    const answer = await removeMemberAction(roomId, userId)
    if (!answer.error) toast.success(t('rooms.memberRemoved'))
    return answer
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div className="flex min-w-0 flex-1 basis-40 flex-wrap items-center gap-x-2">
        <span className="min-w-0 font-medium">{name}</span>
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
          {t(role === 'owner' ? 'rooms.owner' : 'rooms.defaultMemberName')}
        </span>
      </div>

      {canRemove && (
        <ConfirmButton
          variant="outline"
          size="sm"
          title={t('rooms.removeTitle', { name })}
          body={t('rooms.removeBody')}
          confirm={t('rooms.removeMember')}
          action={remove}
          failed={t('common.errorRetry')}
          busy={t('common.removing')}
        >
          {t('rooms.removeMember')}
        </ConfirmButton>
      )}
    </div>
  )
}
