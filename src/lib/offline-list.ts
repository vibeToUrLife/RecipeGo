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
const NONE: Ticks = {}
const kept = new Map<string, Ticks>()
const listeners = new Set<() => void>()

function read(key: string): Ticks {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Ticks
  } catch {
    return {}
  }
}

function save(key: string, ticks: Ticks) {
  kept.set(key, ticks)
  try {
    if (Object.keys(ticks).length) localStorage.setItem(key, JSON.stringify(ticks))
    else localStorage.removeItem(key)
  } catch {
    // Storage blocked: the ticks last as long as the page does.
  }
}

function change(who: string | undefined, ticks: Ticks) {
  save(keyOf(who), ticks)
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
  return kept.get(key)!
}

export function rememberTick(who: string | undefined, id: string, checked: boolean) {
  change(who, { ...unsentTicks(who), [id]: checked })
}

export function forgetTick(who: string | undefined, id: string) {
  if (!(id in unsentTicks(who))) return
  const { [id]: _sent, ...rest } = unsentTicks(who)
  change(who, rest)
}

// Another tab of the app keeping or sending ticks counts here too.
function fromOtherTab(e: StorageEvent) {
  if (e.key !== null && !e.key.startsWith(KEY)) return
  kept.clear()
  listeners.forEach((l) => l())
}

export function useUnsentTicks(who: string | undefined): Ticks {
  return useSyncExternalStore(
    (changed) => {
      if (!listeners.size) window.addEventListener('storage', fromOtherTab)
      listeners.add(changed)
      return () => {
        listeners.delete(changed)
        if (!listeners.size) window.removeEventListener('storage', fromOtherTab)
      }
    },
    () => unsentTicks(who),
    () => NONE,
  )
}

// Sends the kept ticks one at a time, each forgotten once it's gone (or sent
// again if it was changed meanwhile). Stops at the first that fails: with no
// signal, the rest would too. A call while a send is under way joins it.
type Send = (id: string, checked: boolean) => Promise<unknown>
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
      await send(id, checked)
      if (unsentTicks(who)[id] === checked) forgetTick(who, id)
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
