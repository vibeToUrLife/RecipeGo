'use client'
import { deleteRoomAction, leaveRoomAction } from '@/app/rooms/actions'
import { ConfirmButton } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'

// The way out of a room: its owner deletes it, for everyone in it, and anyone
// else leaves it.
export function RoomExitButton({ room, isOwner }: { room: { id: string; name: string }; isOwner: boolean }) {
  const t = useT()
  return isOwner ? (
    <ConfirmButton
      variant="destructive"
      size="sm"
      title={t('rooms.deleteTitle', { room: room.name })}
      body={t('rooms.deleteBody')}
      confirm={t('rooms.deleteRoom')}
      action={() => deleteRoomAction(room.id)}
      failed={t('common.errorRetry')}
      busy={t('detail.deleting')}
    >
      {t('rooms.deleteRoom')}
    </ConfirmButton>
  ) : (
    <ConfirmButton
      variant="secondary"
      size="sm"
      title={t('rooms.leaveTitle', { room: room.name })}
      body={t('rooms.leaveBody')}
      confirm={t('rooms.leaveRoom')}
      action={() => leaveRoomAction(room.id)}
      failed={t('common.errorRetry')}
      busy={t('rooms.leaving')}
    >
      {t('rooms.leaveRoom')}
    </ConfirmButton>
  )
}
