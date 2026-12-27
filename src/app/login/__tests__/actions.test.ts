import { beforeEach, describe, expect, it, vi } from 'vitest'

const ROOM = '22222222-2222-4222-8222-222222222222'
const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), signUp: vi.fn() }))
const there = vi.hoisted(() => ({ last: undefined as string | undefined, member: true }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === 'last_collection' && there.last ? { value: there.last } : undefined) }),
  headers: async () => new Headers({ origin: 'https://recipego.test' }),
}))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url })
  },
}))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string, vars?: object) => (vars ? `${k} ${JSON.stringify(vars)}` : k) }))
vi.mock('@/utils/supabase/server', async () => {
  const { fakeDb } = await import('@/lib/data/__tests__/fake-db')
  return { createClient: async () => ({ ...fakeDb(() => ({ data: there.member ? { room_id: there.last } : null })).client, auth }) }
})

import { login, signup } from '@/app/login/actions'

const form = (over: Record<string, string> = {}) => {
  const data = new FormData()
  for (const [k, v] of Object.entries({ email: ' ana@example.com ', password: 'secret-1', next: '', ...over })) data.set(k, v)
  return data
}
const goesTo = (action: Promise<unknown>) => action.then((answer) => { throw new Error(`answered ${JSON.stringify(answer)}`) }, (e) => e.url)

beforeEach(() => {
  auth.signInWithPassword.mockReset().mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
  auth.signUp.mockReset().mockResolvedValue({ data: { user: { id: 'u1' }, session: {} }, error: null })
  there.last = undefined
  there.member = true
})

describe('logging in', () => {
  it('goes on to the page they’d asked for', async () => {
    there.last = ROOM
    expect(await goesTo(login(form({ next: '/plan?week=2026-07-06' })))).toBe('/plan?week=2026-07-06')
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'secret-1' })
  })

  it('but never to another site', async () => {
    expect(await goesTo(login(form({ next: '//else.where' })))).toBe('/')
  })

  // "/" would have the browser show the room's page as if it were your own
  // recipes, with links to those.
  it('else to the room used last, by its own address', async () => {
    there.last = ROOM
    expect(await goesTo(login(form()))).toBe(`/rooms/${ROOM}`)
  })

  it('or to their own recipes, when they aren’t in that room', async () => {
    there.last = ROOM
    there.member = false
    expect(await goesTo(login(form()))).toBe('/')
  })

  it.each([
    [{ code: 'invalid_credentials', status: 400 }, 'login.badCredentials'],
    [{ code: 'email_not_confirmed', status: 400 }, 'login.notConfirmed'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'login.tooMany'],
    [{ code: 'unexpected_failure', status: 500, message: 'Database error querying schema' }, 'login.failed'],
  ])('says what was wrong in the app’s own words: %j', async (error, said) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    auth.signInWithPassword.mockResolvedValue({ data: { user: null }, error })
    expect(await login(form())).toEqual({ error: said })
  })
})

describe('signing up', () => {
  it('goes on into the app when there’s nothing to confirm', async () => {
    expect(await goesTo(signup(form({ next: '/rooms' })))).toBe('/rooms')
  })

  it('says to open the link in the email, which signs them in here', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: 'u1' }, session: null }, error: null })
    expect(await signup(form())).toEqual({ message: 'login.checkEmail {"email":"ana@example.com"}' })
    expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ options: { emailRedirectTo: 'https://recipego.test/auth/callback' } }))
  })

  it.each([
    [{ code: 'user_already_exists', status: 422 }, 'login.exists'],
    [{ code: 'weak_password', status: 422 }, 'login.weakPassword'],
    [{ code: 'email_address_invalid', status: 400 }, 'login.badEmail'],
  ])('says what was wrong: %j', async (error, said) => {
    auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error })
    expect(await signup(form())).toEqual({ error: said })
  })
})
