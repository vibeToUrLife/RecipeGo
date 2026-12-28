import 'server-only'
import { createClient } from '@/utils/supabase/server'
import { normalizeIng, type AtHome } from '@/lib/cook/match'

// What there is at home: a room's, which its members share, or your own (null).
// Each thing is there once, under its normalized name.

export async function listPantry(roomId: string | null = null): Promise<AtHome[]> {
  const s = await createClient()
  const { data, error } = await (roomId
    ? s.from('room_pantry_items').select('name, amount').eq('room_id', roomId)
    : s.from('pantry_items').select('name, amount'))
  if (error) throw error
  return (data ?? []) as AtHome[]
}

// Adds something. If it's there already it stays as it is, with the amount noted.
export async function addPantryItem(roomId: string | null, name: string): Promise<void> {
  await put(roomId, [{ name, amount: null }], { keep: true })
}

// Add the item if needed and set/clear its free-text amount ("how much left").
export async function setPantryAmount(roomId: string | null, name: string, amount: string | null): Promise<void> {
  await put(roomId, [{ name, amount: amount?.trim() || null }])
}

// Puts what you have yourself in with the room's, amounts and all. What's there
// already stays as it is, and so does your own.
export async function copyPantryToRoom(roomId: string): Promise<void> {
  await put(roomId, await listPantry(), { keep: true })
}

async function put(roomId: string | null, items: AtHome[], { keep = false } = {}): Promise<void> {
  if (items.length === 0) return
  const s = await createClient()
  const rows = items.map((i) => ({ name: normalizeIng(i.name), amount: i.amount }))
  // Your own rows' user_id defaults to auth.uid() in the database.
  const { error } = await (roomId
    ? s.from('room_pantry_items').upsert(rows.map((r) => ({ ...r, room_id: roomId })), { onConflict: 'room_id,name', ignoreDuplicates: keep })
    : s.from('pantry_items').upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: keep }))
  if (error) throw error
}

export async function removePantryItem(roomId: string | null, name: string): Promise<void> {
  const s = await createClient()
  const key = normalizeIng(name)
  if (roomId) {
    const { error } = await s.from('room_pantry_items').delete().eq('room_id', roomId).eq('name', key)
    if (error) throw error
    return
  }
  const { data: { user }, error: authError } = await s.auth.getUser()
  if (authError) throw authError
  if (!user) throw new Error('Not authenticated')
  // Explicit user_id filter as defense in depth (RLS also scopes this).
  const { error } = await s.from('pantry_items').delete().eq('user_id', user.id).eq('name', key)
  if (error) throw error
}
