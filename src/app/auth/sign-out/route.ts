import { cookies } from 'next/headers'
import { inTime } from '@/lib/in-time'
import { createClient } from '@/utils/supabase/server'
import { isSessionCookie } from '@/utils/supabase/session-cookie'

// Signs out here, and here only: it used to sign out every phone and computer
// they use, and take the notifications off each.
//
// Not a server action, as signing out is to work whatever state the page asking
// for it is in: from an older version of the app, or signed out already.
export async function POST(): Promise<Response> {
  const supabase = await createClient()
  const done = await inTime(supabase.auth.signOut({ scope: 'local' }))
  // With no answer from the sign-in service the session is left as it was, and
  // whoever opened the app here next would be in it. Being signed out only
  // takes this browser forgetting it.
  if (!done || done.error) {
    const jar = await cookies()
    for (const { name } of jar.getAll()) if (isSessionCookie(name)) jar.delete(name)
  }
  return new Response(null, { status: 204 })
}
