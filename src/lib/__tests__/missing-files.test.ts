import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MISSING_FILES_SCRIPT } from '@/lib/missing-files'
import { canReloadToRecover } from '@/lib/recover'

// The page's own globals, with those the test has to see into in their place.
const reload = vi.fn()
type Answer = { status: number; text: () => Promise<string> }
const files = vi.fn<(file: string, options: RequestInit) => Promise<Answer>>()
const listeners: EventListener[] = []
const run = () => new Function('location', 'fetch', 'addEventListener', MISSING_FILES_SCRIPT)(
  { reload }, files, (_: 'error', listener: EventListener) => listeners.push(listener),
)

const noSignal = () => Promise.reject(new TypeError('Load failed'))
const comes = (status = 200) => Promise.resolve({ status, text: async () => '' })
const breaksOff = () => Promise.resolve({ status: 200, text: noSignal })

function fails(tag: 'script' | 'link' | 'img', address: string, rel = 'stylesheet') {
  const el = document.createElement(tag)
  if (el instanceof HTMLLinkElement) Object.assign(el, { rel, href: address })
  else el.src = address
  listeners.forEach((listener) => listener({ target: el } as unknown as Event))
}
const after = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)

let hidden = false
beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
  reload.mockReset()
  files.mockReset().mockImplementation(() => comes())
  listeners.length = 0
  hidden = false
  Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true })
  delete window.__recipegoRunning
  run()
})
afterEach(() => {
  vi.useRealTimers()
  delete (document as unknown as Record<string, unknown>).hidden
  delete window.__recipegoRunning
})

describe('a file of the app’s that never came', () => {
  it('has the page load again once it can be had', async () => {
    files.mockImplementationOnce(noSignal).mockImplementationOnce(() => comes(503)).mockImplementationOnce(breaksOff)
    fails('script', '/_next/static/chunks/app.js')
    await after(10)
    expect(files).toHaveBeenCalledTimes(3)
    expect(reload).not.toHaveBeenCalled()
    await after(3)
    expect(reload).toHaveBeenCalledOnce()
    expect(files).toHaveBeenLastCalledWith(expect.stringContaining('/_next/static/chunks/app.js'), { cache: 'reload' })
  })

  it('waits for all of them, where several didn’t', async () => {
    let second = noSignal as () => Promise<Answer>
    files.mockImplementation((file) => (file.includes('two') ? second() : comes()))
    fails('script', '/_next/static/chunks/one.js')
    fails('script', '/_next/static/chunks/two.js')
    await after(10)
    expect(reload).not.toHaveBeenCalled()
    second = comes
    await after(3)
    expect(reload).toHaveBeenCalledOnce()
  })

  // Gone from the server since: the page it was asked for is an old one.
  it('counts one that isn’t there any more as had: the page anew asks for others', async () => {
    files.mockImplementation(() => comes(404))
    fails('script', '/_next/static/chunks/old.js')
    await after(3)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('is left alone once the app is running after all, as it sees to its own', async () => {
    fails('script', '/_next/static/chunks/app.js')
    window.__recipegoRunning = true
    await after(60)
    expect(files).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('matters even then when it’s the stylesheet', async () => {
    fails('link', '/_next/static/chunks/app.css')
    window.__recipegoRunning = true
    await after(3)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('isn’t looked for while no one’s looking at the page', async () => {
    hidden = true
    fails('script', '/_next/static/chunks/app.js')
    await after(30)
    expect(files).not.toHaveBeenCalled()
    hidden = false
    await after(3)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('never has the page load more than twice in a minute, with the other reloads counted', async () => {
    fails('script', '/_next/static/chunks/app.js')
    await after(3)
    for (let page = 0; page < 2; page++) {
      listeners.length = 0
      run()
      fails('script', '/_next/static/chunks/app.js')
      await after(6)
    }
    expect(reload).toHaveBeenCalledTimes(2)
    expect(canReloadToRecover()).toBe(false)
    // The minute over, once more.
    await after(60)
    expect(reload.mock.calls.length).toBeGreaterThan(2)
  })
})

it('takes no notice of anything else that didn’t come', async () => {
  fails('img', '/photo.jpg')
  fails('script', 'https://elsewhere.test/a.js')
  fails('link', '/_next/static/chunks/app.css', 'preload')
  listeners.forEach((listener) => listener(new ErrorEvent('error', { message: 'an error in a script' })))
  await after(30)
  expect(files).not.toHaveBeenCalled()
  expect(reload).not.toHaveBeenCalled()
})
