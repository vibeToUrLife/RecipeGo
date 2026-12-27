import 'server-only'
import { createClient } from '@supabase/supabase-js'

// The service role client: past RLS, so only for what nobody can be let do as
// themselves, in lib/push/send.ts (the phones to notify) and lib/data/photos.ts
// (taking photos out of storage). Both do without until the server has the key.
export const hasServiceKey = (): boolean =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)

export const createAdminClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
