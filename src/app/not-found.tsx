import Link from 'next/link'
import { Button, GROWS } from '@/components/ui/button'
import { getT } from '@/lib/i18n-server'
import { PlateArt } from '@/components/icons'

export default async function NotFound() {
  const t = await getT()
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <PlateArt className="size-16" />
      <h1 className="text-2xl">{t('notFound.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('notFound.body')}</p>
      <Button asChild className={GROWS}><Link href="/">{t('error.home')}</Link></Button>
    </main>
  )
}
