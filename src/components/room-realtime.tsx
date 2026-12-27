'use client'
import { useEffect } from 'react'
import { refreshPageAction } from '@/app/actions'
import { createClient } from '@/utils/supabase/client'

// Room-scoped tables that carry a room_id column.
const ROOM_ID_TABLES = [
  'recipes',
  'shopping_list_items',
  'meal_plan_entries',
  'room_members',
  'room_invites',
] as const

// One table to listen to, narrowed by a postgres_changes filter.
type Watch = { table: string; filter: string }

// Back after at least this long away (the phone locked, or another app on
// top), the page catches up at once: the connection may have been dropped
// meanwhile without anyone noticing yet, which can take the best part of a
// minute to come to light, and the changes made in between were missed.
const AWAY_MS = 5_000

// A page the signal failed to bring is asked for again after this long: too
// weak a signal can fail it without the phone ever going offline.
const RETRY_MS = 10_000

/**
 * Invisible subscriber. While mounted, listens for Postgres changes to the
 * current room's tables and re-pulls the server-rendered page (debounced) so
 * every member sees each other's changes without reloading. RLS on the tables
 * scopes events to room members, so no manual authorization is needed here.
 */
export function RoomRealtime({ roomId }: { roomId: string }) {
  useEffect(() => {
    if (!roomId) return
    return refreshOnChange(`room:${roomId}`, () => [
      ...ROOM_ID_TABLES.map((table) => ({ table, filter: `room_id=eq.${roomId}` })),
      // The room row itself (rename / delete) is keyed by id, not room_id.
      { table: 'rooms', filter: `id=eq.${roomId}` },
    ])
  }, [roomId])

  return null
}

/**
 * The same for your own plan, which only you can see: a meal ticked as eaten
 * (or added, moved or changed) on your phone shows on the plan open on your
 * computer, or in another tab, without reloading.
 */
export function PlanRealtime() {
  useEffect(
    () =>
      // Your own meals have no room_id to filter on, so match on whose they
      // are. That takes in the meals you put on a room's plan too; a change to
      // one of those re-pulls this page for nothing, which does no harm.
      refreshOnChange('plan', (userId) => [{ table: 'meal_plan_entries', filter: `user_id=eq.${userId}` }]),
    [],
  )

  return null
}

// Opens one channel listening for the changes watchesFor names (it's handed the
// signed-in user's id) and re-pulls the page, debounced, on each, and on coming
// back to the page after a while away, or back online. Returns the cleanup.
function refreshOnChange(name: string, watchesFor: (userId: string) => Watch[]): () => void {
  const supabase = createClient()
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let connectedOnce = false
  let channel: ReturnType<typeof supabase.channel> | null = null

  const scheduleRefresh = (after = 300) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(refresh, after)
  }
  const refresh = async () => {
    timer = null
    try {
      await refreshPageAction()
    } catch (e) {
      // The signal failed it (a TypeError, from fetch), and the phone may never
      // say it's back online. Any other failure is an answer from the server,
      // which would only be the same again.
      if (e instanceof TypeError && navigator.onLine && !cancelled && !timer) scheduleRefresh(RETRY_MS)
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
    if (channel) scheduleRefresh()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onOnline)

  const start = async () => {
    // Realtime must carry the user's JWT so RLS-filtered postgres_changes are
    // delivered to this member. The ssr client hydrates the session async, so we
    // set the token explicitly here to cover the *initial* subscribe.
    //
    // Ongoing refreshes are handled by the SDK — no staleness on token expiry:
    // @supabase/supabase-js 2.108.2 wires auth.onAuthStateChange ->
    // _handleTokenChanged -> realtime.setAuth(newToken) on TOKEN_REFRESHED /
    // SIGNED_IN (SupabaseClient._listenForAuthEvents), which is active because
    // @supabase/ssr's createBrowserClient uses the default auth (no custom
    // accessToken fn). So when the ~1h access token rotates on a long-lived tab,
    // the realtime socket is re-authed automatically; we don't re-setAuth here.
    const { data: { session } } = await supabase.auth.getSession()
    if (cancelled || !session) return // signed out: there's nothing it would be told
    supabase.realtime.setAuth(session.access_token)

    const watches = watchesFor(session.user.id)
    channel = supabase.channel(name)
    for (const { table, filter } of watches) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter },
        () => scheduleRefresh(),
      )
    }

    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return
      if (connectedOnce) scheduleRefresh() // reconnect → catch up on missed changes
      else connectedOnce = true // first connect: SSR data is already fresh
    })
  }

  start().catch((err) => console.warn(`Realtime setup failed (${name})`, err))

  return () => {
    cancelled = true
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', onOnline)
    if (timer) clearTimeout(timer)
    if (channel) supabase.removeChannel(channel)
  }
}
