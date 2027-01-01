import Link from 'next/link'
import { AppNav } from '@/components/app-nav'
import { Button, GROWS } from '@/components/ui/button'
import { getT } from '@/lib/i18n-server'
import { PlateArt } from '@/components/icons'

// A recipe deleted on another device (or in another room member's session) is
// the common way to land here, so this keeps the nav and offers a way back into
// the library rather than dead-ending on a generic 404.
export default async function RecipeNotFound() {
  const t = await getT()
  return (
    <>
      <AppNav />
      <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
        <PlateArt className="size-16" />
        <h1 className="text-2xl">{t('notFound.recipeTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('notFound.recipeBody')}</p>
        <Button asChild className={GROWS}><Link href="/">{t('notFound.backToLibrary')}</Link></Button>
      </main>
    </>
  )
}
