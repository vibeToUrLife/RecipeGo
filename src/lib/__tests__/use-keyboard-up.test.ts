import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The part of the page that shows on a phone 390px wide, 844px tall.
class Seen extends EventTarget {
  width = 390
  height = 844
  scale = 1
  offsetTop = 0
}
let seen: Seen
let useKeyboardUp: typeof import('@/lib/use-keyboard-up').useKeyboardUp
beforeEach(async () => {
  seen = new Seen()
  vi.stubGlobal('visualViewport', seen)
  vi.stubGlobal('innerHeight', 844)
  document.body.innerHTML = '<input id="box"><textarea id="long"></textarea><input id="tick" type="checkbox"><select id="pick"></select><button id="add"></button>'
  // It remembers the most that has shown.
  vi.resetModules()
  useKeyboardUp = (await import('@/lib/use-keyboard-up')).useKeyboardUp
  vi.useFakeTimers()
})
afterEach(() => {
  // It looks again after the keyboard has gone, or its page has: not after the
  // test has, too, when there's no window to look at.
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const focus = (id: string) => act(() => document.getElementById(id)!.focus())
const show = (what: Partial<Seen>) => act(() => {
  Object.assign(seen, what)
  seen.dispatchEvent(new Event('resize'))
})
const up = () => renderHook(() => useKeyboardUp()).result
// A tap elsewhere takes the focus from the box; the tap's own click comes next.
const leave = (id: string) => act(() => document.getElementById(id)!.blur())
const tapIsOver = () => act(() => vi.advanceTimersByTime(0))

describe('useKeyboardUp', () => {
  it.each(['box', 'long'])('is up when there’s much less to see while something is typed in (%s)', (id) => {
    const now = up()
    focus(id)
    expect(now.current).toBe(false)
    show({ height: 508 })
    expect(now.current).toBe(true)
    // Not at once, or what comes back to the foot of the screen would be under
    // the finger for the rest of the tap.
    leave(id)
    expect(now.current).toBe(true)
    tapIsOver()
    expect(now.current).toBe(false)
  })

  it('stays up from one box to the next', () => {
    const now = up()
    focus('box')
    show({ height: 508 })
    leave('box')
    focus('long')
    tapIsOver()
    expect(now.current).toBe(true)
  })

  it('is down once put away, the box still in focus', () => {
    const now = up()
    focus('box')
    show({ height: 508 })
    show({ height: 844 })
    expect(now.current).toBe(false)
  })

  // In an app on an iPhone's home screen the window can shrink along with it.
  it('goes by what showed before, not by the window', () => {
    const now = up()
    focus('box')
    vi.stubGlobal('innerHeight', 508)
    show({ height: 508 })
    expect(now.current).toBe(true)
  })

  it.each(['tick', 'pick', 'add'])('takes less to see for no keyboard with nothing to type in (%s)', (id) => {
    const now = up()
    focus(id)
    show({ height: 508 })
    expect(now.current).toBe(false)
  })

  it('takes neither a browser’s own bar for one, nor turning the phone, nor zooming in', () => {
    const now = up()
    focus('box')
    show({ height: 760 })
    expect(now.current).toBe(false)
    show({ width: 844, height: 390 })
    expect(now.current).toBe(false)
    show({ width: 422, height: 195, scale: 2 })
    expect(now.current).toBe(false)
  })

  it('is never up in a browser that can’t tell', () => {
    vi.stubGlobal('visualViewport', undefined)
    const now = up()
    focus('box')
    expect(now.current).toBe(false)
  })
})

// iOS 26 can leave the page shown further down than it is.
describe('once the keyboard has gone', () => {
  const scrolling = () => vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  const wait = () => act(() => vi.advanceTimersByTime(1000))
  const putAway = (left: Partial<Seen>) => {
    const scrolled = scrolling()
    up()
    focus('box')
    show({ height: 508, offsetTop: 100 })
    expect(scrolled).not.toHaveBeenCalled()
    show({ height: 844, offsetTop: 0, ...left })
    wait()
    return scrolled.mock.calls
  }

  it('nudges the page, which puts it right, and back', () => {
    vi.stubGlobal('scrollY', 300)
    expect(putAway({ offsetTop: 24 })).toEqual([[0, -1], [0, 1], [0, -1], [0, 1]])
  })

  it('nudges it down when it’s at its top, where up is nowhere to go', () => {
    vi.stubGlobal('scrollY', 0)
    expect(putAway({ offsetTop: 24 })).toEqual([[0, 1], [0, -1], [0, 1], [0, -1]])
  })

  it('nudges the page that’s there instead, when the box went with its page', () => {
    vi.stubGlobal('scrollY', 0)
    const scrolled = scrolling()
    const { unmount } = renderHook(() => useKeyboardUp())
    focus('box')
    show({ height: 508, offsetTop: 100 })
    unmount()
    document.body.innerHTML = ''
    show({ height: 844, offsetTop: 24 })
    wait()
    expect(scrolled).toHaveBeenCalledTimes(4)
  })

  // The browser brings that one into view by itself, and is in the middle of it.
  it('leaves it alone when it’s up again, for another box', () => {
    const scrolled = scrolling()
    const now = up()
    focus('box')
    show({ height: 508, offsetTop: 100 })
    leave('box')
    tapIsOver()
    expect(now.current).toBe(false)
    focus('long')
    expect(now.current).toBe(true)
    wait()
    expect(scrolled).not.toHaveBeenCalled()
  })

  it('nudges it too when less shows than there’s room for', () => {
    vi.stubGlobal('scrollY', 300)
    expect(putAway({ height: 820 })).toHaveLength(4)
  })

  it('leaves it alone when nothing is wrong, or they’ve zoomed in', () => {
    expect(putAway({})).toEqual([])
    vi.restoreAllMocks()
    expect(putAway({ width: 195, height: 422, scale: 2, offsetTop: 60 })).toEqual([])
  })
})
