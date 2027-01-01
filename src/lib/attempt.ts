'use client'
import { unstable_rethrow } from 'next/navigation'
import { toast } from 'sonner'
import { catchUp } from '@/lib/catch-up'
import { noAnswer } from '@/lib/no-answer'
import { isSignedOut } from '@/lib/signed-out'

// What a server action answers. An error is for the person to read as it is, in
// their language; anything unexpected is thrown instead, which puts the cause
// in the server's log.
export type Answer<T = object> = Partial<T> & { error?: string }

// Runs a server action, and says what went wrong if it didn't work out: in the
// action's own words, or `failed` when it threw, or gave no answer at all (no
// signal, say). Left to itself, that would put the error page in place of the
// page. Null when it didn't work out: with no answer, it may have been saved all
// the same, so the page catches up as soon as it can. `unsure` is said instead
// when that's so, for what would be there twice if it's tried again.
export async function attempt<T extends { error?: string }>(run: () => Promise<T>, failed: string, unsure = failed): Promise<T | null> {
  const sent = navigator.onLine
  try {
    const answer = await run()
    if (!answer.error) return answer
    toast.error(answer.error)
  } catch (e) {
    unstable_rethrow(e) // on its way to another page
    // Signed out meanwhile is said for the page as a whole (components/watch-answers.tsx).
    const lost = noAnswer(e)
    if (!isSignedOut(e)) toast.error(sent && lost ? unsure : failed)
    if (lost) catchUp()
  }
  return null
}
