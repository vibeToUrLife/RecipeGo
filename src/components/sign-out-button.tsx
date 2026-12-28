'use client'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { useT } from '@/components/i18n-provider'
import { page } from '@/lib/recover'
import { forgetAllUnsaved } from '@/lib/recipe/form-values'

// What signs them out, and whether it's under way.
export function useSignOut() {
  const t = useT()
  const [leaving, start] = useTransition()
  const leave = () => start(async () => {
    const done = await fetch('/auth/sign-out', { method: 'POST' }).catch(() => null)
    if (!done?.ok) {
      toast.error(t('common.errorRetry'))
      return
    }
    // A page from the server rather than this one carrying on, so nothing of
    // theirs is left in it for whoever's next.
    forgetAllUnsaved()
    page.open('/login')
  })
  return { leaving, leave }
}

export function SignOutButton({ className }: { className?: string }) {
  const t = useT()
  const { leaving, leave } = useSignOut()
  return <button type="button" onClick={leave} disabled={leaving} className={className}>{t('nav.signOut')}</button>
}
