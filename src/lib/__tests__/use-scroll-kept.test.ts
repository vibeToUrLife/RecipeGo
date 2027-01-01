import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useScrollKept } from '@/lib/use-scroll-kept'

const scrollTo = vi.fn()
const scroll = (to: number) => {
  Object.defineProperty(window, 'scrollY', { value: to, configurable: true })
  window.dispatchEvent(new Event('scroll'))
}

// A tab's history, with the Navigation API or without. A page of the app is put
// up once the address has changed: by a link, or by going back or forward.
let entries: string[], index: number, api: boolean
let up: { unmount: () => void } | null
const navigation = Object.assign(new EventTarget(), { currentEntry: { index: 0 } })
const at = (i: number) => {
  index = i
  window.history.replaceState(null, '', entries[i])
  navigation.currentEntry = { index }
  ;(window as { navigation?: unknown }).navigation = api ? navigation : undefined
}
const show = () => {
  up?.unmount()
  up = entries[index].startsWith('/recipes/') ? null : renderHook(() => useScrollKept())
}
const open = (path: string) => { entries = [...entries.slice(0, index + 1), path]; at(index + 1); show() }
const go = (by: number, showing = show) => { at(index + by); window.dispatchEvent(new PopStateEvent('popstate')); showing() }
const put = () => scrollTo.mock.calls.splice(0).map(([to]) => to.top)

beforeEach(() => {
  vi.stubGlobal('scrollTo', scrollTo)
  ;[entries, index, api, up] = [[], -1, true, null]
})
afterEach(() => {
  up?.unmount()
  put()
  vi.unstubAllGlobals()
  delete (window as { navigation?: unknown }).navigation
})

describe.each([['with the Navigation API', true], ['without it', false]])('useScrollKept, %s', (_, has) => {
  beforeEach(() => { api = has })

  it('puts a list gone back to where it was left, and one opened anew at its top', () => {
    open('/rooms/a')
    scroll(300)
    scroll(1597)
    open('/recipes/1')
    scroll(40) // the recipe
    go(-1)
    expect(put()).toEqual([1597])

    open('/recipes/2')
    open('/rooms/a')
    expect(put()).toEqual([])
  })

  it('takes no notice of the browser scrolling for the page it’s going to', () => {
    open('/rooms/b')
    scroll(700)
    open('/rooms/c')
    scroll(900)
    // The next page isn't there yet, and the one before it is too short for 700.
    go(-1, () => { scroll(120); show() })
    expect(put()).toEqual([700])
    go(1)
    expect(put()).toEqual([900])
  })

  it('isn’t misled by a page that was at hand, and up before the word of it', () => {
    open('/rooms/d')
    scroll(500)
    open('/recipes/1')
    at(index - 1)
    show()
    window.dispatchEvent(new PopStateEvent('popstate'))
    put()
    open('/recipes/2')
    open('/rooms/d')
    expect(put()).toEqual([])
  })
})

it('tells two of the same list apart', () => {
  open('/rooms/e')
  scroll(1300)
  open('/recipes/1')
  open('/rooms/e')
  scroll(500)
  open('/recipes/2')
  go(-1)
  expect(put()).toEqual([500])
  go(-1)
  go(-1)
  expect(put()).toEqual([1300])
})
