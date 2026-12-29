import { useCallback, useEffect, useRef, useTransition } from 'react'
import { LEAVING } from '@/lib/leaving'

// useTransition for what waits for the server: whether it's still waiting, and
// what starts it.
//
// Until such a thing is done, React holds back all else that comes in as a
// transition, and that's another page too: on a weak signal, a tick on the list
// and then "Plan" stayed on the list for as long as the tick took. So for React
// it's done as soon as they're on their way elsewhere. It goes on all the same,
// and says what came of it there.
//
// What's started is told whether they're still where they were, for once the
// answer is there: a pop-up closed since may be open again, for something else,
// and nobody is to be taken off to a page they've since passed over for another.
export function useRequest(): [pending: boolean, start: (run: (stillHere: () => boolean) => Promise<void>) => void] {
  const [pending, start] = useTransition()
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => { here.current = false }
  }, [])
  return [pending, useCallback((run) => start(() => new Promise<void>((done, failed) => {
    let left = false
    const leave = () => {
      left = true
      done()
    }
    window.addEventListener(LEAVING, leave)
    void run(() => here.current && !left).then(done, failed).finally(() => window.removeEventListener(LEAVING, leave))
  })), [])]
}
