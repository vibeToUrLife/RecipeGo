'use server'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { SignInAnswer } from '@/app/login/actions'
import { getT } from '@/lib/i18n-server'
import { AFTER_GOOGLE, returnTo } from '@/lib/return-to'
import { createClient } from '@/utils/supabase/server'

export async function signInWithGoogle(form: FormData): Promise<SignInAnswer> {
  const supabase = await createClient()
  const origin = (await headers()).get('origin')!
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}/auth/callback`,
      // Google otherwise signs you straight back in with the account you used
      // last, so someone who picked the wrong one could never pick another.
      // This has it show its list of accounts (and "Use another account") every
      // time.
      queryParams: { prompt: 'select_account' },
    },
  })
  if (error) return { error: (await getT())('login.failed') }
  // The page to go on to afterwards is kept here rather than put in redirectTo:
  // Supabase only goes back to the addresses it's been told of, to the letter.
  const next = returnTo(form.get('next'))
  if (next) (await cookies()).set(AFTER_GOOGLE, next, { path: '/auth/callback', maxAge: 600, httpOnly: true, sameSite: 'lax' })
  redirect(data.url)
}
