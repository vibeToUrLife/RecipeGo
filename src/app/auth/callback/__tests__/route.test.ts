// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'

const jar = new Map<string, string>()
const exchange = vi.hoisted(() => vi.fn())
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    delete: ({ name }: { name: string }) => jar.delete(name),
  }),
}))
vi.mock('@/utils/supabase/server', async () => {
  const { fakeDb } = await import('@/lib/data/__tests__/fake-db')
  return { createClient: async () => ({ ...fakeDb(() => ({ data: { room_id: 'r1' } })).client, auth: { exchangeCodeForSession: exchange } }) }
})

import { GET } from '@/app/auth/callback/route'

const arrive = async (query: string) => {
  const res = await GET(new Request(`http://10.0.0.1:3000/auth/callback?${query}`, { headers: { 'x-forwarded-host': 'recipego.test' } }))
  return res.headers.get('location')
}

beforeEach(() => {
  jar.clear()
  exchange.mockReset().mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
})

it('goes on to the page asked for before Google, once', async () => {
  jar.set('after_google', '/plan?week=2026-07-06')
  expect(await arrive('code=c1')).toBe('https://recipego.test/plan?week=2026-07-06')
  expect(exchange).toHaveBeenCalledWith('c1')
  expect(jar.has('after_google')).toBe(false)
})

it('else to the room used last', async () => {
  jar.set('last_collection', '22222222-2222-4222-8222-222222222222')
  expect(await arrive('code=c1')).toBe('https://recipego.test/rooms/22222222-2222-4222-8222-222222222222')
})

// Only the browser sees what's after the "#": it's handed on by the page itself,
// as some browsers lose it over a second redirect.
it('goes on to set a new password when there’s nothing for the server to see', async () => {
  jar.set('after_google', '/plan')
  const res = await GET(new Request('http://10.0.0.1:3000/auth/callback'))
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
  const script = /<script>(.*)<\/script>/.exec(await res.text())![1]
  const replace = vi.fn()
  new Function('location', script)({ hash: '#access_token=a1&refresh_token=r1&type=recovery', replace })
  expect(replace).toHaveBeenCalledExactlyOnceWith('/login/new-password#access_token=a1&refresh_token=r1&type=recovery')
  expect(exchange).not.toHaveBeenCalled()
  expect(jar.has('after_google')).toBe(false)
})

it('goes back to the login page, which says why, when it doesn’t work out', async () => {
  exchange.mockResolvedValue({ data: { user: null }, error: new Error('no verifier: another browser') })
  expect(await arrive('code=c1')).toBe('https://recipego.test/login?notice=not-finished')
  expect(await arrive('error=access_denied&error_description=they+changed+their+mind')).toBe('https://recipego.test/login?notice=not-finished')
  expect(await arrive('error=access_denied&error_code=otp_expired')).toBe('https://recipego.test/login?notice=link-expired')
  expect(await arrive('error_code=otp_expired')).toBe('https://recipego.test/login?notice=link-expired')
})
