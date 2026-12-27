import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// The real Supabase client, with only the request's cookies and what the
// sign-in service answers stood in for.
const jar = new Map<string, string>()
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}))

import { POST } from '@/app/auth/sign-out/route'

const session = (secondsLeft: number) => 'base64-' + Buffer.from(JSON.stringify({
  access_token: 'access', refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + secondsLeft, user: { id: 'u1' },
})).toString('base64url')
const signIn = (secondsLeft = 3600) => {
  const value = session(secondsLeft)
  jar.set('sb-db-auth-token.0', value.slice(0, 50)).set('sb-db-auth-token.1', value.slice(50)).set('theme', 'dark')
}
const signedIn = () => [...jar].some(([name, value]) => name.startsWith('sb-db-auth-token') && value)
const answering = (answer: () => Promise<Response>) => {
  const fetched = vi.fn((_url: string | URL | Request) => answer())
  vi.stubGlobal('fetch', fetched)
  return fetched
}

beforeEach(() => {
  jar.clear()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('signs out this browser, and no other they use', async () => {
  signIn()
  const fetched = answering(async () => new Response(null, { status: 204 }))
  expect((await POST()).status).toBe(204)
  expect(String(fetched.mock.calls[0][0])).toContain('/logout?scope=local')
  expect(signedIn()).toBe(false)
})

// The library then leaves the session in place, for whoever's next to find.
it('signs out even when the sign-in service is failing', async () => {
  signIn()
  answering(async () => new Response('{}', { status: 503 }))
  expect((await POST()).status).toBe(204)
  expect(signedIn()).toBe(false)
  expect(jar.get('theme')).toBe('dark')
})

it('or doesn’t answer, without waiting for it for long', async () => {
  vi.useFakeTimers()
  signIn(-60) // run out, so it's to be renewed first
  answering(() => new Promise(() => {}))
  const signingOut = POST()
  await vi.advanceTimersByTimeAsync(10_000)
  expect((await signingOut).status).toBe(204)
  expect(signedIn()).toBe(false)
})
