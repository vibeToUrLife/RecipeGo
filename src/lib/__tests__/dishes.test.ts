import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/push-client', () => ({ dropPush: vi.fn(async () => {}) }))

import { forgetLastAccount } from '@/components/signed-out-cleanup'
import type { LibraryRecipe } from '@/lib/db-types'
import { clearTable, DISHES_KEY, DISHES_SCRIPT, useKeepDishes } from '@/lib/dishes'

const kept = (): [string, string][] => JSON.parse(localStorage.getItem(DISHES_KEY) ?? '[]')
const keptPaths = () => kept().map(([path]) => path).sort()
const keep = (...paths: string[]) => localStorage.setItem(DISHES_KEY, JSON.stringify(paths.map((path) => [path, `data:image/jpeg;base64,${btoa(path)}`])))

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('keeping the dishes of the list they look at', () => {
  // A list of recipes' photos, some of them still on their way.
  let list: HTMLDivElement
  const photo = (path: string, { come = true, width = 640, height = 480 } = {}) => {
    const img = document.createElement('img')
    img.dataset.path = path
    Object.defineProperties(img, {
      complete: { value: come },
      naturalWidth: { value: come ? width : 0 },
      naturalHeight: { value: come ? height : 0 },
    })
    return list.appendChild(img)
  }
  const recipes = (...paths: (string | null)[]) => paths.map((image_path) => ({ image_path }) as LibraryRecipe)
  const look = (...paths: (string | null)[]) => renderHook(({ shown }) => useKeepDishes({ current: list }, shown), { initialProps: { shown: recipes(...paths) } })
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const numbered = (n: number) => Array.from({ length: n }, (_, i) => `p${i}.jpg`)

  // jsdom draws nothing: each copy says what it's of, and how it was cut.
  const drawn = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    list = document.createElement('div')
    drawn.mockClear()
    let on = ''
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect() {},
      drawImage(img: HTMLImageElement, ...box: number[]) {
        on = img.dataset.path!
        drawn(on, ...box)
      },
    } as unknown as CanvasRenderingContext2D as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation((type) => `data:${type};base64,${btoa(on)}`)
  })

  it('keeps copies of those that have come, cut to their middle, once the page has settled', async () => {
    photo('wide.jpg')
    photo('tall.jpg', { width: 300, height: 600 })
    photo('coming.jpg', { come: false })
    look('wide.jpg', 'tall.jpg', null, 'coming.jpg')
    await wait(1900)
    expect(kept()).toEqual([])
    await wait(400)
    expect(keptPaths()).toEqual(['tall.jpg', 'wide.jpg'])
    expect(kept().find(([path]) => path === 'wide.jpg')![1]).toBe(`data:image/jpeg;base64,${btoa('wide.jpg')}`)
    const box = (path: string) => drawn.mock.calls.find(([of]) => of === path)!.slice(1).map(Math.round)
    expect(box('wide.jpg')).toEqual([-67, 0, 533, 400])
    expect(box('tall.jpg')).toEqual([0, -200, 400, 800])
  })

  it('takes those that came later too', async () => {
    photo('a.jpg')
    look('a.jpg', 'b.jpg')
    await wait(3000)
    photo('b.jpg')
    await wait(7000)
    expect(keptPaths()).toEqual(['a.jpg', 'b.jpg'])
  })

  it('keeps no more than the table has plates', async () => {
    const paths = numbered(20)
    paths.forEach((path) => photo(path))
    look(...paths)
    await wait(3000)
    expect(kept()).toHaveLength(8)
    expect(new Set(keptPaths()).size).toBe(8)
  })

  it('changes two of a full table each time, and the rest stay', async () => {
    const paths = numbered(20)
    paths.forEach((path) => photo(path))
    keep(...paths.slice(0, 8))
    look(...paths)
    await wait(3000)
    expect(drawn).toHaveBeenCalledTimes(2)
    expect(kept()).toHaveLength(8)
    expect(keptPaths().filter((path) => paths.slice(0, 8).includes(path))).toHaveLength(6)
  })

  it('lets go of the last list’s, and of a recipe’s that has gone', async () => {
    keep('other-room.jpg', 'deleted.jpg', 'a.jpg')
    photo('a.jpg')
    photo('b.jpg')
    look('a.jpg', 'b.jpg')
    await wait(3000)
    expect(keptPaths()).toEqual(['a.jpg', 'b.jpg'])
  })

  it('and does so with none of its photos on show', async () => {
    keep('deleted.jpg', 'a.jpg')
    look('a.jpg')
    await wait(3000)
    expect(keptPaths()).toEqual(['a.jpg'])
  })

  it('writes nothing where nothing has changed', async () => {
    keep('a.jpg')
    photo('a.jpg')
    const write = vi.spyOn(Storage.prototype, 'setItem')
    look('a.jpg')
    await wait(12_000)
    expect(write).not.toHaveBeenCalled()
  })

  it('keeps none of a list without a photo in it', () => {
    keep('a.jpg')
    look(null, null)
    expect(localStorage.getItem(DISHES_KEY)).toBeNull()
  })

  it('leaves them as they were when they go elsewhere first, or half way through', async () => {
    keep('old.jpg')
    for (const path of numbered(8)) photo(path)
    look(...numbered(8)).unmount()
    await wait(3000)
    expect(keptPaths()).toEqual(['old.jpg'])

    const { unmount } = look(...numbered(8))
    await wait(2100)
    expect(drawn).toHaveBeenCalled()
    unmount()
    await wait(12_000)
    expect(keptPaths()).toEqual(['old.jpg'])
  })

  it('starts over with the photos of a list that changes meanwhile', async () => {
    photo('a.jpg')
    const { rerender } = look('a.jpg')
    await wait(1500)
    photo('b.jpg')
    rerender({ shown: recipes('a.jpg', 'b.jpg') })
    await wait(1500)
    expect(kept()).toEqual([])
    await wait(1000)
    expect(keptPaths()).toEqual(['a.jpg', 'b.jpg'])
  })

  it('keeps none where there’s no room for them on the phone', async () => {
    keep('a.jpg')
    photo('b.jpg')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    look('a.jpg', 'b.jpg')
    await wait(3000)
    expect(localStorage.getItem(DISHES_KEY)).toBeNull()
  })

  it('makes do without storage', async () => {
    photo('a.jpg')
    for (const way of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, way).mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError')
      })
    }
    expect(() => look(null)).not.toThrow()
    look('a.jpg')
    await wait(12_000)
  })

  it('forgets them with the account that’s signed out of', async () => {
    keep('a.jpg')
    await forgetLastAccount()
    expect(localStorage.getItem(DISHES_KEY)).toBeNull()
  })
})

describe('the script that puts them on the table', () => {
  const run = () => new Function(DISHES_SCRIPT)()
  const style = () => document.getElementById('splash-dishes')
  // Each plate with a photo on, and which photo.
  const table = () => Object.fromEntries([...(style()?.textContent ?? '').matchAll(/\.splash-dish:nth-child\((\d)\) \.splash-plate::after\{content:"";background-image:url\(data:image\/jpeg;base64,([^)]*)\)\}/g)]
    .map(([, plate, copy]) => [plate, atob(copy)]))

  // As most browsers read a photo that's on the phone: at once.
  let complete = true
  let decode = async () => {}
  beforeEach(() => {
    complete = true
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockImplementation(() => complete)
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: () => decode() })
  })
  afterEach(() => {
    clearTable()
    document.documentElement.removeAttribute('data-welcomed')
    document.documentElement.removeAttribute('data-laying')
    Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
  })

  it('puts them on those a phone shows first: at the top and the foot of the screen, then between', () => {
    keep('a', 'b', 'c')
    run()
    expect(style()!.parentElement).toBe(document.head)
    expect(table()).toEqual({ 1: 'a', 5: 'b', 8: 'c' })
  })

  it('puts one on each, and no more', () => {
    keep('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i')
    run()
    expect(table()).toEqual({ 1: 'a', 2: 'e', 3: 'g', 4: 'd', 5: 'b', 6: 'f', 7: 'h', 8: 'c' })
  })

  it('leaves the table as it’s drawn without any, or with something else in their place', () => {
    for (const other of [null, '', '{', 'null', '[]', '{}', '[1,null,"x",["a.jpg"]]', JSON.stringify([['a.jpg', 'data:image/jpeg;base64,AA)}body{display:none}']])]) {
      if (other === null) localStorage.removeItem(DISHES_KEY)
      else localStorage.setItem(DISHES_KEY, other)
      expect(run, String(other)).not.toThrow()
      expect(style(), String(other)).toBeNull()
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(run).not.toThrow()
  })

  it('doesn’t where the animation isn’t going to be shown', () => {
    keep('a')
    document.documentElement.setAttribute('data-welcomed', '')
    run()
    expect(style()).toBeNull()
  })

  describe('with the photos still to be read', () => {
    const laying = () => document.documentElement.hasAttribute('data-laying')
    const soon = () => vi.advanceTimersByTimeAsync(0)
    // In a page that takes the animation over from the service worker.
    beforeEach(() => {
      vi.useFakeTimers()
      window.__recipegoSplashSkip = 700
    })
    afterEach(() => {
      vi.useRealTimers()
      delete window.__recipegoSplashSkip
      document.body.innerHTML = ''
    })

    it('has nothing drawn till they all have been', async () => {
      complete = false
      const read: (() => void)[] = []
      decode = () => new Promise((done) => read.push(done))
      keep('a', 'b')
      run()
      await soon()
      expect(laying()).toBe(true)
      read[0]()
      await soon()
      expect(laying()).toBe(true)
      read[1]()
      await soon()
      expect(laying()).toBe(false)
      expect(table()).toEqual({ 1: 'a', 5: 'b' })
    })

    it('doesn’t keep the page waiting for one that can’t be, or that takes too long', async () => {
      complete = false
      decode = async () => { throw new DOMException('broken', 'EncodingError') }
      keep('a')
      run()
      await soon()
      expect(laying()).toBe(false)

      decode = () => new Promise(() => {})
      run()
      await soon()
      expect(laying()).toBe(true)
      await vi.advanceTimersByTimeAsync(300)
      expect(laying()).toBe(false)
    })

    // It may be measuring itself as it starts.
    it('draws a page opened by itself at once; not so the service worker’s copy of the animation', async () => {
      complete = false
      decode = () => new Promise(() => {})
      delete window.__recipegoSplashSkip
      keep('a')
      document.body.innerHTML = '<div class="splash"></div>'
      run()
      await soon()
      expect(laying()).toBe(false)
      expect(table()).toEqual({ 1: 'a' })

      document.body.innerHTML = '<div class="splash splash--held"></div>'
      run()
      await soon()
      expect(laying()).toBe(true)
    })

    it('draws the page at once where they’re read at once, or there are none', async () => {
      decode = () => new Promise(() => {})
      keep('a')
      run()
      await soon()
      expect(laying()).toBe(false)

      complete = false
      localStorage.removeItem(DISHES_KEY)
      run()
      await soon()
      expect(laying()).toBe(false)
    })
  })

  it('is one that can stand in a page: nothing in it ends it early', () => {
    expect(DISHES_SCRIPT).not.toMatch(/<\/?script|<!--/i)
  })
})
