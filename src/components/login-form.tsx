'use client'
import { useActionState, useEffect, type ComponentProps } from 'react'
import { useFormStatus } from 'react-dom'
import { unstable_rethrow } from 'next/navigation'
import { forgotPassword, login, signup, type SignInAnswer } from '@/app/login/actions'
import { signInWithGoogle } from '@/app/login/oauth'
import { useT } from '@/components/i18n-provider'
import { Button, GROWS } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { page } from '@/lib/recover'
import { NEW_PASSWORD } from '@/lib/return-to'

const WAYS = { login, signup, google: signInWithGoogle, forgot: forgotPassword }
type State = SignInAnswer & { email?: string }
const WIDE = `${GROWS} w-full`

// Signs in, or up, and goes on to `next`, the page asked for before. What's
// wrong is said here, by the form, with the email still in it.
export function LoginForm({ next, notice }: { next: string | null; notice?: string }) {
  const t = useT()
  const [state, submit] = useActionState(
    async (_: State, form: FormData): Promise<State> => {
      const email = String(form.get('email') ?? '')
      try {
        return { ...(await WAYS[form.get('way') as keyof typeof WAYS](form)), email }
      } catch (e) {
        unstable_rethrow(e)
        return { error: t('login.failed'), email }
      }
    },
    { message: notice },
  )
  // The link to set a new password leads here if it isn't allowed to lead
  // straight to /auth/callback (Supabase → URL Configuration). With a notice,
  // what's after the "#" is about that: a link to confirm an account that had
  // been used, or Google's refusal, ended up as a password to set.
  useEffect(() => {
    if (!notice && /[#&](access_token|error_code)=/.test(location.hash)) page.replace(NEW_PASSWORD + location.hash)
  }, [notice])
  return (
    <form action={submit} className="space-y-4">
      {state.error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">{state.error}</p>
      )}
      {state.message && (
        <p role="status" className="rounded-lg bg-secondary px-3.5 py-2.5 text-sm">{state.message}</p>
      )}
      <input type="hidden" name="next" value={next ?? ''} />
      <div className="space-y-2">
        <Label htmlFor="email">{t('login.email')}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">{t('login.password')}</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={6} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Way value="login" className="flex-1">{t('login.logIn')}</Way>
        <Way value="signup" variant="secondary" className="flex-1">{t('login.signUp')}</Way>
      </div>
      <Way value="google" variant="secondary" className={WIDE} formNoValidate>{t('login.continueGoogle')}</Way>
      {/* After the others, as Enter presses the first. */}
      <Way value="forgot" variant="link" className={WIDE} formNoValidate>{t('login.forgot')}</Way>
    </form>
  )
}

// One of the ways in. Pressing one holds them all until it's answered: a second
// press on "Sign up" was refused as too soon after the first, and that was all
// they were told.
function Way({ value, children, ...props }: ComponentProps<typeof Button> & { value: keyof typeof WAYS }) {
  const t = useT()
  const { pending, data } = useFormStatus()
  return (
    <Button type="submit" name="way" value={value} disabled={pending} {...props}>
      {pending && data.get('way') === value ? t('login.wait') : children}
    </Button>
  )
}
