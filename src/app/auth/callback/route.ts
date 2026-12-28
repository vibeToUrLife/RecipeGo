import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { homeFor } from '@/lib/last-collection'
import { AFTER_GOOGLE, NEW_PASSWORD, returnTo } from '@/lib/return-to'
import { createClient } from '@/utils/supabase/server'

// Where Google, and the links in emails, come back to: the one that confirms an
// account with a code to sign in with, like Google, and the one to set a new
// password with what's after the "#", which only the browser gets to see.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  // The site as the browser knows it, rather than as the server behind it does.
  const host = request.headers.get('x-forwarded-host')
  const site = host ? `${request.headers.get('x-forwarded-proto')?.split(',')[0] ?? 'https'}://${host}` : origin

  const jar = await cookies()
  const next = returnTo(jar.get(AFTER_GOOGLE)?.value)
  jar.delete({ name: AFTER_GOOGLE, path: '/auth/callback' })

  const code = searchParams.get('code')
  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const home = next ?? (await homeFor(supabase, data.user.id, jar.get('last_collection')?.value))
      return NextResponse.redirect(site + home)
    }
  }
  if (!code && !searchParams.has('error') && !searchParams.has('error_code')) return toNewPassword()
  // Back to the login page, which says so. The usual reasons: they changed
  // their mind at Google; the link had been used, or was too old; or it was
  // opened in another browser than the one they signed up in, in which case the
  // email is confirmed all the same, and they can log in.
  const notice = searchParams.get('error_code') === 'otp_expired' ? 'link-expired' : 'not-finished'
  return NextResponse.redirect(`${site}/login?notice=${notice}`)
}

// A page that goes on by itself, rather than a redirect: not every browser takes
// what's after the "#" along over a second one, and the link is used up by then.
const toNewPassword = () => new Response(
  `<!doctype html><meta name="color-scheme" content="light dark"><title>RecipeGo</title><script>location.replace('${NEW_PASSWORD}' + location.hash)</script>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
)
