import { createClient } from '@supabase/supabase-js'

// Supabase with nobody signed in, whoever this browser is signed in as, and
// what's done with it left out of the browser's cookies.
export const withoutSession = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
