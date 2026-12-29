import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  forgetOfflineLists,
  forgetTick,
  keepForOffline,
  keepNow,
  keepOnceSettled,
  keepOnlyRooms,
  rememberTick,
  sendTick,
  sendUnsentTicks,
  sentTicks,
  ticksSettled,
  unsentTicks,
  useOnline,
  useSentTicks,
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
    const send = vi.fn().mockResolvedValue({})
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

  // With no list open here, nobody was listening: the next tick made here was
  // saved over those of the other tab.
  it('are picked up from another tab with no list open in this one, too', () => {
    renderHook(() => useUnsentTicks(ALEX)).unmount()
    rememberTick(ALEX, 'here', true)
    localStorage.setItem(`${KEY}:alex`, JSON.stringify({ here: true, there: true }))
    window.dispatchEvent(new StorageEvent('storage', { key: `${KEY}:alex` }))
    rememberTick(ALEX, 'here too', true)
    expect(unsentTicks(ALEX)).toEqual({ here: true, there: true, 'here too': true })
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
    const send = vi.fn().mockResolvedValue({})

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
      return {}
    })

    await sendUnsentTicks(ALEX, send)

    expect(send.mock.calls).toEqual([['a', true], ['a', false]])
    expect(unsentTicks(ALEX)).toEqual({})
  })

  // Kept from before, sent again as it's ticked twice more, and the app closed
  // before the last of those was there: it was forgotten with the first.
  it('keeps one made meanwhile till that has arrived, though it’s the same', async () => {
    rememberTick(ALEX, 'a', true)
    const answers: ((a: object) => void)[] = []
    const send = vi.fn(() => new Promise<object>((res) => { answers.push(res) }))
    const all = sendUnsentTicks(ALEX, send)
    void sendTick(ALEX, 'a', false, send)
    const last = sendTick(ALEX, 'a', true, send)
    await act(async () => answers[0]({}))
    expect(unsentTicks(ALEX)).toEqual({ a: true })
    for (const n of [1, 2, 3]) await act(async () => answers[n]({}))
    await Promise.all([all, last])
    expect(unsentTicks(ALEX)).toEqual({})
  })

  it('joins a send already under way rather than sending twice', async () => {
    rememberTick(ALEX, 'a', true)
    let finish!: () => void
    const send = vi.fn(() => new Promise<object>((res) => { finish = () => res({}) }))

    const first = sendUnsentTicks(ALEX, send)
    const second = sendUnsentTicks(ALEX, send)
    await vi.waitFor(() => expect(send).toHaveBeenCalled())
    finish()
    await Promise.all([first, second])

    expect(send).toHaveBeenCalledTimes(1)
    expect(unsentTicks(ALEX)).toEqual({})
  })
})

describe('sendTick', () => {
  let online = true
  let hidden = false
  // What the server is yet to answer, first come first.
  let asked: { id: string; checked: boolean; answer: (a: { error?: string; at?: number } | Error) => Promise<void> }[]
  const send = vi.fn((id: string, checked: boolean) => new Promise<{ error?: string; at?: number }>((res, rej) => {
    asked.push({ id, checked, answer: (a) => act(async () => (a instanceof Error ? rej(a) : res(a))) })
  }))
  const noSignal = new TypeError('Load failed')
  const leave = (how: 'visibilitychange' | 'pagehide') => {
    if (how === 'visibilitychange') hidden = true
    ;(how === 'pagehide' ? window : document).dispatchEvent(new Event(how))
  }

  beforeEach(() => {
    asked = []
    send.mockClear()
    online = true
    hidden = false
    Object.defineProperty(navigator, 'onLine', { get: () => online, configurable: true })
    Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true })
  })
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).onLine
    delete (document as unknown as Record<string, unknown>).visibilityState
  })

  it('sends it, in place of one still kept of the same item', async () => {
    rememberTick(ALEX, 'a', false)
    const sent = sendTick(ALEX, 'a', true, send)
    expect(unsentTicks(ALEX)).toEqual({ a: true }) // what goes now, should the kept ones go meanwhile
    await asked[0].answer({ at: 5 })
    expect(await sent).toEqual({ at: 5 })
    expect(unsentTicks(ALEX)).toEqual({})
  })

  it('keeps it when there’s no signal, without trying', async () => {
    online = false
    expect(await sendTick(ALEX, 'a', true, send)).toBeNull()
    expect(send).not.toHaveBeenCalled()
    expect(unsentTicks(ALEX)).toEqual({ a: true })
  })

  it('keeps it when it couldn’t be sent after all', async () => {
    const sent = sendTick(ALEX, 'a', true, send)
    expect(unsentTicks(ALEX)).toEqual({})
    await asked[0].answer(noSignal)
    expect(await sent).toBeNull()
    expect(unsentTicks(ALEX)).toEqual({ a: true })
  })

  it('passes on what was wrong with it, which another try wouldn’t change', async () => {
    const sent = sendTick(ALEX, 'one deleted', true, send)
    await asked[0].answer({ error: 'gone' })
    expect(await sent).toEqual({ error: 'gone' })
    expect(unsentTicks(ALEX)).toEqual({})
    expect(sentTicks(ALEX)).not.toHaveProperty('one deleted')
  })

  // They go one after another: on a weak signal, closing the app after a few
  // ticks in a hurry used to lose all but the first.
  it.each(['visibilitychange', 'pagehide'] as const)('keeps those not answered yet when the page is left (%s)', async (how) => {
    void sendTick(ALEX, 'a', true, send)
    void sendTick(ALEX, 'b', false, send)
    void sendTick(BO, 'c', true, send)
    await asked[0].answer({})
    document.dispatchEvent(new Event('visibilitychange')) // it's only come into view
    expect(unsentTicks(ALEX)).toEqual({})

    leave(how)
    expect(JSON.parse(localStorage.getItem(`${KEY}:alex`)!)).toEqual({ b: false })
    expect(unsentTicks(BO)).toEqual({ c: true })

    // Only another app on top for a moment: they get there after all.
    await asked[1].answer({})
    await asked[2].answer({})
    expect(unsentTicks(ALEX)).toEqual({})
    expect(unsentTicks(BO)).toEqual({})
    leave(how)
    expect(unsentTicks(ALEX)).toEqual({})
  })

  it('can be waited for, those on their way arriving or being kept', async () => {
    let settled = false
    await ticksSettled() // none
    void sendTick(ALEX, 'a', true, send)
    void sendTick(ALEX, 'b', true, send)
    void ticksSettled().then(() => { settled = true })
    await asked[0].answer({})
    expect(settled).toBe(false)
    await asked[1].answer(noSignal)
    expect(settled).toBe(true)
    expect(unsentTicks(ALEX)).toEqual({ b: true })
  })

  it('goes by the last tick of an item, however the one before it fared', async () => {
    void sendTick(ALEX, 'a', true, send)
    void sendTick(ALEX, 'a', false, send)
    leave('pagehide')
    expect(unsentTicks(ALEX)).toEqual({ a: false })
    await asked[0].answer({ at: 1 })
    expect(unsentTicks(ALEX)).toEqual({ a: false }) // that one isn't there yet
    await asked[1].answer({ at: 2 })
    expect(unsentTicks(ALEX)).toEqual({})

    void sendTick(ALEX, 'b', true, send)
    void sendTick(ALEX, 'b', false, send)
    await asked[3].answer({})
    await asked[2].answer(noSignal)
    expect(unsentTicks(ALEX)).toEqual({})
  })

  it.each([['failing', noSignal], ['arriving', { at: 7 }]])('goes by the last tick, too, when that was made with no signal and the one before ends up %s', async (_how, answer) => {
    void sendTick(ALEX, 'a', true, send)
    online = false
    expect(await sendTick(ALEX, 'a', false, send)).toBeNull()
    await asked[0].answer(answer)
    expect(unsentTicks(ALEX)).toEqual({ a: false })
    leave('pagehide')
    expect(unsentTicks(ALEX)).toEqual({ a: false })
  })
})

describe('ticks the server has', () => {
  const day = 86_400_000
  const sendAt = (at: number) => async () => ({ at })

  it('are noted with when it had them, sent straight away or later, for a day', async () => {
    const { result } = renderHook(() => useSentTicks('dee'))
    expect(result.current).toEqual({})
    await act(async () => { await sendTick('dee', 'a', true, sendAt(1000)) })
    expect(result.current).toEqual({ a: { checked: true, at: 1000 } })

    rememberTick('dee', 'b', false)
    await act(() => sendUnsentTicks('dee', sendAt(day)))
    expect(result.current).toEqual({ a: { checked: true, at: 1000 }, b: { checked: false, at: day } })
    expect(JSON.parse(localStorage.getItem('recipego:sent-ticks:dee')!)).toEqual(result.current)

    await act(async () => { await sendTick('dee', 'b', true, sendAt(day + 1001)) })
    expect(result.current).toEqual({ b: { checked: true, at: day + 1001 } })
    expect(sentTicks(ALEX)).not.toHaveProperty('b')
  })

  it('are picked up from another tab of the app', () => {
    const { result } = renderHook(() => useSentTicks('eve'))
    localStorage.setItem('recipego:sent-ticks:eve', JSON.stringify({ a: { checked: true, at: 1 } }))
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'recipego:sent-ticks:eve' })) })
    expect(result.current).toEqual({ a: { checked: true, at: 1 } })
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

  // The last thing added at home has to be on the copy opened in the shop.
  it('ask it to keep a list once it has settled, or is left', async () => {
    vi.useFakeTimers()
    const kept: string[] = []
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve({ active: { postMessage: ({ path }: { path: string }) => kept.push(path) } }) },
      configurable: true,
    })
    const after = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); return kept.splice(0) }
    try {
      keepOnceSettled('/a')
      expect(await after(1500)).toEqual([])
      keepOnceSettled('/a') // changed again
      expect(await after(1999)).toEqual([])
      expect(await after(1)).toEqual(['/a'])
      expect(await after(10_000)).toEqual([])

      keepOnceSettled('/a')
      keepNow() // left
      expect(await after(0)).toEqual(['/a'])
      keepNow()
      expect(await after(10_000)).toEqual([])

      keepOnceSettled('/a')
      await after(1500)
      keepNow() // put away, and picked up again
      keepOnceSettled('/a')
      expect(await after(1999)).toEqual(['/a'])
      expect(await after(1)).toEqual(['/a'])

      keepOnceSettled('/a')
      keepOnceSettled('/b') // on to another list
      expect(await after(0)).toEqual(['/a'])
      expect(await after(2000)).toEqual(['/b'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('do nothing where there is no service worker', () => {
    expect('serviceWorker' in navigator).toBe(false)
    expect(() => {
      keepForOffline('/shopping-list')
      keepOnlyRooms([])
      forgetOfflineLists()
      keepNow()
    }).not.toThrow()
  })
})
