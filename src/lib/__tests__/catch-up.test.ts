import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SIGNED_OUT } from '@/lib/signed-out'

vi.unmock('@/lib/catch-up')
const refresh = vi.fn<() => Promise<object>>()
vi.mock('@/app/actions', () => ({ refreshPageAction: () => refresh() }))

const noSignal = () => new TypeError('Load failed')
const after = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)

let online = true
let catchUp: () => void
beforeEach(async () => {
  vi.useFakeTimers()
  online = true
  Object.defineProperty(navigator, 'onLine', { get: () => online, configurable: true })
  refresh.mockReset().mockResolvedValue({})
  vi.resetModules()
  catchUp = (await import('@/lib/catch-up')).catchUp
})
afterEach(() => {
  vi.useRealTimers()
  delete (navigator as unknown as Record<string, unknown>).onLine
})

describe('catching up with the server', () => {
  it('asks for the page anew, once', async () => {
    catchUp()
    await after(60)
    expect(refresh).toHaveBeenCalledOnce()
  })

  // A weak signal comes and goes without the phone ever saying it's back online.
  it('goes on asking till the page has come', async () => {
    // The second breaks off half way, which isn't fetch's own error.
    refresh.mockRejectedValueOnce(noSignal()).mockRejectedValueOnce(new Error('Connection closed.'))
    catchUp()
    await after(15)
    expect(refresh).toHaveBeenCalledTimes(2)
    await after(60)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('asks at once when asked to again, and doesn’t come back to it twice', async () => {
    refresh.mockRejectedValueOnce(noSignal())
    catchUp()
    await after(3)
    catchUp()
    expect(refresh).toHaveBeenCalledTimes(2)
    await after(60)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('has one going at a time', async () => {
    let answer!: (value: object) => void
    refresh.mockReturnValue(new Promise((ok) => { answer = ok }))
    catchUp()
    await after(60)
    catchUp()
    expect(refresh).toHaveBeenCalledOnce()
    answer({})
    await after(60)
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('leaves the signal alone while the phone says there’s none', async () => {
    online = false
    catchUp()
    await after(25)
    expect(refresh).not.toHaveBeenCalled()
    online = true
    await after(10)
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each([
    ['an error of its own', Object.assign(new Error('An error occurred'), { digest: '123' })],
    ['that they’ve been signed out', new Error(SIGNED_OUT)],
  ])('takes %s from the server for an answer', async (_what, answer) => {
    refresh.mockRejectedValue(answer)
    catchUp()
    await after(60)
    expect(refresh).toHaveBeenCalledOnce()
  })
})
