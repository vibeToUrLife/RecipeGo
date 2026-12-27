import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The real Supabase client builds the address Google sign-in goes to; only the
// request it reads (cookies, the origin) and Next's redirect are stood in for.
const jar = new Map<string, string>()
const kept = vi.fn()
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: object) => { jar.set(name, value); kept(name, value, options) },
  }),
  headers: async () => new Headers({ origin: 'https://recipego.test' }),
}))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url })
  },
}))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string) => k }))

import { signInWithGoogle } from '@/app/login/oauth'

const form = (next = '') => {
  const data = new FormData()
  data.set('next', next)
  return data
}
async function whereTo(next?: string): Promise<URL> {
  try {
    await signInWithGoogle(form(next))
  } catch (e) {
    return new URL((e as { url: string }).url)
  }
  throw new Error('signInWithGoogle did not redirect')
}

beforeEach(() => {
  jar.clear()
  kept.mockClear()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
})
afterEach(() => vi.unstubAllEnvs())

describe('signInWithGoogle', () => {
  it('has Google show its list of accounts, so someone who picked the wrong one can pick another', async () => {
    const url = await whereTo()
    expect(url.origin + url.pathname).toBe('https://db.example.supabase.co/auth/v1/authorize')
    expect(url.searchParams.get('provider')).toBe('google')
    expect(url.searchParams.get('prompt')).toBe('select_account')
  })

  it('still comes back to this site’s sign-in callback', async () => {
    const url = await whereTo()
    expect(url.searchParams.get('redirect_to')).toBe('https://recipego.test/auth/callback')
  })

  // redirect_to has to be, to the letter, one of the addresses Supabase has
  // been given, so the page to go on to can't travel in it.
  it('keeps the page to go on to here meanwhile, the address it comes back to unchanged', async () => {
    const url = await whereTo('/plan?week=2026-07-06')
    expect(url.searchParams.get('redirect_to')).toBe('https://recipego.test/auth/callback')
    expect(kept).toHaveBeenCalledWith('after_google', '/plan?week=2026-07-06', expect.objectContaining({ path: '/auth/callback', httpOnly: true }))
  })

  it('keeps nothing that isn’t a page of this app', async () => {
    await whereTo('https://else.where')
    expect(jar.has('after_google')).toBe(false)
  })
})
