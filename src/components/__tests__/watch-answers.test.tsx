import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'

const recover = vi.hoisted(() => ({ reload: vi.fn(() => true), cutOff: vi.fn(() => false), open: vi.fn() }))
const shown = vi.hoisted(() => ({ path: '/shopping-list', words: '' }))
vi.mock('@/lib/recover', () => ({ reloadToRecover: recover.reload, wasCutOff: recover.cutOff, page: { open: recover.open } }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => t }))
vi.mock('next/navigation', () => ({ usePathname: () => shown.path, useSearchParams: () => shown.words }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn() } }))
const t = (k: string) => k

import { WatchAnswers } from '@/components/watch-answers'
import { onRouterTransitionStart } from '@/instrumentation-client'
import { callOffFor } from '@/lib/fetched-ahead'

let original: typeof fetch
beforeEach(() => {
  vi.clearAllMocks()
  recover.reload.mockReturnValue(true)
  original = vi.fn(async (_input: RequestInfo | URL) => new Response('ok')) as unknown as typeof fetch
  window.fetch = original
  render(<WatchAnswers />)
})
afterEach(() => {
  window.fetch = original
})

const reply = (status: number, body = '', headers: Record<string, string> = {}, url = '') => {
  const res = new Response(body, { status, headers })
  Object.defineProperty(res, 'url', { value: url })
  vi.mocked(original).mockResolvedValueOnce(res)
}
const notFound = () => reply(404, '', { 'x-nextjs-action-not-found': '1' })

describe('a new version of the app going out', () => {
  it('reloads into it when the server no longer knows a server action', async () => {
    notFound()
    let settled = false
    window.fetch('/rooms/r1/shopping-list', { method: 'POST' }).then(() => { settled = true })
    await vi.waitFor(() => expect(recover.reload).toHaveBeenCalledTimes(1))
    expect(recover.reload).toHaveBeenCalledWith(true) // it cuts a change off
    await new Promise((r) => setTimeout(r, 20))
    // Left hanging: no "please try again" for an action the reload replaces.
    expect(settled).toBe(false)
  })

  it('says so on the page that brings, as what they were doing may not have been saved', () => {
    expect(toast.info).not.toHaveBeenCalled()
    recover.cutOff.mockReturnValueOnce(true)
    render(<WatchAnswers />)
    expect(toast.info).toHaveBeenCalledTimes(1)
    expect(vi.mocked(toast.info).mock.calls[0][0]).toBe('error.updated')
  })

  it('lets the failure through as usual once it has stopped reloading', async () => {
    recover.reload.mockReturnValue(false)
    notFound()
    const res = await window.fetch('/plan', { method: 'POST' })
    expect(res.headers.get('x-nextjs-action-not-found')).toBe('1')
  })
})

describe('being signed out while a page is open', () => {
  it('says so, with a way to sign in that leads back here', async () => {
    window.history.replaceState(null, '', '/plan?week=2026-07-06')
    reply(401, 'signed-out')
    const res = await window.fetch('/plan', { method: 'POST' })
    expect(await res.text()).toBe('signed-out') // still there for the page to read
    expect(toast.error).toHaveBeenCalledTimes(1)
    const [said, how] = vi.mocked(toast.error).mock.calls[0]
    expect(said).toBe('login.signedOut')
    expect(how?.id).toBe('signed-out')
    ;(how?.action as unknown as { onClick: () => void }).onClick()
    expect(recover.open).toHaveBeenCalledWith('/login?next=%2Fplan%3Fweek%3D2026-07-06')
  })

  it('isn’t what a 401 from Supabase, or with anything else to say, means', async () => {
    reply(401, 'signed-out', {}, 'https://db.example.supabase.co/auth/v1/user')
    await window.fetch('https://db.example.supabase.co/auth/v1/user')
    reply(401, 'Unauthorized')
    await window.fetch('/api/import-recipe')
    expect(toast.error).not.toHaveBeenCalled()
  })
})

// lib/__tests__/fetched-ahead.test.ts tests what it does with them.
describe('what Next.js fetches ahead of a tap', () => {
  it('can be called off', async () => {
    const res = await window.fetch('/plan?_rsc=1', { headers: { 'next-router-prefetch': '1' } })
    expect(await res.text()).toBe('ok')
    expect(vi.mocked(original).mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
    reply(200, 'the page', { 'content-type': 'text/x-component' })
    await window.fetch('/plan?_rsc=1', { headers: { rsc: '1' } }) // the tap's own
    expect(vi.mocked(original).mock.calls[1][1]?.signal).toBeUndefined()
  })

  it('can’t be any more once Next.js has asked for the page it’s for', async () => {
    const parts = window.fetch('/plan?_rsc=1', { headers: { 'next-router-prefetch': '1' } })
    vi.mocked(original).mockReturnValueOnce(new Promise(() => {}))
    void window.fetch('/plan?_rsc=2', { headers: { rsc: '1' } })
    document.body.insertAdjacentHTML('beforeend', '<a id="again" href="/plan">Plan</a>')
    callOffFor({ target: document.getElementById('again'), isTrusted: true })
    expect(await (await parts).text()).toBe('ok')
  })

  it('is, by a tap, before anything on the page hears of it', () => {
    const [added, removed] = [vi.spyOn(window, 'addEventListener'), vi.spyOn(window, 'removeEventListener')]
    const { unmount } = render(<WatchAnswers />)
    expect(added).toHaveBeenCalledWith('click', callOffFor, true)
    unmount()
    expect(removed).toHaveBeenCalledWith('click', callOffFor, true)
    added.mockRestore()
    removed.mockRestore()
  })
})

// lib/__tests__/whole-page.test.ts tests the rest of it.
describe('a page that fails', () => {
  const ask = (address: string) => {
    let fail!: () => void
    vi.mocked(original).mockReturnValueOnce(new Promise((_, no) => { fail = () => no(new TypeError('no signal')) }))
    const heard = vi.fn()
    window.fetch(`${address}?_rsc=1`, { headers: { rsc: '1' } }).then(heard, heard)
    return { fail, heard }
  }

  it('isn’t heard of any more once they’ve gone on to another', async () => {
    onRouterTransitionStart('/plan')
    const plan = ask('/plan')
    onRouterTransitionStart('/cook')
    const cook = ask('/cook')
    plan.fail()
    cook.fail()
    // Last, as from then on the browser is loading that one.
    await vi.waitFor(() => expect(cook.heard).toHaveBeenCalledTimes(1))
    expect(plan.heard).not.toHaveBeenCalled()
  })
})

it('passes every other reply through untouched', async () => {
  const res = await window.fetch('/api/anything')
  expect(await res.text()).toBe('ok')
  expect(recover.reload).not.toHaveBeenCalled()
  expect(toast.error).not.toHaveBeenCalled()
})

it('puts fetch back as it was when it goes', () => {
  window.fetch = original
  const { unmount } = render(<WatchAnswers />)
  expect(window.fetch).not.toBe(original)
  unmount()
  expect(window.fetch).toBe(original)
})
