// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { argsOf, asked, fakeDb, type Query } from './fake-db'

vi.mock('server-only', () => ({}))
const db = vi.hoisted(() => ({ current: null as unknown as { client: unknown; queries: unknown[] } }))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => db.current.client }))

import { addToPantry, atHomeOf, copyPantryToRoom, isAnyToUseUp, listPantry, removeFromPantry, setPantryAmount } from '@/lib/data/pantry'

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

  it('is looked up for a recipe’s ingredients: the room’s for a room’s recipe, else yours', async () => {
    mine = [{ name: '西红柿', amount: '3个' }, { name: '盐', amount: null }]
    const ingredients = [{ name: '番茄，切块' }, { name: 'Jasmine rice' }, { name: '糖' }]
    expect([...await atHomeOf({ room_id: null, ingredients })]).toEqual([['番茄，切块', [expect.objectContaining({ name: '西红柿', amount: '3个' })]]])
    expect([...await atHomeOf({ room_id: 'room-1', ingredients })]).toEqual([['Jasmine rice', [expect.objectContaining({ name: 'Rice', amount: '2 kg' })]]])
  })

  it('may have something to choose a dish by', async () => {
    expect(await isAnyToUseUp('room-1')).toBe(true)
    expect(await isAnyToUseUp()).toBe(false)
    mine = [{ name: '盐', amount: null }, { name: '姜', amount: null }]
    expect(await isAnyToUseUp()).toBe(false)
  })

  // Neither is worth an error page.
  it('is taken as nothing for those when it can’t be told', async () => {
    db.current = fakeDb(() => ({ error: new Error('the database had a moment') }))
    expect(await atHomeOf({ room_id: null, ingredients: [{ name: '番茄' }] })).toEqual(new Map())
    expect(await isAnyToUseUp()).toBe(false)
    await expect(listPantry()).rejects.toThrow()
  })

  it('adds something, leaving it as it is if it’s there', async () => {
    await addToPantry('room-1', [{ name: ' Eggs ', amount: null }])
    await addToPantry(null, [{ name: 'Eggs', amount: null }])
    expect(upserts()).toEqual([
      ['room_pantry_items', [{ name: 'eggs', amount: null, room_id: 'room-1' }], { onConflict: 'room_id,name', ignoreDuplicates: true }],
      ['pantry_items', [{ name: 'eggs', amount: null }], { onConflict: 'user_id,name', ignoreDuplicates: true }],
    ])
  })

  it('adds several at once, noting those that come with an amount over what was noted', async () => {
    await addToPantry(null, [{ name: '鸡肉', amount: '500g' }, { name: '葱', amount: null }, { name: 'Milk', amount: '1 l' }, { name: '姜', amount: null }])
    expect(upserts()).toEqual([
      ['pantry_items', [{ name: '鸡肉', amount: '500g' }, { name: 'milk', amount: '1 l' }], { onConflict: 'user_id,name', ignoreDuplicates: false }],
      ['pantry_items', [{ name: '葱', amount: null }, { name: '姜', amount: null }], { onConflict: 'user_id,name', ignoreDuplicates: true }],
    ])
    await addToPantry(null, [])
    expect(upserts()).toHaveLength(2)
  })

  // The database refuses to change one row twice in one go.
  it('adds each once, as it was last said to be', async () => {
    await addToPantry(null, [{ name: 'eggs', amount: '6' }, { name: ' EGGS', amount: '12' }, { name: 'milk', amount: null }, { name: 'Milk', amount: null }])
    expect(upserts().map(([, rows]) => rows)).toEqual([[{ name: 'eggs', amount: '12' }], [{ name: 'milk', amount: null }]])
  })

  it('notes how much is left over what was noted before', async () => {
    await setPantryAmount('room-1', 'Eggs', ' 3 left ')
    await setPantryAmount(null, 'Eggs', '  ')
    expect(upserts()).toEqual([
      ['room_pantry_items', [{ name: 'eggs', amount: '3 left', room_id: 'room-1' }], { onConflict: 'room_id,name', ignoreDuplicates: false }],
      ['pantry_items', [{ name: 'eggs', amount: null }], { onConflict: 'user_id,name', ignoreDuplicates: false }],
    ])
  })

  it('takes something off the one list only, under each of its names', async () => {
    await removeFromPantry('room-1', [' Eggs', '鸡蛋'])
    await removeFromPantry(null, ['Eggs'])
    const [rooms, own] = queries()
    expect(rooms.on).toBe('room_pantry_items')
    expect(asked(rooms, 'eq', 'room_id', 'room-1') && asked(rooms, 'filter', 'name', 'in', '("eggs","鸡蛋")')).toBe(true)
    expect(own.on).toBe('pantry_items')
    expect(asked(own, 'eq', 'user_id', 'me') && asked(own, 'filter', 'name', 'in', '("eggs")')).toBe(true)
    await removeFromPantry('room-1', [])
    expect(queries()).toHaveLength(2)
  })

  it('takes off one with quotes in its name, too', async () => {
    await removeFromPantry('room-1', ['8" Tortillas, warm', 'a\\b'])
    expect(asked(queries()[0], 'filter', 'name', 'in', String.raw`("8\" tortillas, warm","a\\b")`)).toBe(true)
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

  // The room has rice: 米 is that, by another name.
  it('and leaves out what the room has under another name', async () => {
    mine = [{ name: '米', amount: '1 kg' }, { name: '米饭', amount: null }]
    await copyPantryToRoom('room-1')
    expect(upserts().map(([, rows]) => rows)).toEqual([[{ name: '米饭', amount: null, room_id: 'room-1' }]])
  })

  it('says when it couldn’t', async () => {
    db.current = fakeDb(() => ({ error: new Error('no such room') }))
    await expect(listPantry('room-1')).rejects.toThrow('no such room')
    await expect(addToPantry('room-1', [{ name: 'eggs', amount: null }])).rejects.toThrow('no such room')
    await expect(removeFromPantry('room-1', ['eggs'])).rejects.toThrow('no such room')
    await expect(removeFromPantry(null, ['eggs'])).rejects.toThrow('no such room')
  })
})
