import { sameAddress } from '@/lib/fetched-ahead'
import { page } from '@/lib/recover'

// Next.js asks for what's on a page and puts it on the screen itself. What it
// doesn't get (the signal went, say), it has the browser load as a whole page
// instead, and on a weak signal that went wrong:
//
// - It does so wherever they are by then: "Plan" tapped, and then the shopping
//   list, opened the list, and a few seconds later the plan after all.
// - A page they go to while the browser is loading that one opens, and then
//   gives way to it just the same.
// - After a change that was being saved as they left, it brings the page they
//   went to up to date. When that failed, what they were looking at gave way to
//   "no signal". And until it came, no other page opened, whatever they tapped:
//   it brings what's around every page as well, and the next one waits for that.
//
// So Next.js hears of a failure only from a page they're waiting for. One
// they've left is let go of. One that's on the screen stays there, and is asked
// for again from time to time. Should the page they went to still not be all
// there once its own part is, what it lacks was to come with something that
// never did, or is long in coming, and it's loaded whole. So is wherever they go
// while the browser is loading a page already.
const SOON_MS = 1000, LATE_MS = 4000
const PAUSE_MS = 2000, LONGEST_PAUSE_MS = 30_000

// How many times they've set out for another page, and the last time: where to,
// and the page that was on the screen.
let trips = 0
let going: { to: URL; from: URL } | null = null

// The page on the screen (components/watch-answers.tsx).
let shown: URL | null = null

// Whether that page itself is still to be asked for. It's the first thing asked
// for on a trip; what comes after that only brings it up to date.
let first = false

// What's been asked for and isn't here, or never will be, each by the trip it
// was for.
const missing = new Set<{ trip: number }>()

// Those that failed and wait to be asked for again, each by what sets it off.
const waiting = new Set<() => void>()

// What the browser is loading whole, and whether it goes into the history as a
// page of its own. That can't be stopped, other than by loading another.
let whole: { to: URL; added: boolean } | null = null

const isContent = ({ ok, body, headers }: Response) =>
  ok && body !== null && (headers.get('content-type') ?? '').startsWith('text/x-component')

// Whether the page they're on, or went to last, is on the screen, all of it.
const isThere = () =>
  !document.querySelector('[data-loading-page]')
  && (!going || !sameAddress(shown ?? going.from, going.from) || sameAddress(going.to, going.from))

function loadWhole(to: URL) {
  const there = sameAddress(to, location)
  // It's on its way already. Once Next.js has put its address into the history,
  // though, it isn't to go in twice.
  if (whole && sameAddress(whole.to, to) && !(there && whole.added)) return
  whole = { to, added: !there }
  if (there) page.reload()
  else page.open(to.href)
}

// late: what's on its way for this page still isn't waited for any longer.
function look(late = false) {
  if (!going || isThere()) return
  const trip = trips, left = [...missing]
  if (left.length && (late || left.every((one) => one.trip !== trip))) loadWhole(going.to)
}

function lookIn(ms: number) {
  const trip = trips
  setTimeout(() => { if (trip === trips) look(ms === LATE_MS) }, ms)
}

// They've set out for another page: said before Next.js asks for it.
export function setOut(address: string) {
  const to = new URL(address, location.href)
  trips++
  going = { to, from: shown ?? to }
  first = true
  if (whole) return loadWhole(to)
  for (const askAgain of waiting) askAgain()
  waiting.clear()
  lookIn(SOON_MS)
}

// The page at this address is on the screen now.
export function isShown(address: string) {
  shown = new URL(address, location.href)
  if (whole) loadWhole(whole.to)
}

// The browser had kept this page as it was when they left it, and shows it again
// for Back. Left for a whole one, it's told of no answers any more.
export function cameBack() {
  if (whole) page.reload()
}

// What Next.js asks for with `ask`, for the page at `address`.
export async function askForPage(ask: () => Promise<Response>, address: URL): Promise<Response> {
  const mine = { trip: trips }, itself = first
  first = false
  missing.add(mine)
  for (let pause = PAUSE_MS; ; pause = Math.min(2 * pause, LONGEST_PAUSE_MS)) {
    let answer: Response | null = null, error: unknown
    try {
      answer = await ask()
    } catch (e) {
      error = e
    }
    // The whole page is to be the next they see.
    if (whole) return never()
    if (answer && isContent(answer)) {
      void answer.clone().arrayBuffer().catch(() => {}).then(() => {
        missing.delete(mine)
        lookIn(SOON_MS)
        // Asked to bring the page up to date before it was even on the screen,
        // Next.js may not put it there until that has come too.
        if (itself) lookIn(LATE_MS)
      })
      return answer
    }
    if (mine.trip !== trips) {
      look()
      return never()
    }
    // While the page itself may be on its way yet, it does without what only
    // brings it up to date. (Anything else than no answer, or one of a server in
    // trouble, is meant: the recipe has been deleted, say.)
    const lost = !isThere() && (itself || pause > PAUSE_MS)
    if (lost || (answer && answer.status < 500)) {
      whole = { to: address, added: false }
      if (answer) return answer
      throw error
    }
    await new Promise<void>((askAgain) => {
      waiting.add(askAgain)
      setTimeout(askAgain, pause)
    })
  }
}

const never = () => new Promise<Response>(() => {})
