'use client'
import { useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'

// On to another page, from one that turns out to have nothing to show or ask.
// That's what redirect() is for, but where a page has a loading screen, there's
// nothing at all on the screen from then until the next page is there: in dark
// mode, the app goes black for a moment. This has something to look at meanwhile.
export function GoOn({ to, children }: { to: string; children: ReactNode }) {
  const router = useRouter()
  useEffect(() => { router.replace(to) }, [router, to])
  return children
}
