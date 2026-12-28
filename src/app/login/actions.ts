'use server'
import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js'
import type { Answer } from '@/lib/attempt'
import { getT } from '@/lib/i18n-server'
import { homeFor } from '@/lib/last-collection'
import { COME_BACK, comeBack, returnTo, roomLinkIn } from '@/lib/return-to'
import { createClient } from '@/utils/supabase/server'
import { withoutSession } from '@/utils/supabase/without-session'

// What signing in answers when it doesn't go on to the app: what's wrong, or
// what's to be done first.
export type SignInAnswer = Answer<{ message: string }>

export async function login(form: FormData): Promise<SignInAnswer> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword(typed(form))
  if (error) return { error: await why(error) }
  // Straight to the page it ends on. Sent to "/", which the proxy sends on to
  // the room used last, the browser was given that room's page as if it were
  // "/", and its links led to your own recipes.
  const home = await homeFor(supabase, data.user.id, (await cookies()).get('last_collection')?.value)
  revalidatePath('/', 'layout')
  redirect(returnTo(form.get('next')) ?? home)
}

export async function signup(form: FormData): Promise<SignInAnswer> {
  const [supabase, t] = await Promise.all([createClient(), getT()])
  const credentials = typed(form)
  const next = returnTo(form.get('next'))
  const link = roomLinkIn(next)
  const { data, error } = await supabase.auth.signUp({
    ...credentials,
    options: {
      // Where the link in the confirmation email leads, to be signed in there.
      emailRedirectTo: await callback(),
      // Which room they're on their way to: the database invites them to it, so
      // it's there wherever they open that link (handle_new_user).
      data: link ? { room_link: link } : undefined,
    },
  })
  if (error) return { error: await why(error, 'login.mailDown') }
  // With an account already, they may be answered as if this had made one, and
  // sent nothing. What gives it away is that the account has no way in.
  if (data.user?.identities?.length === 0) return { error: t('login.exists') }
  if (!data.session) {
    if (next) (await cookies()).set(COME_BACK, next, comeBack(60))
    return { message: t('login.checkEmail', { email: credentials.email }) }
  }
  revalidatePath('/', 'layout')
  redirect(next ?? '/')
}

// Sends the link to set a new password with. It isn't tied to this browser, as
// it's often opened in another: a mail app's own, or Safari rather than the app
// on the Home Screen.
export async function forgotPassword(form: FormData): Promise<SignInAnswer> {
  const t = await getT()
  const { email } = typed(form)
  if (!email) return { error: t('login.emailFirst') }
  const { error } = await withoutSession().auth.resetPasswordForEmail(email, { redirectTo: await callback() })
  if (error) return { error: await why(error, 'login.mailDown') }
  return { message: t('login.resetSent', { email }) }
}

// Sets a new password for whoever that link was sent to, with the keys to their
// account it brought along, and logs them in here with it. The session this
// browser may have has no part in it: it can be somebody else's.
export async function setNewPassword(keys: { access: string; refresh: string }, password: string): Promise<Answer<{ home: string }>> {
  const link = withoutSession()
  const opened = await link.auth.setSession({ access_token: keys.access, refresh_token: keys.refresh })
  if (isAuthRetryableFetchError(opened.error)) return { error: await why(opened.error) }
  if (opened.error) return { error: (await getT())('newPassword.expired') }
  // This logs them out everywhere else, along with anyone who'd got in.
  const { data, error } = await link.auth.updateUser({ password })
  if (error) return { error: await why(error) }
  await link.auth.signOut({ scope: 'local' }) // whoever comes across the link can't get in with it
  const supabase = await createClient()
  const { error: notIn } = await supabase.auth.signInWithPassword({ email: data.user.email!, password })
  if (notIn) return { home: '/login?notice=password-set' }
  return { home: await homeFor(supabase, data.user.id, (await cookies()).get('last_collection')?.value) }
}

// Where the links in emails lead. Supabase only leads to the addresses it's been
// told of, to the letter.
const callback = async () => `${(await headers()).get('origin')}/auth/callback`

const typed = (form: FormData) => ({
  email: String(form.get('email') ?? '').trim(),
  password: String(form.get('password') ?? ''),
})

// Supabase's reasons, for people to read: it only gives them in English. What it
// says of itself, that something in it went wrong, is `broken`.
async function why(error: AuthError, broken = 'login.failed'): Promise<string> {
  const t = await getT()
  switch (error.code) {
    // Two limits by one name: one mail a minute to the same person, and so many
    // an hour to everyone.
    case 'over_email_send_rate_limit': {
      const seconds = /after (\d+) second/.exec(error.message)?.[1]
      return seconds ? t('login.justSent', { n: Number(seconds) || 1 }) : t('login.mailLimit')
    }
    // Supabase's own mail service only writes to the project's members (SETUP.md).
    case 'email_address_not_authorized': return t('login.cantMail')
    case 'same_password': return t('newPassword.same')
    case 'invalid_credentials': return t('login.badCredentials')
    case 'email_not_confirmed': return t('login.notConfirmed')
    case 'user_already_exists':
    case 'email_exists': return t('login.exists')
    case 'weak_password': return t('login.weakPassword')
    case 'validation_failed':
    case 'email_address_invalid': return t('login.badEmail')
  }
  if (error.status === 429) return t('login.tooMany')
  console.error('Signing in failed', error)
  // A mail server that turns Supabase away, or never answers, counts as its own
  // failure too. Which of the two, and why, is in its log (SETUP.md).
  return t(error.status === 500 || error.status === 504 ? broken : 'login.failed')
}
