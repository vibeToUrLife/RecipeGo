// Next.js fetches ahead what the links on show lead to, and once more, if that
// is out of date, as one is touched. A tap on a link while that's under way
// waits for it, rather than ask again. When it then fails, the page that opens
// is blank, and stays so; when it neither comes nor fails, as on a weak signal,
// none opens at all. So a tap first calls off what's under way for the place it
// leads to, and Next.js asks for all of the page itself, and sees to it when
// that fails.
//
// Not what a page already on its way is waiting for, though: called off by a
// second tap, that left it blank in the same way. So whatever was under way as
// Next.js asked for a page, or had its answer to put together, is left alone.
const LATE_MS = 10_000

type Ahead = { place: string; callOff: () => void }
const underWay = new Set<Ahead>()

// The page last asked for, from its answer until it's on the screen.
let asked = 0
let opening: { url: URL; at: number } | null = null

const headerOf = (init: RequestInit | undefined, name: string) => new Headers(init?.headers).get(name)
export const urlOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input), location.href)

// Pages share what's fetched ahead with those next to them: the rooms' pages
// what's around them all, say.
const placeOf = (url: URL) => url.pathname.split('/')[1]

type Address = { pathname: string; search: string }
const wordsOf = ({ search }: Address) => {
  const words = new URLSearchParams(search)
  words.delete('_rsc') // Next.js's own
  return words.toString()
}
export const sameAddress = (a: Address, b: Address) => a.pathname === b.pathname && wordsOf(a) === wordsOf(b)

function isOpening(place: string): boolean {
  if (!opening) return false
  const { url, at } = opening
  // It's on the screen once its address is.
  if (sameAddress(url, location) || performance.now() - at >= LATE_MS) opening = null
  return opening !== null && placeOf(url) === place
}

function leaveAlone(place: string) {
  for (const ahead of underWay) if (ahead.place === place) underWay.delete(ahead)
}

// (What a link with `prefetch` set has fetched looks like a page. None has it.)
export const isAhead = (init?: RequestInit) => headerOf(init, 'next-router-prefetch') !== null
export const isPage = (init?: RequestInit) => headerOf(init, 'rsc') !== null && !isAhead(init)

export function fetchAhead(fetchIt: typeof fetch, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const stop = new AbortController()
  return new Promise((resolve, reject) => {
    const callOff = () => {
      reject(new DOMException('Called off', 'AbortError'))
      stop.abort()
    }
    const ahead = { place: placeOf(urlOf(input)), callOff }
    // How a page is put together is asked for first, and no tap waits for that.
    if (headerOf(init, 'next-router-segment-prefetch') !== '/_tree' && !isOpening(ahead.place)) underWay.add(ahead)
    // One this late is no help any more, and keeps others waiting for their turn.
    const timer = setTimeout(callOff, LATE_MS)
    const whole = async () => {
      const response = await fetchIt(input, { ...init, signal: stop.signal })
      await response.clone().arrayBuffer()
      return response
    }
    whole().then(resolve, reject).finally(() => {
      clearTimeout(timer)
      underWay.delete(ahead)
    })
  })
}

// For a page Next.js asks for itself, for a tap or to bring the one on show up
// to date.
export async function fetchPage(fetchIt: typeof fetch, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const mine = ++asked
  opening = null
  leaveAlone(placeOf(urlOf(input)))
  const response = await fetchIt(input, init)
  if (mine !== asked) return response // they've gone on to another by now
  const url = urlOf(response.url || input) // it may have been sent on elsewhere
  opening = { url, at: performance.now() }
  if (isOpening(placeOf(url))) leaveAlone(placeOf(url))
  return response
}

// Called before Next.js hears of the tap, which it only does once it has heard
// of what was called off (not so when a script presses the link: then it all
// happens in one go, and what's under way had better be left alone).
export function callOffFor({ target, isTrusted }: Pick<Event, 'target' | 'isTrusted'>) {
  const link = isTrusted && target instanceof Element && target.closest<HTMLAnchorElement>('a[href]')
  if (!link) return
  const place = placeOf(new URL(link.href))
  for (const ahead of underWay) if (ahead.place === place) ahead.callOff()
}
