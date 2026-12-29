// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { argsOf, asked, fakeDb, type Query } from './fake-db'

vi.mock('server-only', () => ({}))
const db = vi.hoisted(() => ({ current: null as unknown as { client: unknown; queries: unknown[] } }))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => db.current.client }))
vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn() }))

import { getRecipe } from '@/lib/data/recipes'
import {
  addRecipeToList, addShoppingItem, additionsFor, completeShopping, getShoppingList, setItemChecked, setItemName, setItemQuantity,
} from '@/lib/data/shopping'
import type { RecipeWithChildren } from '@/lib/db-types'

// What's on the list, as asked for before adding; and what the database was
// then told to add.
let onList: { name: string; unit: string | null; total_quantity: number | null; is_food: boolean }[]
let failing: string | null
const queries = () => db.current.queries as Query[]
const calls = (name: string) => queries().filter((q) => q.on === name).map((q) => argsOf(q, 'rpc')![0] as Record<string, unknown>)
const added = () => calls('add_to_shopping_list')

beforeEach(() => {
  onList = []
  failing = null
  db.current = fakeDb((q) => {
    if (q.on === failing) return { error: new Error('the database had a moment') }
    if (q.on === 'shopping_list_items') return { data: onList }
    if (q.on === 'complete_shopping') return { data: 2 }
  })
})

const recipe = (over: Partial<RecipeWithChildren> = {}) => ({
  id: 'r1', title: 'Mapo tofu', servings: 2, room_id: null,
  ingredients: [
    { name: 'tofu', quantity: 300, unit: 'g', category: 'Produce' },
    { name: 'salt', quantity: null, unit: null, category: 'Spices' },
  ],
  ...over,
}) as RecipeWithChildren

describe('reading the list', () => {
  const kept = (rows: { name: string; category: string; is_food?: boolean }[]) => {
    db.current = fakeDb(() => ({ data: rows.map((r, i) => ({ id: `i${i}`, is_food: true, checked: false, ...r })) }))
  }

  // What's kept with an item is the aisle the rules of the day put it in: under
  // earlier ones eggplant was eggs, and anything in Chinese was in no aisle.
  it('files what’s been on it for a while by today’s rules', async () => {
    kept([
      { name: 'eggplant', category: 'Dairy & Eggs' }, { name: '酱油', category: 'Other' }, { name: '番茄', category: 'Other' },
      { name: 'eggs', category: 'Dairy & Eggs' },
    ])
    expect((await getShoppingList()).map((r) => [r.name, r.category])).toEqual([
      ['eggplant', 'Produce'], ['番茄', 'Produce'], ['eggs', 'Dairy & Eggs'], ['酱油', 'Pantry'],
    ])
  })

  it('keeps household things out of the aisles, whatever they’re named', async () => {
    kept([{ name: 'egg carton', category: 'Other', is_food: false }, { name: 'eggs', category: 'Other' }])
    expect((await getShoppingList('room-1')).map((r) => [r.name, r.category])).toEqual([['eggs', 'Dairy & Eggs'], ['egg carton', 'Other']])
    expect(asked(queries()[0], 'eq', 'room_id', 'room-1')).toBe(true)
  })
})

describe('adding a recipe to the list', () => {
  it('sends what it takes, scaled, in one go, and touches nothing else', async () => {
    vi.mocked(getRecipe).mockResolvedValue(recipe())
    expect(await addRecipeToList('r1', 4)).toEqual({ roomId: null, title: 'Mapo tofu' })
    expect(added()).toEqual([{
      p_room: null,
      p_items: [
        { name: 'tofu', quantity: 600, unit: 'g', category: 'Produce', is_food: true, source_recipe_ids: ['r1'] },
        { name: 'salt', quantity: null, unit: null, category: 'Spices', is_food: true, source_recipe_ids: ['r1'] },
      ],
    }])
    // It used to delete every food item and put them all back.
    expect(queries().filter((q) => q.on === 'shopping_list_items')).toHaveLength(1)
    expect(asked(queries()[0], 'eq', 'checked', false)).toBe(true)
    expect(asked(queries()[0], 'is', 'room_id', null)).toBe(true)
  })

  it('puts a room’s recipe on the room’s list', async () => {
    vi.mocked(getRecipe).mockResolvedValue(recipe({ room_id: 'room-1' }))
    expect(await addRecipeToList('r1', 2)).toEqual({ roomId: 'room-1', title: 'Mapo tofu' })
    expect(asked(queries()[0], 'eq', 'room_id', 'room-1')).toBe(true)
    expect(added()[0].p_room).toBe('room-1')
  })

  it('says when the recipe isn’t there any more, adding nothing', async () => {
    vi.mocked(getRecipe).mockResolvedValue(null)
    expect(await addRecipeToList('r1', 2)).toBeNull()
    expect(added()).toEqual([])
  })

  // Read as "the list is empty", a failed read once had the list replaced.
  it('adds nothing when the list can’t be read', async () => {
    vi.mocked(getRecipe).mockResolvedValue(recipe())
    failing = 'shopping_list_items'
    await expect(addRecipeToList('r1', 2)).rejects.toThrow('the database had a moment')
    expect(added()).toEqual([])
  })

  it('reports it when it can’t be added', async () => {
    vi.mocked(getRecipe).mockResolvedValue(recipe())
    failing = 'add_to_shopping_list'
    await expect(addRecipeToList('r1', 2)).rejects.toThrow('the database had a moment')
  })
})

describe('adding an item by hand', () => {
  const add = (over: Partial<Parameters<typeof addShoppingItem>[0]> = {}) =>
    addShoppingItem({ name: ' olive oil ', isFood: true, quantity: 30, unit: 'ml', roomId: null, ...over })
  const item = () => (added()[0].p_items as Record<string, unknown>[])[0]

  it('is in the unit the list has it in, for the two to add up', async () => {
    onList = [{ name: 'Olive Oil', unit: 'tbsp', total_quantity: 2, is_food: true }]
    await add()
    expect(item()).toMatchObject({ name: 'olive oil', unit: 'tbsp', category: 'Pantry' })
    expect(item().quantity).toBeCloseTo(2.03, 2)
  })

  it.each([
    ['of another kind', { name: 'olive oil', unit: 'tbsp', total_quantity: 2, is_food: false }],
    ['with no amount to add to', { name: 'olive oil', unit: 'tbsp', total_quantity: null, is_food: true }],
    ['measured another way', { name: 'olive oil', unit: 'g', total_quantity: 2, is_food: true }],
  ])('keeps its own unit beside one %s', async (_what, there) => {
    onList = [there]
    await add()
    expect(item()).toMatchObject({ quantity: 30, unit: 'ml' })
  })

  it('goes on under the id the page gave it', async () => {
    await add({ id: 'an-id' })
    expect(item().id).toBe('an-id')
  })

  it('goes with the household things, in no aisle, when it isn’t food', async () => {
    await add({ name: 'olive oil soap', isFood: false, quantity: null, unit: null })
    expect(item()).toMatchObject({ name: 'olive oil soap', category: 'Other', is_food: false })
  })
})

describe('what several meals take', () => {
  it('adds up the same ingredient across them, each scaled to its meal', () => {
    const tofu = recipe()
    expect(additionsFor([{ recipe: tofu, servings: 2 }, { recipe: { ...tofu, id: 'r2' }, servings: 4 }])).toContainEqual(
      { name: 'tofu', quantity: 900, unit: 'g', isFood: true, category: 'Produce', recipeIds: ['r1', 'r2'] })
  })

  // It used to round each before adding them up: three thirds made 0.99.
  it('rounds only what they come to', () => {
    const soup = { id: 'r1', servings: 3, ingredients: [{ name: 'onion', quantity: 1, unit: null }, { name: 'stock', quantity: 0.5, unit: 'l' as const }] }
    const days = (n: number) => additionsFor(Array.from({ length: n }, () => ({ recipe: soup, servings: 1 }))).map((a) => a.quantity)
    expect(days(3)).toEqual([1, 0.5])
    expect(days(2)).toEqual([0.67, 0.33])
  })
})

describe('finishing the shop', () => {
  it('names the items it’s finishing, and the foods among them, each once', async () => {
    db.current = fakeDb((q) => (q.on === 'complete_shopping' ? { data: 3 } : {
      data: [
        { id: 'a', name: 'Tofu', is_food: true }, { id: 'b', name: ' tofu', is_food: true }, { id: 'c', name: 'bin bags', is_food: false },
      ],
    }))
    expect(await completeShopping('room-1')).toEqual({ saved: 1, cleared: 3 })
    expect(calls('complete_shopping')).toEqual([{ p_items: ['a', 'b', 'c'], p_foods: ['tofu'], p_room: 'room-1' }])
  })

  it('files the food where the list belongs: the room’s ingredients, or your own', async () => {
    await completeShopping('room-1')
    await completeShopping()
    expect(calls('complete_shopping').map((c) => c.p_room)).toEqual(['room-1', null])
  })
})

describe('changing an item', () => {
  const answering = (rows: unknown[]) => { db.current = fakeDb((q) => ({ data: argsOf(q, 'maybeSingle') ? rows[0] ?? null : rows })) }

  it.each([
    ['ticking it', () => setItemChecked('a', true)],
    ['its amount', () => setItemQuantity('a', 3)],
    ['its name', () => setItemName('a', 'tofu')],
  ])('says whether it was still there: %s', async (_what, change) => {
    answering([{ id: 'a', is_food: true }])
    expect(await change()).toBe(true)
    answering([])
    expect(await change()).toBe(false)
  })
})
