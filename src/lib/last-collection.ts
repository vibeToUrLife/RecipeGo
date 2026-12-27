import type { SupabaseClient } from '@supabase/supabase-js'

const ROOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Where opening the app leads: the room used last, as the last_collection
// cookie has it (components/remember-collection.tsx), while they're still in
// it; else "/", your own recipes.
export async function homeFor(supabase: SupabaseClient, userId: string, last: string | undefined): Promise<string> {
  if (!last || !ROOM_ID.test(last)) return '/'
  const { data } = await supabase
    .from('room_members')
    .select('room_id')
    .eq('room_id', last)
    .eq('user_id', userId)
    .maybeSingle()
  return data ? `/rooms/${last}` : '/'
}
