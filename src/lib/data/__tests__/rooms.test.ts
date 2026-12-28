import { beforeEach, describe, expect, it, vi } from 'vitest'
import { argsOf, asked, fakeDb, type Query } from './fake-db'

vi.mock('server-only', () => ({}))
let db: ReturnType<typeof fakeDb>
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => db.client }))

import { acceptInvite, getRoomLink, joinByLink, listMyPendingInvites, renewRoomLink, roomOfLink, stopRoomLink } from '@/lib/data/rooms'

const answers = (answer: (q: Query) => { data?: unknown; error?: unknown } | undefined) => { db = fakeDb(answer) }
const refused = { message: 'invite not found or already handled', code: 'P0001' }
beforeEach(() => answers(() => undefined))

describe('invites', () => {
  it('are none when there’s nothing to tell', async () => {
    expect(await listMyPendingInvites()).toEqual([])
  })

  it('answer with the room, to go there', async () => {
    answers((q) => (q.on === 'room_invites' && asked(q, 'eq', 'id', 'i1') ? { data: { room_id: 'r1' } } : undefined))
    expect(await acceptInvite('i1')).toBe('r1')
    expect(argsOf(db.queries[0], 'rpc')).toEqual([{ p_invite: 'i1' }])
  })

  it('don’t, when they’re refused', async () => {
    answers((q) => (q.on === 'accept_room_invite' ? { error: refused } : undefined))
    await expect(acceptInvite('i1')).rejects.toMatchObject(refused)
    expect(db.queries).toHaveLength(1)
  })
})

describe('a room’s link', () => {
  it('is the one that still works, if there is one', async () => {
    const link = { token: 't1', expires_at: '2099-01-01T00:00:00Z' }
    answers(() => ({ data: link }))
    expect(await getRoomLink('r1')).toEqual(link)
    const [q] = db.queries
    expect(q.on).toBe('room_links')
    expect(asked(q, 'eq', 'room_id', 'r1')).toBe(true)
    const [column, now] = argsOf(q, 'gt') as [string, string]
    expect(column).toBe('expires_at')
    expect(Math.abs(Date.parse(now) - Date.now())).toBeLessThan(5000)
  })

  it('is made, looked up and used by the database’s own functions', async () => {
    answers((q) => ({ data: { room_link: 't1', room_of_link: { room_id: 'r1', room_name: 'Home', owner_name: null, joined: false }, join_by_link: 'r1' }[q.on] }))
    expect(await renewRoomLink('r1')).toBe('t1')
    expect(await roomOfLink('t1')).toMatchObject({ room_name: 'Home', joined: false })
    expect(await joinByLink('t1')).toBe('r1')
    expect(db.queries.map((q) => argsOf(q, 'rpc'))).toEqual([[{ p_room: 'r1' }], [{ p_token: 't1' }], [{ p_token: 't1' }]])
  })

  it('is stopped in that room alone', async () => {
    await stopRoomLink('r1')
    expect(asked(db.queries[0], 'delete')).toBe(true)
    expect(asked(db.queries[0], 'eq', 'room_id', 'r1')).toBe(true)
  })

  it.each([getRoomLink, renewRoomLink, stopRoomLink, roomOfLink, joinByLink])('%o reports what goes wrong', async (ask) => {
    answers(() => ({ error: refused }))
    await expect(ask('x')).rejects.toMatchObject(refused)
  })
})
