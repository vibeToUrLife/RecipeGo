import { createServerClient } from '@supabase/ssr'
import { isAuthSessionMissingError, type AuthError } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { inTime } from '@/lib/in-time'
import { homeFor } from '@/lib/last-collection'
import { loginFor, NEW_PASSWORD, returnTo } from '@/lib/return-to'
import { SIGNED_OUT } from '@/lib/signed-out'
import { unavailable } from './unavailable'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Who's asking: their session, renewed if it's run out, and then whether the
  // sign-in service still stands by it. No answer from it (down for a moment,
  // or busy) isn't the same as their being signed out, which has this phone
  // forget its lists and notifications; so that's told apart, and leaves the
  // session's cookies as they are.
  const kept = await inTime(supabase.auth.getSession())
  if (!kept || noAnswer(kept.error)) return unavailable()
  const checked = kept.data.session ? await inTime(supabase.auth.getUser()) : { data: { user: null }, error: kept.error }
  // A session that hasn't run out is all the database asks for.
  if (!checked || noAnswer(checked.error)) return supabaseResponse
  const { user } = checked.data

  const { pathname: path, search, searchParams } = request.nextUrl
  // A session renewed just now, or found to have ended, has to reach the
  // browser whatever it's answered.
  const withSession = (response: NextResponse) => {
    supabaseResponse.cookies.getAll().forEach((c) => response.cookies.set(c))
    return response
  }
  const goTo = (page: string) => withSession(NextResponse.redirect(new URL(page, request.nextUrl)))

  if (!user && path !== '/login' && path !== NEW_PASSWORD) {
    // A page left open: what it asks for fails, saying why, for the page to
    // tell them (components/watch-answers.tsx). Sent to the login page instead,
    // it could make nothing of what it got back.
    if (request.headers.has('next-action') || path.startsWith('/api/')) {
      return withSession(new NextResponse(SIGNED_OUT, { status: 401, headers: { 'Content-Type': 'text/plain' } }))
    }
    // The link in the email that confirms an account leads here if it isn't
    // allowed to lead straight to /auth/callback (Supabase → URL Configuration).
    if (path === '/' && (searchParams.has('code') || searchParams.has('error_code'))) return goTo(`/auth/callback${search}`)
    return goTo(loginFor(path + search))
  }

  // Signed in already: Back after signing in, or an address the browser filled
  // in, isn't meant to sign them out of this phone's lists and notifications.
  if (user && path === '/login' && request.method === 'GET') return goTo(returnTo(searchParams.get('next')) ?? '/')

  // A fresh visit to "/" goes back to the room used last. That's decided here,
  // before any of the page is sent: decided in the page, after Next had started
  // streaming it, the redirect could only be a refresh of the whole page a
  // moment later, which slowed opening the app and cut its welcome animation
  // short.
  //
  // Only a visit: something to save comes here too, from a page that can't do it
  // itself. Next.js hands on a recipe's heart like that when it was pressed on
  // the way to another page, and sent elsewhere from here, it was lost.
  if (user && path === '/' && request.method === 'GET' && !searchParams.get('home')) {
    const home = await homeFor(supabase, user.id, request.cookies.get('last_collection')?.value)
    if (home !== '/') return goTo(home)
  }

  return supabaseResponse
}

const noAnswer = (error: AuthError | null) =>
  !!error && !isAuthSessionMissingError(error) && (!error.status || error.status === 429 || error.status >= 500)
