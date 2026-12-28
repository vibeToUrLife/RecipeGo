// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { argsOf, asked, fakeDb, type Query } from './fake-db'

vi.mock('server-only', () => ({}))
const db = vi.hoisted(() => ({ current: null as unknown as { client: unknown; queries: unknown[] } }))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => db.current.client }))

import { addPantryItem, copyPantryToRoom, listPantry, removePantryItem, setPantryAmount } from '@/lib/data/pantry'

const queries = () => db.current.queries as Query[]
// What was asked of each table, in order: [table, method, its arguments].
const upserts = () => queries().filter((q) => argsOf(q, 'upsert')).map((q) => [q.on, ...argsOf(q, 'upsert')!])
let mine: { name: string; amount: string | null }[]

beforeEach(() => {
  mine = []
  db.current = fakeDb((q) => ({ data: q.on === 'pantry_items' ? mine : [{ name: 'rice', amount: '2 kg' }] }))
})

describe('what there is at home', () => {
  it('is a room’s own list, or yours', async () => {
    mine = [{ name: 'tea', amount: null }]
    expect(await listPantry('room-1')).toEqual([{ name: 'rice', amount: '2 kg' }])
    expect(queries().map((q) => q.on)).toEqual(['room_pantry_items'])
    expect(asked(queries()[0], 'eq', 'room_id', 'room-1')).toBe(true)
    expect(await listPantry()).toEqual([{ name: 'tea', amount: null }])
  })

  it('adds something, leaving it as it is if it’s there', async () => {
    await addPantryItem('room-1', ' Eggs ')
    await addPantryItem(null, 'Eggs')
    expect(upserts()).toEqual([
      ['room_pantry_items', [{ name: 'eggs', amount: null, room_id: 'room-1' }], { onConflict: 'room_id,name', ignoreDuplicates: true }],
      ['pantry_items', [{ name: 'eggs', amount: null }], { onConflict: 'user_id,name', ignoreDuplicates: true }],
    ])
  })

  it('notes how much is left over what was noted before', async () => {
    await setPantryAmount('room-1', 'Eggs', ' 3 left ')
    await setPantryAmount(null, 'Eggs', '  ')
    expect(upserts()).toEqual([
      ['room_pantry_items', [{ name: 'eggs', amount: '3 left', room_id: 'room-1' }], { onConflict: 'room_id,name', ignoreDuplicates: false }],
      ['pantry_items', [{ name: 'eggs', amount: null }], { onConflict: 'user_id,name', ignoreDuplicates: false }],
    ])
  })

  it('takes something off the one list only', async () => {
    await removePantryItem('room-1', ' Eggs')
    await removePantryItem(null, 'Eggs')
    const [rooms, own] = queries()
    expect(rooms.on).toBe('room_pantry_items')
    expect(asked(rooms, 'eq', 'room_id', 'room-1') && asked(rooms, 'eq', 'name', 'eggs')).toBe(true)
    expect(own.on).toBe('pantry_items')
    expect(asked(own, 'eq', 'user_id', 'me') && asked(own, 'eq', 'name', 'eggs')).toBe(true)
  })

  it('puts what you have yourself in with the room’s, whose own stays', async () => {
    mine = [{ name: 'tea', amount: null }, { name: 'eggs', amount: '3' }]
    await copyPantryToRoom('room-1')
    expect(upserts()).toEqual([
      ['room_pantry_items', [{ name: 'tea', amount: null, room_id: 'room-1' }, { name: 'eggs', amount: '3', room_id: 'room-1' }],
        { onConflict: 'room_id,name', ignoreDuplicates: true }],
    ])
    mine = []
    await copyPantryToRoom('room-1')
    expect(upserts()).toHaveLength(1)
  })

  it('says when it couldn’t', async () => {
    db.current = fakeDb(() => ({ error: new Error('no such room') }))
    await expect(listPantry('room-1')).rejects.toThrow('no such room')
    await expect(addPantryItem('room-1', 'eggs')).rejects.toThrow('no such room')
    await expect(removePantryItem('room-1', 'eggs')).rejects.toThrow('no such room')
    await expect(removePantryItem(null, 'eggs')).rejects.toThrow('no such room')
  })
})
