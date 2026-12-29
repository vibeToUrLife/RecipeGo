// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ROOM = '22222222-2222-4222-8222-222222222222'
type Failure = { name?: string; status?: number }
const state: {
  user: { id: string } | null
  // Whether the browser has a session, and what comes of renewing and checking it.
  session: boolean
  renewing: Failure | null
  checking: Failure | null | 'never answers'
  member: boolean
  refresh: boolean
  asked: { table: string; filters: Record<string, unknown> }[]
} = { user: null, session: true, renewing: null, checking: null, member: false, refresh: false, asked: [] }

// Supabase as the proxy sees it: who's signed in (refreshing their session if
// told to), and whether they're in a room.
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, { cookies }: { cookies: { setAll: (c: unknown[]) => void } }) => ({
    auth: {
      getSession: async () => {
        if (state.refresh) cookies.setAll([{ name: 'sb-db-auth-token', value: 'refreshed', options: { path: '/' } }])
        // As the library does when it can't renew one, whatever the reason.
        if (state.renewing) cookies.setAll([{ name: 'sb-db-auth-token', value: '', options: { path: '/', maxAge: 0 } }])
        return { data: { session: state.session && !state.renewing ? {} : null }, error: state.renewing }
      },
      getUser: () => state.checking === 'never answers'
        ? new Promise(() => {})
        : Promise.resolve({ data: { user: state.checking ? null : state.user }, error: state.checking }),
    },
    from: (table: string) => {
      const filters: Record<string, unknown> = {}
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => ((filters[column] = value), query),
        maybeSingle: async () => {
          state.asked.push({ table, filters })
          return { data: state.member ? { room_id: filters.room_id } : null, error: null }
        },
      }
      return query
    },
  }),
}))

import { updateSession } from '@/utils/supabase/middleware'

const visit = (path: string, cookie = `last_collection=${ROOM}`) =>
  updateSession(new NextRequest(`http://localhost${path}`, { headers: { cookie } }))
const goesTo = (res: Response) => {
  const location = res.headers.get('location')
  return location && new URL(location).pathname + new URL(location).search
}

beforeEach(() => {
  state.user = { id: 'u1' }
  state.session = true
  state.renewing = null
  state.checking = null
  state.member = true
  state.refresh = false
  state.asked = []
})

describe('opening "/" in the room used last', () => {
  it('sends a fresh visit straight there, before any of the page is sent', async () => {
    const res = await visit('/')
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!).pathname).toBe(`/rooms/${ROOM}`)
    expect(state.asked).toEqual([{ table: 'room_members', filters: { room_id: ROOM, user_id: 'u1' } }])
  })

  it('takes a session refreshed on the way along with it', async () => {
    state.refresh = true
    const res = await visit('/')
    expect(res.status).toBe(307)
    expect(res.cookies.get('sb-db-auth-token')?.value).toBe('refreshed')
  })

  it('stays on "/" when asked for your own recipes, or with no room remembered', async () => {
    for (const [path, cookie] of [['/?home=1', `last_collection=${ROOM}`], ['/', 'last_collection=personal'], ['/', '']]) {
      const res = await visit(path, cookie)
      expect(res.headers.get('location')).toBeNull()
    }
    expect(state.asked).toHaveLength(0)
  })

  it('stays on "/" when no longer in that room', async () => {
    state.member = false
    expect((await visit('/')).headers.get('location')).toBeNull()
  })

  it('doesn’t ask the database about a cookie that isn’t a room’s id', async () => {
    expect((await visit('/', 'last_collection=../../etc')).headers.get('location')).toBeNull()
    expect(state.asked).toHaveLength(0)
  })

  it('leaves every other page alone', async () => {
    expect((await visit('/plan')).headers.get('location')).toBeNull()
    expect(state.asked).toHaveLength(0)
  })

  // A recipe's heart, pressed on the way to another page: Next.js hands it to "/".
  it('lets through what is to be saved there', async () => {
    const headers = { 'next-action': 'abc', 'x-action-forwarded': '1', cookie: `last_collection=${ROOM}` }
    const res = await updateSession(new NextRequest('http://localhost/', { method: 'POST', headers }))
    expect(res.status).toBe(200)
    expect(goesTo(res)).toBeNull()
  })
})

describe('signed out', () => {
  beforeEach(() => { state.session = false })

  it('goes to the login page, which has the page asked for to come back to', async () => {
    expect(goesTo(await visit('/plan?week=2026-07-06'))).toBe('/login?next=%2Fplan%3Fweek%3D2026-07-06')
    expect(goesTo(await visit('/'))).toBe('/login')
    expect(goesTo(await visit('/?launch'))).toBe('/login')
  })

  it('stays on the login page', async () => {
    expect(goesTo(await visit('/login?next=%2Fplan'))).toBeNull()
  })

  it('lets a link to set a new password through', async () => {
    expect(goesTo(await visit('/login/new-password'))).toBeNull()
  })

  it('has a session that ended elsewhere taken out of the browser on the way', async () => {
    state.renewing = { name: 'AuthApiError', status: 400 }
    const res = await visit('/plan')
    expect(goesTo(res)).toBe('/login?next=%2Fplan')
    expect(res.cookies.get('sb-db-auth-token')).toMatchObject({ value: '', maxAge: 0 })
  })

  // Sent to the login page, it was given that where it wanted an answer.
  it('tells a page still open that what it asked for failed, and why', async () => {
    const action = new NextRequest('http://localhost/plan', { method: 'POST', headers: { 'next-action': 'abc' } })
    for (const request of [action, new NextRequest('http://localhost/api/import-recipe', { method: 'POST' })]) {
      const res = await updateSession(request)
      expect(res.status).toBe(401)
      expect(res.headers.get('content-type')).toBe('text/plain') // to the letter, or Next won't pass it on
      expect(await res.text()).toBe('signed-out')
    }
  })

  it('has the link in a confirmation email work where it could only lead to "/"', async () => {
    expect(goesTo(await visit('/?code=c1'))).toBe('/auth/callback?code=c1')
    expect(goesTo(await visit('/?error=access_denied&error_code=otp_expired'))).toBe('/auth/callback?error=access_denied&error_code=otp_expired')
  })
})

describe('the login page while signed in', () => {
  it('goes on to the app', async () => {
    expect(goesTo(await visit('/login'))).toBe('/')
    expect(goesTo(await visit('/login?next=%2Fplan'))).toBe('/plan')
    expect(goesTo(await visit('/login?next=%2F%2Felse.where'))).toBe('/')
  })

  // Asked for in the app on the Home Screen, say, and opened in the browser.
  it('lets a link to set a new password through all the same', async () => {
    expect(goesTo(await visit('/login/new-password'))).toBeNull()
  })

  it('lets what the form there sends through', async () => {
    const res = await updateSession(new NextRequest('http://localhost/login', { method: 'POST', headers: { 'next-action': 'abc' } }))
    expect(res.status).toBe(200)
    expect(goesTo(res)).toBeNull()
  })
})

// It used to sign them out, and have the phone forget its notifications and the
// lists kept for offline with it.
describe('the sign-in service not answering', () => {
  const failures: [string, Failure][] = [
    ['down', { name: 'AuthRetryableFetchError', status: 503 }],
    ['out of reach', { name: 'AuthRetryableFetchError', status: 0 }],
    ['busy', { name: 'AuthApiError', status: 429 }],
  ]

  it.each(failures)('shows the page all the same while their session lasts: %s', async (_what, failure) => {
    state.checking = failure
    const res = await visit('/plan')
    expect(res.status).toBe(200)
    expect(goesTo(res)).toBeNull()
  })

  it.each(failures)('says to try again when it has run out, and keeps it for then: %s', async (_what, failure) => {
    state.renewing = failure
    const res = await visit('/plan')
    expect(res.status).toBe(503)
    expect(await res.text()).toContain('Try again')
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('doesn’t wait for it for ever', async () => {
    vi.useFakeTimers()
    state.checking = 'never answers'
    const res = visit('/plan')
    await vi.advanceTimersByTimeAsync(10_000)
    expect((await res).status).toBe(200)
    vi.useRealTimers()
  })
})
