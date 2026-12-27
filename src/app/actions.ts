'use server'
import { refresh } from 'next/cache'
import type { Answer } from '@/lib/attempt'

// Changes nothing: its answer brings the page that's open as the server has it
// now. That's for a page bringing itself up to date. A router refresh does so
// too, but when the signal fails it loads the whole page anew, and the page is
// lost to the offline one; this just fails, and the page stays as it was.
export async function refreshPageAction(): Promise<Answer> {
  refresh()
  return {}
}
