import { isSignedOut } from '@/lib/signed-out'

// Whether a server action failed for want of an answer: the signal went, or
// something on the way gave up. It may have been done all the same. An error of
// the server's own comes with a digest; it knows what it's saying, and would
// only say it again.
export const noAnswer = (e: unknown): boolean =>
  !isSignedOut(e) && !(typeof e === 'object' && e !== null && 'digest' in e)
