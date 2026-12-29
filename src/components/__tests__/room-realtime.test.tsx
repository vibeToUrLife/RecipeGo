import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { RoomRealtime, OwnRealtime } from '@/components/room-realtime'

// --- mocks ---
const refresh = vi.fn(async () => ({}))
vi.mock('@/app/actions', () => ({ refreshPageAction: () => refresh() }))

let channels: unknown[][] = []
let watched: unknown[] = []
let handlers: Array<() => void> = []
let subscribeCb: ((status: string) => void) | undefined
const removeChannel = vi.fn()
const setAuth = vi.fn()
const getSession = vi.fn()

const channel = {
  on(type: string, filter: unknown, cb: () => void) {
    watched.push([type, filter])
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
    channel: (...asked: unknown[]) => {
      channels.push(asked)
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

  // Private: Realtime asks the database whether they may listen.
  it("listens to the room's own channel, as the database names it, for word of a change", async () => {
    render(<RoomRealtime roomId="AB12-cd" />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    expect(channels).toEqual([['room:ab12-cd', { config: { private: true } }]])
    expect(watched).toEqual([['broadcast', { event: 'changed' }]])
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

describe('a connection that comes late, or ends', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)))

  it('catches up when it took a while to connect the first time', async () => {
    let answer = (_: unknown) => {}
    getSession.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    render(<RoomRealtime roomId="room-1" />)
    await vi.advanceTimersByTimeAsync(6_000)
    answer({ data: { session: { access_token: 'tok', user: { id: 'user-1' } } } })
    await vi.advanceTimersByTimeAsync(300)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  // The token ran out in a tab left in the background, where nothing renews it.
  it('connects again, as whoever is signed in by then, when the server closes it', async () => {
    render(<OwnRealtime />)
    await settle()
    getSession.mockResolvedValue({ data: { session: { access_token: 'newer', user: { id: 'user-1' } } } })
    subscribeCb!('CLOSED')
    await vi.advanceTimersByTimeAsync(9_000)
    expect(channels).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(channels).toHaveLength(2)
    expect(setAuth).toHaveBeenLastCalledWith('newer')
    await vi.advanceTimersByTimeAsync(300)
    expect(refresh).toHaveBeenCalledTimes(1) // what it missed meanwhile
  })

  it('keeps trying while there’s no signal to renew the token with', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: new Error('Failed to fetch') })
    render(<OwnRealtime />)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(channels).toEqual([])
    getSession.mockResolvedValue({ data: { session: { access_token: 'tok', user: { id: 'user-1' } } }, error: null })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(channels).toHaveLength(1)
  })

  it('stops once the page is left', async () => {
    const { unmount } = render(<OwnRealtime />)
    await settle()
    subscribeCb!('CLOSED')
    unmount()
    subscribeCb!('CLOSED') // as the library says when a page closes its own
    await vi.advanceTimersByTimeAsync(60_000)
    expect(channels).toHaveLength(1)
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('nobody signed in', () => {
  it('isn’t asked about again and again', async () => {
    vi.useFakeTimers()
    getSession.mockResolvedValue({ data: { session: null } })
    render(<OwnRealtime />)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(channels).toEqual([])
    vi.useRealTimers()
  })
})

describe('OwnRealtime', () => {
  it("listens to the signed-in user's own planned meals", async () => {
    render(<OwnRealtime />)
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0))
    expect(setAuth).toHaveBeenCalledWith('tok')
    expect(channels).toEqual([['plan:user-1', { config: { private: true } }]])
    expect(watched).toEqual([['broadcast', { event: 'changed' }]])
  })

  it('re-pulls the plan once for a burst of changes, such as a meal ticked as eaten elsewhere', async () => {
    render(<OwnRealtime />)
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
    render(<OwnRealtime />)
    await waitFor(() => expect(getSession).toHaveBeenCalled())
    await act(async () => {}) // let the subscribe step that follows the session run
    expect(channels).toEqual([])
  })

  it('removes the channel on unmount', async () => {
    const { unmount } = render(<OwnRealtime />)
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
    render(<OwnRealtime />)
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
    render(<OwnRealtime />)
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
      render(<OwnRealtime />)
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

    // A 502, 503 or 504: something on the way gave up.
    it('tries again when the server couldn’t be reached', async () => {
      refresh.mockRejectedValueOnce(new Error('An unexpected response was received from the server.'))
      await unlock()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(refresh).toHaveBeenCalledTimes(2)
    })

    it.each([
      ['signed out', new Error('signed-out')],
      ['an error of its own', Object.assign(new Error('An error occurred in the Server Components render.'), { digest: '123' })],
    ])("doesn't ask again when the server answered, but not with the page: %s", async (_what, error) => {
      refresh.mockRejectedValueOnce(error)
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
    render(<OwnRealtime />)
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
