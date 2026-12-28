import Link from 'next/link'
import { AppNav } from '@/components/app-nav'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ForgetOtherRooms } from '@/components/forget-other-rooms'
import { InviteActions } from '@/components/invite-actions'
import { RoomNameForm } from '@/components/room-name-form'
import { NotificationSettings } from '@/components/notification-settings'
import { listMyRooms, listMyPendingInvites } from '@/lib/data/rooms'
import { getT } from '@/lib/i18n-server'

export default async function RoomsPage() {
  const [rooms, invites, t] = await Promise.all([listMyRooms(), listMyPendingInvites(), getT()])
  const pendingInvites = (
    <section className="mb-8">
      <h2 className="mb-3 font-serif text-xl text-primary">{t('rooms.pendingInvites')}</h2>
      {invites.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('rooms.noInvites')}</p>
      ) : (
        <div className="space-y-2">
          {invites.map((i) => (
            <Card key={i.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="min-w-0 flex-1 basis-40 font-medium">{t('invite.from', { who: i.invited_by_name ?? t('push.someone'), room: i.room_name })}</span>
                <InviteActions inviteId={i.id} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  )

  return (
    <>
      <AppNav />
      <ForgetOtherRooms rooms={rooms.map((r) => r.id)} />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-6 font-serif text-2xl text-primary">{t('rooms.title')}</h1>

        {/* First of all when there are any, as they wait for an answer. */}
        {invites.length > 0 && pendingInvites}

        {/* Create a room */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="font-serif text-lg text-primary">{t('rooms.create')}</CardTitle>
          </CardHeader>
          <CardContent>
            <RoomNameForm />
          </CardContent>
        </Card>

        <NotificationSettings />

        {/* Your rooms */}
        <section className="mb-8">
          <h2 className="mb-3 font-serif text-xl text-primary">{t('rooms.yourRooms')}</h2>
          {rooms.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('rooms.noRooms')}</p>
          ) : (
            <div className="space-y-2">
              {rooms.map((r) => (
                <Card key={r.id}>
                  <CardContent className="flex items-center justify-between gap-2 py-3">
                    <span className="min-w-0 font-medium">{r.name}</span>
                    <Button asChild size="sm" variant="secondary">
                      <Link href={`/rooms/${r.id}`}>{t('rooms.open')}</Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>

        {invites.length === 0 && pendingInvites}
      </main>
    </>
  )
}
