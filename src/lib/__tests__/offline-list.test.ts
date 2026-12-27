import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  forgetOfflineLists,
  forgetTick,
  keepForOffline,
  keepOnlyRooms,
  rememberTick,
  sendUnsentTicks,
  unsentTicks,
  useOnline,
  useUnsentTicks,
} from '@/lib/offline-list'

const KEY = 'recipego:unsent-ticks'
const ALEX = 'alex', BO = 'bo'

beforeEach(() => {
  for (const who of [ALEX, BO, undefined]) for (const id of Object.keys(unsentTicks(who))) forgetTick(who, id)
})

describe('ticks kept on the phone', () => {
  it('are saved in local storage until they are sent', () => {
    rememberTick(ALEX, 'a', true)
    rememberTick(ALEX, 'b', false)
    expect(JSON.parse(localStorage.getItem(`${KEY}:alex`)!)).toEqual({ a: true, b: false })

    forgetTick(ALEX, 'a')
    expect(JSON.parse(localStorage.getItem(`${KEY}:alex`)!)).toEqual({ b: false })
    forgetTick(ALEX, 'b')
    expect(localStorage.getItem(`${KEY}:alex`)).toBeNull()
  })

  it('keep only the latest tick of an item', () => {
    rememberTick(ALEX, 'a', true)
    rememberTick(ALEX, 'a', false)
    expect(unsentTicks(ALEX)).toEqual({ a: false })
  })

  it('are each account’s own', async () => {
    rememberTick(ALEX, 'a', true)
    rememberTick(BO, 'b', true)
    const send = vi.fn().mockResolvedValue(undefined)
    await sendUnsentTicks(BO, send)

    expect(send.mock.calls).toEqual([['b', true]])
    expect(unsentTicks(ALEX)).toEqual({ a: true })
  })

  // As they were before, and still are when there's no telling who it is.
  it('go to the next account seen here when they were no one’s', () => {
    rememberTick(undefined, 'a', true)
    rememberTick(undefined, 'b', true)
    localStorage.setItem(`${KEY}:cy`, JSON.stringify({ b: false, c: true }))

    expect(unsentTicks('cy')).toEqual({ a: true, b: false, c: true }) // what they did themselves counts
    expect(JSON.parse(localStorage.getItem(`${KEY}:cy`)!)).toEqual({ a: true, b: false, c: true })
    expect(unsentTicks(undefined)).toEqual({})
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('are picked up from another tab of the app', () => {
    const { result } = renderHook(() => useUnsentTicks(ALEX))
    expect(result.current).toEqual({})

    localStorage.setItem(`${KEY}:alex`, JSON.stringify({ a: true }))
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: `${KEY}:alex` })) })
    expect(result.current).toEqual({ a: true })
  })
})

describe('sendUnsentTicks', () => {
  it('sends each tick in turn and forgets it once it has gone', async () => {
    rememberTick(ALEX, 'a', true)
    rememberTick(ALEX, 'b', false)
    const send = vi.fn().mockResolvedValue(undefined)

    await sendUnsentTicks(ALEX, send)

    expect(send.mock.calls).toEqual([['a', true], ['b', false]])
    expect(unsentTicks(ALEX)).toEqual({})
  })

  it('stops at the first that fails and keeps the rest for the next try', async () => {
    rememberTick(ALEX, 'a', true)
    rememberTick(ALEX, 'b', true)
    const send = vi.fn().mockRejectedValue(new TypeError('Load failed'))

    await sendUnsentTicks(ALEX, send)

    expect(send).toHaveBeenCalledTimes(1)
    expect(unsentTicks(ALEX)).toEqual({ a: true, b: true })
  })

  it('sends a tick again if it changed while it was being sent', async () => {
    rememberTick(ALEX, 'a', true)
    const send = vi.fn(async (id: string, checked: boolean) => {
      if (checked) rememberTick(ALEX, id, false) // unticked again mid-send
    })

    await sendUnsentTicks(ALEX, send)

    expect(send.mock.calls).toEqual([['a', true], ['a', false]])
    expect(unsentTicks(ALEX)).toEqual({})
  })

  it('joins a send already under way rather than sending twice', async () => {
    rememberTick(ALEX, 'a', true)
    let finish!: () => void
    const send = vi.fn(() => new Promise<void>((res) => { finish = res }))

    const first = sendUnsentTicks(ALEX, send)
    const second = sendUnsentTicks(ALEX, send)
    await vi.waitFor(() => expect(send).toHaveBeenCalled())
    finish()
    await Promise.all([first, second])

    expect(send).toHaveBeenCalledTimes(1)
    expect(unsentTicks(ALEX)).toEqual({})
  })
})

describe('useOnline', () => {
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).onLine
  })

  it('follows the phone going offline and back', () => {
    let online = true
    Object.defineProperty(navigator, 'onLine', { get: () => online, configurable: true })
    const { result } = renderHook(() => useOnline())
    expect(result.current).toBe(true)

    online = false
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(result.current).toBe(false)

    online = true
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(result.current).toBe(true)
  })
})

describe('messages to the service worker', () => {
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).serviceWorker
  })

  it('ask it to keep a list, only those of some rooms, or none, once it is running', async () => {
    const postMessage = vi.fn()
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve({ active: { postMessage } }) },
      configurable: true,
    })

    keepForOffline('/rooms/r1/shopping-list')
    keepOnlyRooms(['r1'])
    forgetOfflineLists()
    await vi.waitFor(() => expect(postMessage).toHaveBeenCalledTimes(3))

    expect(postMessage).toHaveBeenNthCalledWith(1, { type: 'keep', path: '/rooms/r1/shopping-list' })
    expect(postMessage).toHaveBeenNthCalledWith(2, { type: 'rooms', ids: ['r1'] })
    expect(postMessage).toHaveBeenNthCalledWith(3, { type: 'forget' })
  })

  it('do nothing where there is no service worker', () => {
    expect('serviceWorker' in navigator).toBe(false)
    expect(() => {
      keepForOffline('/shopping-list')
      keepOnlyRooms([])
      forgetOfflineLists()
    }).not.toThrow()
  })
})
