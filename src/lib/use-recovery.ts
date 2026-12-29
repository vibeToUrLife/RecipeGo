import { useEffect, useState, useSyncExternalStore } from 'react'
import { canReloadToRecover, reloadToRecover } from '@/lib/recover'

const never = () => () => {}
const WAIT_MS = 30_000

// For a page that failed: reloads it, if it may (lib/recover.ts), and says
// whether that's still on its way. Not for ever: a phone may call a reload off,
// and then there'd be nothing on the screen to press.
export function useRecovery(error: unknown): boolean {
  const reloading = useSyncExternalStore(never, canReloadToRecover, () => true)
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    console.error(error)
    if (!reloading) return
    reloadToRecover()
    const timer = setTimeout(() => setWaited(true), WAIT_MS)
    return () => clearTimeout(timer)
  }, [error, reloading])
  return reloading && !waited
}
