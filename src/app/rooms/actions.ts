'use server'
import { revalidatePath } from 'next/cache'
import { redirect, RedirectType } from 'next/navigation'
import * as rooms from '@/lib/data/rooms'
import { clearUnusedPhotos, photosOf } from '@/lib/data/photos'
import { isValidEmail } from '@/lib/email'
import { getT } from '@/lib/i18n-server'
import { notifyInvitee, notifyRoom } from '@/lib/push/send'
import type { Answer } from '@/lib/attempt'

const MAX_ROOM_NAME = 100

// What's wrong with a name for a room, if anything.
async function wrongName(name: string): Promise<string | null> {
  const t = await getT()
  if (!name) return t('rooms.nameNeeded')
  return name.length > MAX_ROOM_NAME ? t('rooms.nameTooLong', { n: MAX_ROOM_NAME }) : null
}

export async function createRoomAction(typed: string): Promise<Answer> {
  const name = typed.trim()
  const error = await wrongName(name)
  if (error) return { error }
  const id = await rooms.createRoom(name)
  revalidatePath('/', 'layout')
  redirect(`/rooms/${id}`)
}

export async function renameRoomAction(roomId: string, typed: string): Promise<Answer> {
  const name = typed.trim()
  const error = await wrongName(name)
  if (error) return { error }
  await rooms.renameRoom(roomId, name)
  revalidatePath('/', 'layout')
  return {}
}

export async function inviteAction(roomId: string, email: string): Promise<Answer> {
  const t = await getT()
  if (!isValidEmail(email)) return { error: t('invite.badEmail') }
  if (await rooms.inviteToRoom(roomId, email) === 'member') return { error: t('invite.alreadyMember') }
  notifyInvitee(roomId, email)
  revalidatePath(`/rooms/${roomId}/members`)
  return {}
}

// The link to send someone, which works for another week from now.
export async function roomLinkAction(roomId: string): Promise<Answer<{ token: string }>> {
  const token = await rooms.renewRoomLink(roomId)
  revalidatePath(`/rooms/${roomId}/members`)
  return { token }
}

export async function stopRoomLinkAction(roomId: string): Promise<Answer> {
  await rooms.stopRoomLink(roomId)
  revalidatePath(`/rooms/${roomId}/members`)
  return {}
}

export async function cancelInviteAction(roomId: string, inviteId: string): Promise<Answer> {
  await rooms.cancelInvite(inviteId)
  revalidatePath(`/rooms/${roomId}/members`)
  return {}
}

export async function acceptInviteAction(id: string): Promise<Answer> {
  return join(() => rooms.acceptInvite(id), 'invite.gone')
}

export async function joinByLinkAction(token: string): Promise<Answer> {
  return join(() => rooms.joinByLink(token), 'join.over')
}

// Goes on into the room, and tells the others in it.
async function join(toRoom: () => Promise<string>, over: string): Promise<Answer> {
  let roomId: string
  try {
    roomId = await toRoom()
  } catch (e) {
    // The one thing the database refuses in words of its own: an invite that
    // has been withdrawn, or answered already, or a link that no longer works.
    if ((e as { code?: string }).code !== 'P0001') throw e
    revalidatePath('/', 'layout')
    return { error: (await getT())(over) }
  }
  notifyRoom({ roomId, change: { kind: 'joined' } })
  revalidatePath('/', 'layout')
  redirect(`/rooms/${roomId}`)
}

export async function declineInviteAction(id: string): Promise<Answer> {
  await rooms.declineInvite(id)
  revalidatePath('/', 'layout') // every page's menu counts them
  return {}
}

export async function removeMemberAction(roomId: string, userId: string): Promise<Answer> {
  await rooms.removeMember(roomId, userId)
  revalidatePath(`/rooms/${roomId}/members`)
  return {}
}

// Both go to the list of rooms in place of the room's page, which Back would
// find gone.
export async function leaveRoomAction(roomId: string): Promise<Answer> {
  await rooms.leaveRoom(roomId)
  revalidatePath('/', 'layout')
  redirect('/rooms', RedirectType.replace)
}

export async function deleteRoomAction(roomId: string): Promise<Answer> {
  const photos = await photosOf({ room: roomId }) // of its recipes, which go with it
  await rooms.deleteRoom(roomId)
  clearUnusedPhotos(photos)
  revalidatePath('/', 'layout')
  redirect('/rooms', RedirectType.replace)
}
