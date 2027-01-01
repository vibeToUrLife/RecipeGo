'use client'
import { useEffect, useState } from 'react'
import { refreshPageAction } from '@/app/actions'
import { noAnswer } from '@/lib/no-answer'
import { createClient } from '@/utils/supabase/client'

// Out of touch for at least this long, the page catches up on what it may have
// missed: the phone was locked, or another app was on top (the connection may
// have been dropped meanwhile without anyone noticing yet, which can take the
// best part of a minute to come to light), or it took this long to connect.
const AWAY_MS = 5_000

// What changes between the server reading a page and the page listening isn't
// heard of: one of two people opening the list as the other ticked something saw
// it as it was, till whatever was ticked next. So, as it starts to listen, it asks
// to be told again of anything since the page was read, and a little before: a
// change is stamped with when it began, which may be before the page was read
// while it was done after. (Supabase keeps what it has told for three days.)
const BEFORE_MS = 2_000

// A page the signal failed to bring is asked for again after this long: too
// weak a signal can fail it without the phone ever going offline. A channel the
// server has closed, too.
const RETRY_MS = 10_000

/**
 * Invisible subscriber. While mounted, re-pulls the server-rendered page
 * (debounced) whenever something in the room has changed, so every member sees
 * each other's changes without reloading.
 *
 * The database says so itself, on a channel of the room's own, to its members
 * only; not what has changed, just that something has. Both are in
 * supabase/migrations/20261227150000_tell_open_pages.sql.
 */
export function RoomRealtime({ roomId, renderedAt }: { roomId: string } & Rendered) {
  const [since] = useState(renderedAt)
  useEffect(() => {
    if (!roomId) return
    // As the database writes it: an address may have it in capitals.
    return refreshOnChange(since, () => `room:${roomId.toLowerCase()}`)
  }, [roomId, since])

  return null
}

/**
 * The same for your own plan and shopping list, which only you can see: a meal
 * ticked as eaten on your phone, say, shows on the plan open on your computer,
 * or in another tab, without reloading.
 */
export function OwnRealtime({ renderedAt }: Rendered) {
  const [since] = useState(renderedAt)
  useEffect(() => refreshOnChange(since, (userId) => `plan:${userId}`), [since])

  return null
}

// When the server read the page, by its own clock. Every time the page is brought
// up to date it's a later one, and it's the first that counts.
interface Rendered { renderedAt: number }

// Listens to the channel channelFor names (it's handed the signed-in user's id)
// and re-pulls the page, debounced, on each change since the page was read, and on
// coming back to it after a while away, or back online. Returns the cleanup.
function refreshOnChange(since: number, channelFor: (userId: string) => string): () => void {
  const supabase = createClient()
  const openedAt = Date.now()
  let cancelled = false
  let refreshTimer: ReturnType<typeof setTimeout> | null = null
  let joinTimer: ReturnType<typeof setTimeout> | null = null
  let connectedOnce = false
  let channel: ReturnType<typeof supabase.channel> | null = null

  const scheduleRefresh = (after = 300) => {
    if (refreshTimer) clearTimeout(refreshTimer)
    refreshTimer = setTimeout(refresh, after)
  }
  const refresh = async () => {
    refreshTimer = null
    try {
      await refreshPageAction()
    } catch (e) {
      // The signal failed it, and the phone may never say it's back online; or
      // the server couldn't be reached. An error of its own would only be the
      // same again.
      if (noAnswer(e) && navigator.onLine && !cancelled && !refreshTimer) scheduleRefresh(RETRY_MS)
    }
  }

  let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : null
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt ??= Date.now()
      return
    }
    if (channel && hiddenAt !== null && Date.now() - hiddenAt >= AWAY_MS) scheduleRefresh()
    hiddenAt = null
  }
  const onOnline = () => {
    if (joinTimer) start()
    else if (channel) reconnect()
    if (channel) scheduleRefresh()
  }
  // The library does so by itself, but after a while with no signal only every ten
  // seconds, and nothing's heard of till then.
  const reconnect = async () => {
    if (supabase.realtime.isConnected()) return
    await supabase.realtime.disconnect()
    if (!cancelled) supabase.realtime.connect()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onOnline)

  const join = async () => {
    const { data: { session }, error } = await supabase.auth.getSession()
    if (cancelled) return
    if (error) return joinLater() // it has run out, with no signal to renew it
    if (!session) return // signed out: there's nothing it would be told

    // Who's asking, for the policy on who may listen. The SDK passes on each
    // new token as the old one runs out (supabase-js: _handleTokenChanged), but
    // not the one the page starts with.
    supabase.realtime.setAuth(session.access_token)

    channel = supabase.channel(channelFor(session.user.id), {
      config: { private: true, broadcast: { replay: { since: since - BEFORE_MS, limit: 1 } } },
    })
    channel.on('broadcast', { event: 'changed' }, () => scheduleRefresh())
    channel.subscribe((status) => {
      // The server closes it for good when the token runs out, as it does in a
      // tab left in the background: there the SDK doesn't renew it.
      if (status === 'CLOSED') return joinLater()
      if (status !== 'SUBSCRIBED') return // the SDK keeps trying by itself
      // The first time, the page has only just been drawn, and hears what it missed.
      if (connectedOnce || Date.now() - openedAt >= AWAY_MS) scheduleRefresh()
      connectedOnce = true
    })
  }
  const joinLater = () => {
    if (!cancelled) joinTimer = setTimeout(start, RETRY_MS)
  }
  const start = () => {
    if (joinTimer) clearTimeout(joinTimer)
    joinTimer = null
    join().catch((err) => console.warn('Live updates failed to start', err))
  }
  start()

  return () => {
    cancelled = true
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', onOnline)
    if (refreshTimer) clearTimeout(refreshTimer)
    if (joinTimer) clearTimeout(joinTimer)
    if (channel) supabase.removeChannel(channel)
  }
}
