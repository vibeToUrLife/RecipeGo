'use client'
import { useActionState, useEffect, useSyncExternalStore } from 'react'
import { setNewPassword } from '@/app/login/actions'
import { useT } from '@/components/i18n-provider'
import { forgetLastAccount } from '@/components/signed-out-cleanup'
import { Button, GROWS } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { fromBase64Url } from '@/lib/base64url'
import { forgetAllDrafts } from '@/lib/recipe/drafts'
import { page } from '@/lib/recover'

// What the link in the email brings along after the "#", unknown to the server.
// It's read once, as it's taken out of the address next, so as not to be left
// there, nor in the browser's list of pages, for whoever uses it after them.
// This page can still get at it for an hour: a phone often loads a page anew
// when they come back to it from another app, and the link only works once.
const AN_HOUR = 60 * 60 * 1000
let brought: string | null = null
const readOnce = () => (brought ??= location.hash || (history.state?.until > Date.now() ? history.state.brought : ''))

// The keys to their account, good for an hour. Whose it is only gets checked
// once they're used, but it's shown from the start: it needn't be the account
// they have in mind.
function keysIn(hash: string): { access: string; refresh: string; email: string } | null {
  const params = new URLSearchParams(hash.slice(1))
  const access = params.get('access_token')
  const refresh = params.get('refresh_token')
  if (!access || !refresh) return null
  try {
    const { email } = JSON.parse(new TextDecoder().decode(fromBase64Url(access.split('.')[1])))
    return { access, refresh, email }
  } catch {
    return null
  }
}

type State = { error?: string; leaving?: boolean }

export function NewPasswordForm() {
  const t = useT()
  const hash = useSyncExternalStore(() => () => {}, readOnce, () => null)
  const keys = hash === null ? null : keysIn(hash)
  useEffect(() => {
    if (hash && location.hash) history.replaceState({ brought: hash, until: Date.now() + AN_HOUR }, '', location.pathname)
  }, [hash])

  const [{ error, leaving }, submit, saving] = useActionState(async (_: State, form: FormData): Promise<State> => {
    try {
      const { home, error } = await setNewPassword(keys!, String(form.get('password')))
      if (!home) return { error }
      // Whoever was signed in here before leaves nothing behind.
      forgetAllDrafts()
      await forgetLastAccount()
      page.replace(home) // Back doesn't lead here again: the link has been used
      return { leaving: true }
    } catch {
      return { error: t('common.errorRetry') }
    }
  }, {})

  if (hash === null) return null
  // Supabase says when a link is no good any more. Without a word from it, they
  // didn't come by the link, or its keys are gone.
  const none = keys ? null : t(/[#&]error=/.test(hash) ? 'newPassword.expired' : 'newPassword.noLink')
  return (
    <form action={submit} className="space-y-4">
      {(error || none) && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">{error || none}</p>
      )}
      {keys && (
        <>
          <div className="space-y-2">
            <Label htmlFor="email">{t('login.email')}</Label>
            <Input id="email" type="email" autoComplete="username" readOnly value={keys.email} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t('newPassword.label')}</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={6} aria-describedby="others" />
            <p id="others" className="text-sm text-muted-foreground">{t('newPassword.others')}</p>
          </div>
          <Button type="submit" disabled={saving || leaving} className="w-full">{saving || leaving ? t('login.wait') : t('newPassword.save')}</Button>
        </>
      )}
      {/* A page of its own, which leaves the keys behind. */}
      <Button asChild variant="link" className={`${GROWS} w-full text-center`}><a href="/login">{t('newPassword.back')}</a></Button>
    </form>
  )
}
