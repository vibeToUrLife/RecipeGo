import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { RoomRealtime, PlanRealtime } from '@/components/room-realtime'

// --- mocks ---
const refresh = vi.fn(async () => ({}))
vi.mock('@/app/actions', () => ({ refreshPageAction: () => refresh() }))

let channels: string[] = []
let watched: unknown[] = []
let handlers: Array<() => void> = []
let subscribeCb: ((status: string) => void) | undefined
const removeChannel = vi.fn()
const setAuth = vi.fn()
const getSession = vi.fn()

const channel = {
  on(_event: string, config: unknown, cb: () => void) {
    watched.push(config)
    handlers.push(cb)
    return this
  },
  subscribe(cb: (status: string) => void) {
    subscribeCb = cb
    cb('SUBSCRIBED')
    return this
  },
}

vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({
    channel: (name: string) => {
      channels.push(name)
      return channel
    },
    removeChannel,
    auth: { getSession },
    realtime: { setAuth },
  }),
}))

beforeEach(() => {
  channels = []
  watched = []
  handlers = []
  subscribeCb = undefined
  refresh.mockReset()
  refresh.mockResolvedValue({})
  removeChannel.mockClear()
  setAuth.mockClear()
  getSession.mockReset()
  getSession.mockResolvedValue({ data: { session: { access_token: 'tok', user: { id: 'user-1' } } } })
})

describe('RoomRealtime', () => {
  it('sets the realtime auth token and registers change handlers', async () => {
    render(<RoomRealtime roomId="room-1" />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    expect(setAuth).toHaveBeenCalledWith('tok')
  })

  it("listens to every room table, the plan's included, narrowed to this room", async () => {
    render(<RoomRealtime roomId="room-1" />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    expect(channels).toEqual(['room:room-1'])
    const change = (table: string, filter: string) => ({ event: '*', schema: 'public', table, filter })
    expect(watched).toEqual([
      change('recipes', 'room_id=eq.room-1'),
      change('shopping_list_items', 'room_id=eq.room-1'),
      change('meal_plan_entries', 'room_id=eq.room-1'),
      change('room_members', 'room_id=eq.room-1'),
      change('room_invites', 'room_id=eq.room-1'),
      change('rooms', 'id=eq.room-1'),
    ])
  })

  it('debounces a burst of changes into a single refresh', async () => {
    render(<RoomRealtime roomId="room-1" />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))

    vi.useFakeTimers()
    handlers[0]()
    handlers[0]() // second change inside the debounce window
    expect(refresh).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('refreshes once after a reconnect (a later SUBSCRIBED)', async () => {
    render(<RoomRealtime roomId="room-1" />)
    await waitFor(() => expect(subscribeCb).toBeDefined())

    vi.useFakeTimers()
    // first SUBSCRIBED already fired on mount → must NOT refresh
    subscribeCb!('SUBSCRIBED') // simulate reconnect
    vi.advanceTimersByTime(300)
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('removes the channel on unmount', async () => {
    const { unmount } = render(<RoomRealtime roomId="room-1" />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    unmount()
    expect(removeChannel).toHaveBeenCalledWith(channel)
  })
})

describe('PlanRealtime', () => {
  it("listens to the signed-in user's own planned meals", async () => {
    render(<PlanRealtime />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    expect(setAuth).toHaveBeenCalledWith('tok')
    expect(watched).toEqual([
      { event: '*', schema: 'public', table: 'meal_plan_entries', filter: 'user_id=eq.user-1' },
    ])
  })

  it('re-pulls the plan once for a burst of changes, such as a meal ticked as eaten elsewhere', async () => {
    render(<PlanRealtime />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))

    vi.useFakeTimers()
    handlers[0]()
    handlers[0]()
    expect(refresh).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('opens no channel when no one is signed in', async () => {
    getSession.mockResolvedValue({ data: { session: null } })
    render(<PlanRealtime />)
    await waitFor(() => expect(getSession).toHaveBeenCalled())
    await act(async () => {}) // let the subscribe step that follows the session run
    expect(channels).toEqual([])
  })

  it('removes the channel on unmount', async () => {
    const { unmount } = render(<PlanRealtime />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    unmount()
    expect(removeChannel).toHaveBeenCalledWith(channel)
  })
})

describe('coming back to the page', () => {
  let visibility: DocumentVisibilityState = 'visible'
  const setVisibility = (state: DocumentVisibilityState) => {
    visibility = state
    document.dispatchEvent(new Event('visibilitychange'))
  }
  beforeEach(() => {
    visibility = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  })
  // Whatever happened in a test, the next one starts on real timers.
  afterEach(() => vi.useRealTimers())

  it('catches up at once after a while away (the connection may have dropped unnoticed)', async () => {
    render(<RoomRealtime roomId="room-1" />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    vi.useFakeTimers()
    setVisibility('hidden')
    vi.advanceTimersByTime(60_000)
    setVisibility('visible')
    expect(refresh).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('but not after a moment away', async () => {
    render(<PlanRealtime />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    vi.useFakeTimers()
    setVisibility('hidden')
    vi.advanceTimersByTime(2_000)
    setVisibility('visible')
    vi.advanceTimersByTime(1_000)
    expect(refresh).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('catches up on coming back online', async () => {
    render(<PlanRealtime />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    vi.useFakeTimers()
    window.dispatchEvent(new Event('online'))
    vi.advanceTimersByTime(300)
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  // As in a shop: the phone's unlocked, and what it asks for doesn't get through.
  describe('when the signal fails', () => {
    const noSignal = () => new TypeError('Load failed')
    let online = true
    beforeEach(() => {
      online = true
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
    })
    afterEach(() => delete (navigator as unknown as Record<string, unknown>).onLine)

    const unlock = async () => {
      render(<PlanRealtime />)
      await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
      vi.useFakeTimers()
      setVisibility('hidden')
      vi.advanceTimersByTime(60_000)
      setVisibility('visible')
      await vi.advanceTimersByTimeAsync(300)
    }

    it('tries again every ten seconds until the page comes', async () => {
      refresh.mockRejectedValueOnce(noSignal()).mockRejectedValueOnce(noSignal())
      await unlock()
      expect(refresh).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(refresh).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(refresh).toHaveBeenCalledTimes(3)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(refresh).toHaveBeenCalledTimes(3)
    })

    it('waits, without any, until the phone is back online', async () => {
      online = false
      refresh.mockRejectedValueOnce(noSignal())
      await unlock()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(refresh).toHaveBeenCalledTimes(1)
      online = true
      window.dispatchEvent(new Event('online'))
      await vi.advanceTimersByTimeAsync(300)
      expect(refresh).toHaveBeenCalledTimes(2)
    })

    it("doesn't put off a change that comes in meanwhile", async () => {
      let fail = (_: Error) => {}
      refresh.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
      await unlock()
      handlers[0]()
      fail(noSignal())
      await vi.advanceTimersByTimeAsync(300)
      expect(refresh).toHaveBeenCalledTimes(2)
    })

    it("doesn't ask again when the server answered, but not with the page (signed out, say)", async () => {
      refresh.mockRejectedValueOnce(new Error('An unexpected response was received from the server.'))
      await unlock()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(refresh).toHaveBeenCalledTimes(1)
    })

    it('stops once the page is left', async () => {
      refresh.mockRejectedValue(noSignal())
      await unlock()
      cleanup()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(refresh).toHaveBeenCalledTimes(1)
    })
  })

  it('leaves a page with nothing to watch (no one signed in) alone', async () => {
    getSession.mockResolvedValue({ data: { session: null } })
    render(<PlanRealtime />)
    await waitFor(() => expect(getSession).toHaveBeenCalled())
    await act(async () => {})
    vi.useFakeTimers()
    setVisibility('hidden')
    vi.advanceTimersByTime(60_000)
    setVisibility('visible')
    window.dispatchEvent(new Event('online'))
    vi.advanceTimersByTime(1_000)
    expect(refresh).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('stops once the page is left', async () => {
    const { unmount } = render(<RoomRealtime roomId="room-1" />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    unmount()
    vi.useFakeTimers()
    setVisibility('hidden')
    vi.advanceTimersByTime(60_000)
    setVisibility('visible')
    window.dispatchEvent(new Event('online'))
    vi.advanceTimersByTime(1_000)
    expect(refresh).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})
