import type { SupabaseClient } from '@supabase/supabase-js'
import { isUuid } from '@/lib/is-uuid'

// Where opening the app leads: the room used last, as the last_collection
// cookie has it (components/remember-collection.tsx), while they're still in
// it; else "/", your own recipes.
export async function homeFor(supabase: SupabaseClient, userId: string, last: string | undefined): Promise<string> {
  if (!last || !isUuid(last)) return '/'
  const { data } = await supabase
    .from('room_members')
    .select('room_id')
    .eq('room_id', last)
    .eq('user_id', userId)
    .maybeSingle()
  return data ? `/rooms/${last}` : '/'
}
