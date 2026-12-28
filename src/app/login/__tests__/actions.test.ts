import { beforeEach, describe, expect, it, vi } from 'vitest'

const ROOM = '22222222-2222-4222-8222-222222222222'
const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), signUp: vi.fn() }))
// Supabase with nobody signed in, as the links in emails are dealt with.
const link = vi.hoisted(() => ({ resetPasswordForEmail: vi.fn(), setSession: vi.fn(), updateUser: vi.fn(), signOut: vi.fn() }))
const there = vi.hoisted(() => ({ last: undefined as string | undefined, member: true }))
const kept = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === 'last_collection' && there.last ? { value: there.last } : undefined), set: kept }),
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

vi.mock('@/utils/supabase/without-session', () => ({ withoutSession: () => ({ auth: link }) }))

import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js'
import { forgotPassword, login, setNewPassword, signup } from '@/app/login/actions'

const form = (over: Record<string, string> = {}) => {
  const data = new FormData()
  for (const [k, v] of Object.entries({ email: ' ana@example.com ', password: 'secret-1', next: '', ...over })) data.set(k, v)
  return data
}
const goesTo = (action: Promise<unknown>) => action.then((answer) => { throw new Error(`answered ${JSON.stringify(answer)}`) }, (e) => e.url)

beforeEach(() => {
  auth.signInWithPassword.mockReset().mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
  auth.signUp.mockReset().mockResolvedValue({ data: { user: { id: 'u1' }, session: {} }, error: null })
  for (const fn of Object.values(link)) fn.mockReset().mockResolvedValue({ data: {}, error: null })
  link.updateUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'ana@example.com' } }, error: null })
  there.last = undefined
  there.member = true
  kept.mockReset()
})

// What Supabase answers when its mail can't get to someone, by the letter.
const cantMail: [object, string][] = [
  [{ code: 'email_address_not_authorized', status: 400, message: 'Email address "ana@example.com" cannot be used as it is not authorized' }, 'login.cantMail'],
  [{ code: 'over_email_send_rate_limit', status: 429, message: 'For security purposes, you can only request this after 59 seconds.' }, 'login.justSent {"n":59}'],
  [{ code: 'over_email_send_rate_limit', status: 429, message: 'For security purposes, you can only request this after 0 seconds.' }, 'login.justSent {"n":1}'],
  [{ code: 'over_email_send_rate_limit', status: 429, message: 'email rate limit exceeded' }, 'login.mailLimit'],
  [{ status: 500, message: '{}' }, 'login.mailDown'], // the mail server's down, or set up wrongly
  [{ status: 504, message: '{}' }, 'login.mailDown'], // it never answers: the wrong port, say
  [{ status: 503, message: '{}' }, 'login.failed'],
]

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
    expect(kept).not.toHaveBeenCalled()
  })

  it('keeps the page they’d asked for until they’ve opened it', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: 'u1' }, session: null }, error: null })
    await signup(form({ next: '/plan' }))
    expect(kept).toHaveBeenCalledWith('come_back', '/plan', expect.objectContaining({ path: '/auth/callback', maxAge: 3600, httpOnly: true }))
    expect(auth.signUp.mock.calls[0][0].options.data).toBeUndefined()
  })

  // The link in the email may be opened in another browser, which kept nothing.
  it('has the database keep the room they were on their way to', async () => {
    await goesTo(signup(form({ next: `/join/${ROOM}` })))
    expect(auth.signUp.mock.calls[0][0].options.data).toEqual({ room_link: ROOM })
  })

  it.each([
    [{ code: 'user_already_exists', status: 422 }, 'login.exists'],
    [{ code: 'weak_password', status: 422 }, 'login.weakPassword'],
    [{ code: 'email_address_invalid', status: 400 }, 'login.badEmail'],
    ...cantMail,
  ])('says what was wrong: %j', async (error, said) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error })
    expect(await signup(form())).toEqual({ error: said })
  })

  // Supabase answers as if it had made them one, and sends nothing.
  it('says there’s an account already where Supabase keeps that to itself', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: 'made-up', identities: [] }, session: null }, error: null })
    expect(await signup(form())).toEqual({ error: 'login.exists' })
  })
})

describe('forgetting the password', () => {
  it('sends a link that isn’t tied to this browser', async () => {
    expect(await forgotPassword(form({ password: '' }))).toEqual({ message: 'login.resetSent {"email":"ana@example.com"}' })
    expect(link.resetPasswordForEmail).toHaveBeenCalledWith('ana@example.com', { redirectTo: 'https://recipego.test/auth/callback' })
  })

  it('asks for the email first', async () => {
    expect(await forgotPassword(form({ email: ' ' }))).toEqual({ error: 'login.emailFirst' })
    expect(link.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it.each(cantMail)('says what was wrong: %j', async (error, said) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    link.resetPasswordForEmail.mockResolvedValue({ data: null, error })
    expect(await forgotPassword(form())).toEqual({ error: said })
  })
})

describe('setting a new password', () => {
  const keys = { access: 'a1', refresh: 'r1' }

  it('sets it for whoever the link was sent to, and logs them in here with it', async () => {
    there.last = ROOM
    expect(await setNewPassword(keys, 'secret-2')).toEqual({ home: `/rooms/${ROOM}` })
    expect(link.setSession).toHaveBeenCalledWith({ access_token: 'a1', refresh_token: 'r1' })
    expect(link.updateUser).toHaveBeenCalledWith({ password: 'secret-2' })
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'secret-2' })
  })

  it('leaves the link no use to anyone who comes across it', async () => {
    await setNewPassword(keys, 'secret-2')
    expect(link.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('sends them to log in themselves when that part fails', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { user: null }, error: { status: 429 } })
    expect(await setNewPassword(keys, 'secret-2')).toEqual({ home: '/login?notice=password-set' })
  })

  it('says so when the link is no good any more, and sets nothing', async () => {
    link.setSession.mockResolvedValue({ data: {}, error: new AuthApiError('Session not found', 403, 'session_not_found') })
    expect(await setNewPassword(keys, 'secret-2')).toEqual({ error: 'newPassword.expired' })
    expect(link.updateUser).not.toHaveBeenCalled()
  })

  it('doesn’t blame the link when there was no answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    link.setSession.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('fetch failed', 0) })
    expect(await setNewPassword(keys, 'secret-2')).toEqual({ error: 'login.failed' })
  })

  it.each([
    [{ code: 'same_password', status: 422 }, 'newPassword.same'],
    [{ code: 'weak_password', status: 422 }, 'login.weakPassword'],
  ])('says what’s wrong with the password, and doesn’t sign anyone in: %j', async (error, said) => {
    link.updateUser.mockResolvedValue({ data: { user: null }, error })
    expect(await setNewPassword(keys, 'secret-1')).toEqual({ error: said })
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })
})
