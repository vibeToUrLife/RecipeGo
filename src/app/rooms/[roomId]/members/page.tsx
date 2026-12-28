import { notFound } from 'next/navigation'
import { AppNav } from '@/components/app-nav'
import { RoomSubNav } from '@/components/room-subnav'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MemberRow } from '@/components/member-row'
import { RoomExitButton } from '@/components/room-exit-button'
import { RoomNameForm } from '@/components/room-name-form'
import { InviteForm } from '@/components/invite-form'
import { InviteCancelButton } from '@/components/invite-cancel-button'
import { InviteLink } from '@/components/invite-link'
import { NotificationSettings } from '@/components/notification-settings'
import { getRoom, getRoomLink, listMembers, listRoomInvites } from '@/lib/data/rooms'
import { createClient } from '@/utils/supabase/server'
import { getT } from '@/lib/i18n-server'

export default async function MembersPage({
  params,
}: {
  params: Promise<{ roomId: string }>
}) {
  const { roomId } = await params

  const [room, members, invites, link, t] = await Promise.all([
    getRoom(roomId),
    listMembers(roomId),
    listRoomInvites(roomId),
    getRoomLink(roomId),
    getT(),
  ])

  if (!room) notFound()

  const {
    data: { user },
  } = await (await createClient()).auth.getUser()

  const isOwner = room.owner_id === user?.id

  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-6 font-serif text-2xl text-primary">{t('rooms.membersTitle', { room: room.name })}</h1>

        <RoomSubNav roomId={roomId} />

        {/* Members list */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="font-serif text-lg text-primary">{t('rooms.members')}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {members.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">{t('rooms.noMembers')}</p>
            ) : (
              members.map((m) => {
                const name = m.display_name ?? t('rooms.defaultMemberName')
                const canRemove = isOwner && m.user_id !== user?.id && m.role !== 'owner'
                return (
                  <MemberRow
                    key={m.user_id}
                    roomId={roomId}
                    userId={m.user_id}
                    name={name}
                    role={m.role}
                    canRemove={canRemove}
                  />
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Invite people */}
        {isOwner && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="font-serif text-lg text-primary">{t('invite.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <InviteLink room={room} link={link} />
              <section className="space-y-3 border-t pt-4">
                <h3 className="text-sm">{t('rooms.inviteByEmail')}</h3>
                <InviteForm roomId={roomId} />
                {invites.length > 0 && (
                  <div>
                    <h4 className="text-xs text-muted-foreground">{t('invite.notYet')}</h4>
                    <div className="divide-y">
                      {invites.map((i) => (
                        <div key={i.id} className="flex items-center justify-between gap-2 py-1.5">
                          <p className="min-w-0 text-sm break-words">{i.email}</p>
                          <InviteCancelButton roomId={roomId} inviteId={i.id} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </CardContent>
          </Card>
        )}

        <NotificationSettings />

        {/* Rename room */}
        {isOwner && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="font-serif text-lg text-primary">{t('rooms.renameRoom')}</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Keyed by the name, so one changed elsewhere shows in the box too. */}
              <RoomNameForm key={room.name} room={room} />
            </CardContent>
          </Card>
        )}

        <RoomExitButton room={room} isOwner={isOwner} />
      </main>
    </>
  )
}
