'use client'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { createRoomAction, renameRoomAction } from '@/app/rooms/actions'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/components/i18n-provider'

// The name of a room: a new one, which it then opens, or `room`'s, to change.
// What was typed stays in the box if it can't be saved.
export function RoomNameForm({ room }: { room?: { id: string; name: string } }) {
  const t = useT()
  const [name, setName] = useState(room?.name ?? '')
  const [pending, start] = useRequest()

  function submit(e: FormEvent) {
    e.preventDefault()
    start(async () => {
      const saved = await attempt(() => (room ? renameRoomAction(room.id, name) : createRoomAction(name)), t('common.errorRetry'))
      if (saved && room) toast.success(t('rooms.renamed'))
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <div className="min-w-[min(8rem,100%)] flex-1 space-y-1">
        <Label htmlFor="room-name" className="sr-only">{t('rooms.roomName')}</Label>
        <Input
          id="room-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('rooms.namePlaceholder')}
          maxLength={100}
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? t('common.saving') : t(room ? 'common.save' : 'rooms.createBtn')}
      </Button>
    </form>
  )
}
