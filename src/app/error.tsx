'use client' // Error boundaries must be Client Components.
import type { ErrorInfo } from 'next/error'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { useT } from '@/components/i18n-provider'
import { BrandMark } from '@/components/icons'
import { useRecovery } from '@/lib/use-recovery'

// Catches render failures anywhere below the root layout. Most go away with a
// fresh copy of the page (lib/recover.ts), so it reloads by itself, the welcome
// animation's terracotta covering the screen till that comes. Only when that's
// been tried twice in the last minute, or gets nowhere, does it show the error,
// with its Retry.
// Next's own type for what it hands over: the names in it have changed before.
export default function Error({ error, retry }: ErrorInfo) {
  const t = useT()
  const digest = (error as { digest?: string } | null)?.digest
  const reloading = useRecovery(error)

  // A <main>, as every page has: without one it's taken for blank, and loaded
  // again (components/never-blank.tsx) with this reload still on its way.
  if (reloading) return <main className="splash-cover" aria-hidden />

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <BrandMark className="size-14" />
      <h1 className="font-serif text-2xl text-primary">{t('error.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('error.body')}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>{t('error.retry')}</Button>
        <Button asChild variant="outline"><Link href="/">{t('error.home')}</Link></Button>
      </div>
      {digest && (
        <p className="font-mono text-xs text-muted-foreground">{t('error.ref', { id: digest })}</p>
      )}
    </main>
  )
}
