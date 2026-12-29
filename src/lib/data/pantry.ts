import 'server-only'
import { createClient } from '@/utils/supabase/server'
import { atHomeFor, homeRows, toUseUp } from '@/lib/cook/at-home'
import { normalizeIng, notThere, type AtHome, type HomeThing } from '@/lib/cook/match'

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

// What there is at home of a recipe's ingredients, by their names: at the room's,
// for a recipe of a room. It's an extra: when it can't be told, there's none.
export async function atHomeOf(recipe: { room_id: string | null; ingredients: { name: string }[] }): Promise<Map<string, HomeThing[]>> {
  const rows = await listPantry(recipe.room_id).catch(() => [])
  return atHomeFor(recipe.ingredients.map((i) => i.name), rows)
}

// Whether there's anything at home to choose a dish by. An extra as well.
export async function isAnyToUseUp(roomId: string | null = null): Promise<boolean> {
  return toUseUp(await listPantry(roomId).catch(() => [])).length > 0
}

// Adds some things. What's there already stays as it is, with the amount noted,
// unless it comes with another.
export async function addToPantry(roomId: string | null, things: AtHome[]): Promise<void> {
  await Promise.all([
    put(roomId, things.filter((i) => i.amount)),
    put(roomId, things.filter((i) => !i.amount), { keep: true }),
  ])
}

// Add the item if needed and set/clear its free-text amount ("how much left").
export async function setPantryAmount(roomId: string | null, name: string, amount: string | null): Promise<void> {
  await put(roomId, [{ name, amount: amount?.trim() || null }])
}

// Puts what you have yourself in with the room's, amounts and all. What's there
// already, under whatever name, stays as it is, and so does your own.
export async function copyPantryToRoom(roomId: string): Promise<void> {
  const [mine, there] = await Promise.all([listPantry(), listPantry(roomId)])
  await put(roomId, notThere(homeRows(mine), homeRows(there)), { keep: true })
}

async function put(roomId: string | null, items: AtHome[], { keep = false } = {}): Promise<void> {
  if (items.length === 0) return
  const s = await createClient()
  // Each once: the database won't change one row twice in one go.
  const rows = [...new Map(items.map((i) => [normalizeIng(i.name), i.amount]))].map(([name, amount]) => ({ name, amount }))
  // Your own rows' user_id defaults to auth.uid() in the database.
  const { error } = await (roomId
    ? s.from('room_pantry_items').upsert(rows.map((r) => ({ ...r, room_id: roomId })), { onConflict: 'room_id,name', ignoreDuplicates: keep })
    : s.from('pantry_items').upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: keep }))
  if (error) throw error
}

// Any of these names, for a filter. The library's own `in` doesn't see to the
// quotes within one, and 8" tortillas, warm was never found.
const anyOf = (names: string[]) => `(${names.map((name) => `"${normalizeIng(name).replace(/["\\]/g, '\\$&')}"`).join(',')})`

// Takes off what's used up. One food may be there under several names.
export async function removeFromPantry(roomId: string | null, names: string[]): Promise<void> {
  if (names.length === 0) return
  const s = await createClient()
  if (roomId) {
    const { error } = await s.from('room_pantry_items').delete().eq('room_id', roomId).filter('name', 'in', anyOf(names))
    if (error) throw error
    return
  }
  const { data: { user }, error: authError } = await s.auth.getUser()
  if (authError) throw authError
  if (!user) throw new Error('Not authenticated')
  // Explicit user_id filter as defense in depth (RLS also scopes this).
  const { error } = await s.from('pantry_items').delete().eq('user_id', user.id).filter('name', 'in', anyOf(names))
  if (error) throw error
}
