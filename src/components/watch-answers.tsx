'use client'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { useT } from '@/components/i18n-provider'
import { callOffFor, fetchAhead, fetchPage, isAhead, isPage } from '@/lib/fetched-ahead'
import { page, reloadToRecover, wasCutOff } from '@/lib/recover'
import { loginFor } from '@/lib/return-to'
import { SIGNED_OUT } from '@/lib/signed-out'

// Two answers from the server mean that what this page asks for will fail from
// now on, however often it's tried, and "please try again" is no help:
//
// - A new version of the app has gone out while this one was open. What the old
//   one sends (each server action has an id that's this version's own) isn't
//   known there any more, which Next marks (x-nextjs-action-not-found). The
//   page reloads itself into the new version, over the welcome animation
//   (lib/recover.ts), and the action that was refused is left hanging rather
//   than reporting a failure first. The new page says what became of it: it
//   never ran, though ticks (lib/offline-list.ts) and what's typed in a recipe
//   (lib/recipe/form-values.ts) are kept through it.
// - They've been signed out: elsewhere, or the session ran out. It says so, with
//   the way back in, which leads back to this page.
//
// Everything goes out through fetch, so this watches what comes back there, and
// passes it all through untouched. What Next.js fetches ahead of a tap goes its
// own way, so no tap is left waiting for it (lib/fetched-ahead.ts).
export function WatchAnswers() {
  const t = useT()
  useEffect(() => {
    // Longer than most, as the welcome animation plays over the start of it.
    if (wasCutOff()) toast.info(t('error.updated'), { duration: 10_000 })
  }, [t])
  useEffect(() => {
    const original = window.fetch
    const watched: typeof fetch = async (input, init) => {
      if (isAhead(init)) return fetchAhead(original, input, init)
      const res = await (isPage(init) ? fetchPage(original, input, init) : original(input, init))
      if (res.headers.get('x-nextjs-action-not-found') === '1' && reloadToRecover(true)) {
        return new Promise<Response>(() => {})
      }
      if (res.status === 401 && isOurs(res) && (await res.clone().text()) === SIGNED_OUT) {
        toast.error(t('login.signedOut'), {
          id: SIGNED_OUT, // one of these at a time
          duration: Infinity,
          action: { label: t('login.logIn'), onClick: () => page.open(loginFor(location.pathname + location.search)) },
        })
      }
      return res
    }
    window.fetch = watched
    window.addEventListener('click', callOffFor, true)
    return () => {
      window.removeEventListener('click', callOffFor, true)
      if (window.fetch === watched) window.fetch = original
    }
  }, [t])
  return null
}

// Supabase, which the browser talks to for photos, answers 401 for its own reasons.
const isOurs = (res: Response) => !res.url || new URL(res.url).origin === location.origin
