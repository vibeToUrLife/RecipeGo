import { cookies } from 'next/headers'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BrandMark } from '@/components/icons'
import { LoginForm } from '@/components/login-form'
import { SignedOutCleanup } from '@/components/signed-out-cleanup'
import { getT } from '@/lib/i18n-server'
import { returnTo } from '@/lib/return-to'
import { isSessionCookie } from '@/utils/supabase/session-cookie'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  const { next, notice } = await searchParams
  const [t, jar] = await Promise.all([getT(), cookies()])
  // The proxy keeps signed-in people off this page, and drops a session that has
  // ended. One that's still here couldn't be checked: not a sign-out.
  const signedOut = !jar.getAll().some(({ name, value }) => value && isSessionCookie(name))
  const said = notice === 'link-expired' ? t('login.linkExpired') : notice === 'not-finished' ? t('login.notFinished') : undefined
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      {signedOut && <SignedOutCleanup />}
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-3xl"><BrandMark className="size-9" />RecipeGo</CardTitle>
          <p className="text-sm text-muted-foreground">{t('login.subtitle')}</p>
        </CardHeader>
        <CardContent>
          <LoginForm next={returnTo(next)} notice={said} />
        </CardContent>
      </Card>
    </main>
  )
}
