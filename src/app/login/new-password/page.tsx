import { LoginCard } from '@/components/login-card'
import { NewPasswordForm } from '@/components/new-password-form'
import { getT } from '@/lib/i18n-server'

// Where the link in a "forgot your password" email ends up, by way of
// /auth/callback.
export default async function NewPasswordPage() {
  const t = await getT()
  return (
    <LoginCard subtitle={t('newPassword.title')}>
      <NewPasswordForm />
    </LoginCard>
  )
}
