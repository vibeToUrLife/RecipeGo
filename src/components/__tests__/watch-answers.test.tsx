import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'

const recover = vi.hoisted(() => ({ reload: vi.fn(() => true), open: vi.fn() }))
vi.mock('@/lib/recover', () => ({ reloadToRecover: recover.reload, page: { open: recover.open } }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => t }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
const t = (k: string) => k

import { WatchAnswers } from '@/components/watch-answers'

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
    await new Promise((r) => setTimeout(r, 20))
    // Left hanging: no "please try again" for an action the reload replaces.
    expect(settled).toBe(false)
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
