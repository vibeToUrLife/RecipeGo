'use client'
import { refreshPageAction } from '@/app/actions'
import { noAnswer } from '@/lib/no-answer'

const AGAIN_MS = 10_000

let asking = false
let timer: ReturnType<typeof setTimeout> | undefined

// For when what's on the page may be behind: it was kept for offline, or left
// open while the phone had no signal, or a change got no answer (it may have
// been saved all the same, the answer being what was lost). It asks for the page
// that's open as the server has it now, and goes on asking till it comes: after
// a weak signal, the phone never says it's back online.
//
// By itself, not in a transition of the page's: React finishes those together,
// so while its answer is long in coming, it would hold up what's being done.
export function catchUp(): void {
  clearTimeout(timer)
  if (!asking) void ask()
}

async function ask() {
  asking = true
  let done = false
  if (navigator.onLine) {
    try {
      await refreshPageAction()
      done = true
    } catch (e) {
      done = !noAnswer(e)
    }
  }
  asking = false
  if (!done) timer = setTimeout(ask, AGAIN_MS)
}
