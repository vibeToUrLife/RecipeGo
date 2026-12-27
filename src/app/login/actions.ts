'use server'
import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { AuthError } from '@supabase/supabase-js'
import type { Answer } from '@/lib/attempt'
import { getT } from '@/lib/i18n-server'
import { homeFor } from '@/lib/last-collection'
import { returnTo } from '@/lib/return-to'
import { createClient } from '@/utils/supabase/server'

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
  const supabase = await createClient()
  const credentials = typed(form)
  const origin = (await headers()).get('origin')
  const { data, error } = await supabase.auth.signUp({
    ...credentials,
    // Where the link in the confirmation email leads, to be signed in there.
    options: { emailRedirectTo: `${origin}/auth/callback` },
  })
  if (error) return { error: await why(error) }
  if (!data.session) return { message: (await getT())('login.checkEmail', { email: credentials.email }) }
  revalidatePath('/', 'layout')
  redirect(returnTo(form.get('next')) ?? '/')
}

const typed = (form: FormData) => ({
  email: String(form.get('email') ?? '').trim(),
  password: String(form.get('password') ?? ''),
})

// Supabase's reasons, for people to read: it only gives them in English.
async function why(error: AuthError): Promise<string> {
  const t = await getT()
  if (error.status === 429) return t('login.tooMany')
  switch (error.code) {
    case 'invalid_credentials': return t('login.badCredentials')
    case 'email_not_confirmed': return t('login.notConfirmed')
    case 'user_already_exists':
    case 'email_exists': return t('login.exists')
    case 'weak_password': return t('login.weakPassword')
    case 'validation_failed':
    case 'email_address_invalid': return t('login.badEmail')
  }
  console.error('Signing in failed', error)
  return t('login.failed')
}
