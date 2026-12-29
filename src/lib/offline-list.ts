'use client'
import { useSyncExternalStore } from 'react'

// The shopping list's side of working with no signal (the rest is public/sw.js).

// Whether the phone has a connection. Assumed so on the server and for the
// hydration render, so the two render alike.
export function useOnline(): boolean {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener('online', changed)
      window.addEventListener('offline', changed)
      return () => {
        window.removeEventListener('online', changed)
        window.removeEventListener('offline', changed)
      }
    },
    () => navigator.onLine,
    () => true,
  )
}

// Ticks made with no signal, by item id, kept on this phone until they're sent.
// Each is cleared once it's been sent, so one that fails waits for the next try.
// They're kept for each account (its user id) apart: sent as someone else, who
// may not see the item, a tick would be lost.
const KEY = 'recipego:unsent-ticks'
const keyOf = (who: string | undefined) => (who ? `${KEY}:${who}` : KEY)
export type Ticks = Record<string, boolean>

// And those the server has, with when, by its clock. The copy of the list kept
// for offline may be from before them: it's only fetched afresh once the list
// has settled, if there's still a signal by then.
const SENT_KEY = 'recipego:sent-ticks'
const sentKeyOf = (who: string | undefined) => (who ? `${SENT_KEY}:${who}` : SENT_KEY)
export type SentTicks = Record<string, { checked: boolean; at: number }>
// Any copy is newer than that, or of no use to anyone shopping today.
const SENT_FOR_MS = 86_400_000

const NONE = {}
const kept = new Map<string, Ticks | SentTicks>()
const listeners = new Set<() => void>()

function read(key: string): object {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

function save(key: string, ticks: Ticks | SentTicks) {
  kept.set(key, ticks)
  try {
    if (Object.keys(ticks).length) localStorage.setItem(key, JSON.stringify(ticks))
    else localStorage.removeItem(key)
  } catch {
    // Storage blocked: the ticks last as long as the page does.
  }
}

function change(key: string, ticks: Ticks | SentTicks) {
  save(key, ticks)
  listeners.forEach((l) => l())
}

export function unsentTicks(who: string | undefined): Ticks {
  const key = keyOf(who)
  if (!kept.has(key)) {
    // Those of no account in particular are from before each had its own, or
    // from when there was no telling whose they were.
    const anyones = who ? read(KEY) : NONE
    save(key, { ...anyones, ...read(key) })
    if (Object.keys(anyones).length) save(KEY, NONE)
  }
  return kept.get(key) as Ticks
}

export function sentTicks(who: string | undefined): SentTicks {
  const key = sentKeyOf(who)
  if (!kept.has(key)) kept.set(key, read(key) as SentTicks)
  return kept.get(key) as SentTicks
}

export function rememberTick(who: string | undefined, id: string, checked: boolean) {
  change(keyOf(who), { ...unsentTicks(who), [id]: checked })
}

export function forgetTick(who: string | undefined, id: string) {
  if (!(id in unsentTicks(who))) return
  const { [id]: _sent, ...rest } = unsentTicks(who)
  change(keyOf(who), rest)
}

function noteSent(who: string | undefined, id: string, checked: boolean, at: number) {
  const lately = Object.entries(sentTicks(who)).filter(([, tick]) => tick.at > at - SENT_FOR_MS)
  change(sentKeyOf(who), { ...Object.fromEntries(lately), [id]: { checked, at } })
}

// Another tab of the app keeping or sending ticks counts here too.
function fromOtherTab(e: StorageEvent) {
  if (e.key !== null && !e.key.startsWith(KEY) && !e.key.startsWith(SENT_KEY)) return
  kept.clear()
  listeners.forEach((l) => l())
}

function subscribe(changed: () => void) {
  if (!listeners.size) window.addEventListener('storage', fromOtherTab)
  listeners.add(changed)
  return () => {
    listeners.delete(changed)
    if (!listeners.size) window.removeEventListener('storage', fromOtherTab)
  }
}

export function useUnsentTicks(who: string | undefined): Ticks {
  return useSyncExternalStore(subscribe, () => unsentTicks(who), () => NONE)
}

export function useSentTicks(who: string | undefined): SentTicks {
  return useSyncExternalStore(subscribe, () => sentTicks(who), () => NONE)
}

// Sends a tick. The server says when it had it (`at`), or what was wrong with
// it: the item's gone, say.
type Sent = { error?: string; at?: number }
type Send = (id: string, checked: boolean) => Promise<Sent>

// Ticks on their way there. They go one after another (Next.js runs a page's
// server actions in turn), so on a weak signal a few made in a hurry are still
// waiting for each other when the app is closed, which was the end of them.
const underWay = new Map<string, { who: string | undefined; checked: boolean }>()

// The page is being left, if only for another app: a phone may well not come
// back to it. They're kept like those made with no signal, till they've arrived.
function keepUnderWay(e: Event) {
  if (e.type === 'visibilitychange' && document.visibilityState !== 'hidden') return
  for (const [id, { who, checked }] of underWay) rememberTick(who, id, checked)
}

// Sends a tick straight away, or keeps it if there's no signal to. Null for one
// that's been kept.
export async function sendTick(who: string | undefined, id: string, checked: boolean, send: Send): Promise<Sent | null> {
  // One of the same item from before is out of date now, kept or on its way.
  if (!navigator.onLine || id in unsentTicks(who)) rememberTick(who, id, checked)
  if (!navigator.onLine) {
    underWay.delete(id)
    return null
  }

  const tick = { who, checked }
  if (!underWay.size) {
    document.addEventListener('visibilitychange', keepUnderWay)
    window.addEventListener('pagehide', keepUnderWay)
  }
  underWay.set(id, tick)
  const answer = await send(id, checked).catch(() => null) // no signal after all
  if (underWay.get(id) === tick) {
    underWay.delete(id)
    if (answer) forgetTick(who, id)
    else rememberTick(who, id, checked)
  } // else it's been ticked again since, and that's for then
  if (!underWay.size) {
    document.removeEventListener('visibilitychange', keepUnderWay)
    window.removeEventListener('pagehide', keepUnderWay)
  }
  if (answer?.at) noteSent(who, id, checked, answer.at)
  return answer
}

// Sends the kept ticks one at a time, each forgotten once it's gone (or sent
// again if it was changed meanwhile). Stops at the first that fails: with no
// signal, the rest would too. A call while a send is under way joins it.
let sending: Promise<void> | null = null

export function sendUnsentTicks(who: string | undefined, send: Send): Promise<void> {
  sending ??= sendEach(who, send).finally(() => {
    sending = null
  })
  return sending
}

async function sendEach(who: string | undefined, send: Send) {
  try {
    for (let id = Object.keys(unsentTicks(who))[0]; id !== undefined; id = Object.keys(unsentTicks(who))[0]) {
      const checked = unsentTicks(who)[id]
      const { at } = await send(id, checked)
      if (unsentTicks(who)[id] === checked) forgetTick(who, id)
      if (at) noteSent(who, id, checked, at)
    }
  } catch {
    // Kept for the next try.
  }
}

// Asks the service worker to keep a fresh copy of this list for offline. It
// may still be starting up on the first visit, so this waits for it.
export function keepForOffline(path: string) {
  navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage({ type: 'keep', path })).catch(() => {})
}

// The rooms they're in now: the lists kept of any other, left or deleted since,
// go. Only for a page that always comes from the server, as a kept one would
// tell of the rooms there were when it was kept.
export function keepOnlyRooms(ids: string[]) {
  navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage({ type: 'rooms', ids })).catch(() => {})
}

// No one's signed in, so the lists kept on this phone go. (Kept ticks stay:
// they're just item ids, sent once the one who made them is back.)
export function forgetOfflineLists() {
  navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage({ type: 'forget' })).catch(() => {})
}
