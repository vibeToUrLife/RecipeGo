import { cookies } from 'next/headers'
import { LoginCard } from '@/components/login-card'
import { LoginForm } from '@/components/login-form'
import { SignedOutCleanup } from '@/components/signed-out-cleanup'
import { getT } from '@/lib/i18n-server'
import { returnTo, roomLinkIn } from '@/lib/return-to'
import { isSessionCookie } from '@/utils/supabase/session-cookie'

const NOTICES = new Map([
  ['link-expired', 'login.linkExpired'],
  ['not-finished', 'login.notFinished'],
  ['password-set', 'login.passwordSet'],
])

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  const { next, notice } = await searchParams
  const [t, jar] = await Promise.all([getT(), cookies()])
  // The proxy keeps signed-in people off this page, and drops a session that has
  // ended. One that's still here couldn't be checked: not a sign-out.
  const signedOut = !jar.getAll().some(({ name, value }) => value && isSessionCookie(name))
  const said = NOTICES.get(notice ?? '')
  const page = returnTo(next)
  return (
    <LoginCard subtitle={t(roomLinkIn(page) ? 'login.toJoin' : 'login.subtitle')}>
      {signedOut && <SignedOutCleanup />}
      <LoginForm next={page} notice={said && t(said)} />
    </LoginCard>
  )
}
