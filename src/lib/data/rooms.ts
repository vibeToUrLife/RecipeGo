import 'server-only'
import { cache } from 'react'
import { createClient } from '@/utils/supabase/server'
import type { LinkedRoom, MemberWithName, PendingInvite, Room, RoomInvite, RoomLink, RoomMember } from '@/lib/db-types'
import { normalizeEmail } from '@/lib/email'

export async function listMyRooms(): Promise<Room[]> {
  const s = await createClient()
  const { data, error } = await s.from('rooms').select('*').order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

export const getRoom = cache(async (id: string): Promise<Room | null> => {
  const s = await createClient()
  const { data, error } = await s.from('rooms').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data ?? null
})

export async function createRoom(name: string): Promise<string> {
  const s = await createClient()
  const { data, error } = await s.from('rooms').insert({ name }).select('id').single()
  if (error) throw error
  return data.id
}

export async function renameRoom(id: string, name: string): Promise<void> {
  const s = await createClient()
  const { error } = await s.from('rooms').update({ name }).eq('id', id)
  if (error) throw error
}

// With everything in it: its recipes, plan, list and invites.
export async function deleteRoom(id: string): Promise<void> {
  const s = await createClient()
  const { error } = await s.from('rooms').delete().eq('id', id)
  if (error) throw error
}

export async function listMembers(roomId: string): Promise<MemberWithName[]> {
  const s = await createClient()
  const { data: members, error } = await s.from('room_members').select('*').eq('room_id', roomId)
  if (error) throw error
  const ids = (members ?? []).map((m) => m.user_id)
  let names: Record<string, string | null> = {}
  if (ids.length) {
    const { data: profs, error: pErr } = await s.from('profiles').select('id, display_name').in('id', ids)
    if (pErr) throw pErr
    names = Object.fromEntries(
      (profs ?? []).map((p: { id: string; display_name: string | null }) => [p.id, p.display_name]),
    )
  }
  return (members ?? []).map((m: RoomMember) => ({ room_id: m.room_id, user_id: m.user_id, role: m.role, joined_at: m.joined_at, display_name: names[m.user_id] ?? null }))
}

export async function removeMember(roomId: string, userId: string): Promise<void> {
  const s = await createClient()
  const { error } = await s.from('room_members').delete().eq('room_id', roomId).eq('user_id', userId)
  if (error) throw error
}

export async function leaveRoom(roomId: string): Promise<void> {
  const s = await createClient()
  const { data: { user }, error: authError } = await s.auth.getUser()
  if (authError) throw authError
  if (!user) throw new Error('Not authenticated')
  const { error } = await s.from('room_members').delete().eq('room_id', roomId).eq('user_id', user.id)
  if (error) throw error
}

// Invites someone to a room by e-mail address, or invites them again: after
// they declined, or left. 'member': they're in it already.
export async function inviteToRoom(roomId: string, email: string): Promise<'invited' | 'member'> {
  const s = await createClient()
  const { data, error } = await s.rpc('invite_to_room', { p_room: roomId, p_email: normalizeEmail(email) })
  if (error) throw error
  return data as 'invited' | 'member'
}

export async function listRoomInvites(roomId: string): Promise<RoomInvite[]> {
  const s = await createClient()
  const { data, error } = await s.from('room_invites').select('*').eq('room_id', roomId).eq('status', 'pending')
  if (error) throw error
  return data ?? []
}

// The invites waiting for you, oldest first. Every page's menu says so, and the
// page of rooms lists them: that's one question a page.
export const listMyPendingInvites = cache(async (): Promise<PendingInvite[]> => {
  // Uses the SECURITY DEFINER rpc so the room NAME is visible even though the
  // invitee is not yet a member (and thus cannot read public.rooms via RLS).
  const s = await createClient()
  const { data, error } = await s.rpc('my_pending_invites')
  if (error) throw error
  return data ?? []
})

// Answers with the room it was to.
export async function acceptInvite(inviteId: string): Promise<string> {
  const s = await createClient()
  const { error } = await s.rpc('accept_room_invite', { p_invite: inviteId })
  if (error) throw error
  const { data, error: lost } = await s.from('room_invites').select('room_id').eq('id', inviteId).single()
  if (lost) throw lost
  return data.room_id
}

export async function declineInvite(inviteId: string): Promise<void> {
  const s = await createClient()
  const { error } = await s.from('room_invites').update({ status: 'declined' }).eq('id', inviteId)
  if (error) throw error
}

// Owner cancels a pending invite they sent (RLS "invites delete" gates this to the room owner).
export async function cancelInvite(inviteId: string): Promise<void> {
  const s = await createClient()
  const { error } = await s.from('room_invites').delete().eq('id', inviteId)
  if (error) throw error
}

// The invite link a room has out, for its owner; null if it has none that works.
export async function getRoomLink(roomId: string): Promise<RoomLink | null> {
  const s = await createClient()
  const { data, error } = await s.from('room_links').select('token, expires_at')
    .eq('room_id', roomId).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (error) throw error
  return data
}

// The link to send, good for a week from now: the one that's out, or a new one.
export async function renewRoomLink(roomId: string): Promise<string> {
  const s = await createClient()
  const { data, error } = await s.rpc('room_link', { p_room: roomId })
  if (error) throw error
  return data
}

export async function stopRoomLink(roomId: string): Promise<void> {
  const s = await createClient()
  const { error } = await s.from('room_links').delete().eq('room_id', roomId)
  if (error) throw error
}

// Null for a link that doesn't work, or no longer does.
export async function roomOfLink(token: string): Promise<LinkedRoom | null> {
  const s = await createClient()
  const { data, error } = await s.rpc('room_of_link', { p_token: token }).maybeSingle<LinkedRoom>()
  if (error) throw error
  return data
}

// Answers with the room it was to.
export async function joinByLink(token: string): Promise<string> {
  const s = await createClient()
  const { data, error } = await s.rpc('join_by_link', { p_token: token })
  if (error) throw error
  return data
}
