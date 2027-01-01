import Link from 'next/link'
import { GoOn } from '@/components/go-on'
import { JoinRoomButton } from '@/components/join-room-button'
import { LoginCard } from '@/components/login-card'
import { Button } from '@/components/ui/button'
import { roomOfLink } from '@/lib/data/rooms'
import { getT } from '@/lib/i18n-server'
import { isUuid } from '@/lib/is-uuid'
import Loading from './loading'

// Where a room's invite link leads. It asks: opening a link isn't saying yes,
// and chats open the ones in a message to show what they are.
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const [room, t] = await Promise.all([isUuid(token) ? roomOfLink(token) : null, getT()])
  if (room?.joined) return <GoOn to={`/rooms/${room.room_id}`}><Loading /></GoOn>
  if (!room) {
    return (
      <LoginCard>
        <p className="mb-5 text-base">{t('join.over')}</p>
        <Button asChild className="w-full"><Link href="/">{t('join.toApp')}</Link></Button>
      </LoginCard>
    )
  }
  return (
    <LoginCard>
      <h1 className="text-lg font-medium">{t('invite.from', { who: room.owner_name ?? t('push.someone'), room: room.room_name })}</h1>
      <p className="mt-1 mb-5 text-sm text-muted-foreground">{t('join.what')}</p>
      <div className="space-y-2">
        <JoinRoomButton token={token} />
        <Button asChild variant="ghost" className="w-full"><Link href="/">{t('join.notNow')}</Link></Button>
      </div>
    </LoginCard>
  )
}
