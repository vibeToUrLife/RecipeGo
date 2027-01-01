import { describe, it, expect, vi, beforeEach } from 'vitest'

const holder = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  session: null as { access_token: string } | null,
  single: { data: { week_starts_on: 0 } as { week_starts_on: number } | null, error: null as unknown },
}))
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: holder.user } }), getSession: async () => ({ data: { session: holder.session } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => holder.single }) }) }),
  }),
}))
import { getMyId, getWeekStartsOn } from '@/lib/data/profile'

beforeEach(() => {
  holder.user = { id: 'u1' }
  holder.single = { data: { week_starts_on: 0 }, error: null }
})

// With no answer from the sign-in service, what they'd been typing was kept as
// nobody's, and what they'd begun before wasn't found.
it('getMyId says whose page it is without asking anyone', async () => {
  holder.user = null
  const told = Buffer.from(JSON.stringify({ sub: 'u1', name: '阿明~?' })).toString('base64url')
  holder.session = { access_token: `head.${told}.signed` }
  expect(await getMyId()).toBe('u1')
  holder.session = null
  expect(await getMyId()).toBe('')
})

describe('getWeekStartsOn', () => {
  it('returns the stored preference', async () => {
    holder.single = { data: { week_starts_on: 0 }, error: null }
    expect(await getWeekStartsOn()).toBe(0)
  })
  it('defaults to 1 when not signed in', async () => {
    holder.user = null
    expect(await getWeekStartsOn()).toBe(1)
  })
  it('defaults to 1 on a query error (e.g. column missing pre-migration)', async () => {
    holder.single = { data: null, error: { message: 'column does not exist' } }
    expect(await getWeekStartsOn()).toBe(1)
  })
  it('defaults to 1 for an out-of-range value', async () => {
    holder.single = { data: { week_starts_on: 9 }, error: null }
    expect(await getWeekStartsOn()).toBe(1)
  })
})
