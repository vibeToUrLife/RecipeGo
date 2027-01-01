// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { argsOf, asked, fakeDb, type Query } from './fake-db'

vi.mock('server-only', () => ({}))
const db = vi.hoisted(() => ({ current: null as unknown as { client: unknown; queries: unknown[] } }))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => db.current.client }))
vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn() }))

import { getRecipe } from '@/lib/data/recipes'
import {
  addMissingToList, addRecipeToList, addShoppingItem, additionsFor, completeShopping, getShoppingList, listedFor, setItemChecked, setItemName, setItemQuantity, stepItemQuantity,
} from '@/lib/data/shopping'
import type { RecipeWithChildren } from '@/lib/db-types'

// What's on the list, as asked for before adding; and what the database was
// then told to add.
let onList: { id?: string; name: string; unit: string | null; total_quantity: number | null; is_food: boolean; checked?: boolean; source_recipe_ids?: string[] }[]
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

describe('adding what’s missing of a recipe', () => {
  const stew = () => recipe({
    title: '红烧鸡', room_id: 'room-1',
    ingredients: [
      { name: '鸡腿肉，切块', quantity: 500, unit: 'g', category: 'Other' },
      { name: '葱、姜、蒜', quantity: 3, unit: null, category: 'Other' },
      { name: '黄油或牛奶', quantity: 20, unit: 'g', category: 'Other' },
      { name: '生抽', quantity: 2, unit: 'tbsp', category: 'Other' },
    ] as RecipeWithChildren['ingredients'],
  })
  const put = () => (added()[0]?.p_items as { name: string; quantity: number | null; unit: string | null }[] | undefined)?.map((i) => [i.name, i.quantity, i.unit].filter((x) => x !== null).join(' '))

  it('is those the page says are, each as the recipe has it, on the recipe’s list', async () => {
    vi.mocked(getRecipe).mockResolvedValue(stew())
    expect(await addMissingToList('r1', ['chicken/leg', 'butter|milk'])).toEqual({ roomId: 'room-1', title: '红烧鸡', added: 2 })
    expect(put()).toEqual(['鸡腿肉，切块 500 g', '黄油或牛奶 20 g'])
    expect(added()[0].p_room).toBe('room-1')
    expect(added()[0].p_items).toContainEqual(expect.objectContaining({ category: 'Meat & Seafood', source_recipe_ids: ['r1'] }))
  })

  // Three of what, isn't said.
  it('is only those of several in one name, with no amount', async () => {
    vi.mocked(getRecipe).mockResolvedValue(stew())
    expect(await addMissingToList('r1', ['ginger', 'garlic'])).toMatchObject({ added: 2 })
    expect(put()).toEqual(['姜', '蒜'])
  })

  // The 葱 there's a bunch of and that of 葱、姜、蒜 are one thing to buy.
  it('has one it names twice once, with the amount', async () => {
    const twice = stew()
    twice.ingredients.push({ ...twice.ingredients[0], name: '姜 一大块', quantity: 50, unit: 'g' })
    vi.mocked(getRecipe).mockResolvedValue(twice)
    expect(await addMissingToList('r1', ['spring onion', 'ginger', 'garlic'])).toMatchObject({ added: 3 })
    expect(put()).toEqual(['姜 一大块 50 g', '葱', '蒜'])
  })

  it('leaves out what every kitchen has, what isn’t in it, and what’s on the list for it already, ticked or not', async () => {
    vi.mocked(getRecipe).mockResolvedValue(stew())
    onList = [
      { name: 'Chicken thighs', unit: 'g', total_quantity: 500, is_food: true, source_recipe_ids: ['r2', 'r1'] },
      { name: '蒜', unit: null, total_quantity: null, is_food: true, source_recipe_ids: ['r2'] },
    ]
    expect(await addMissingToList('r1', ['soy sauce', 'durian', 'butter', 'chicken/leg', 'garlic'])).toMatchObject({ added: 1 })
    expect(put()).toEqual(['蒜'])
    expect(asked(queries()[0], 'eq', 'is_food', true) && asked(queries()[0], 'eq', 'room_id', 'room-1')).toBe(true)
    expect(argsOf(queries()[0], 'eq')).not.toContain('checked')
  })

  // Not a second line that says only 葱, below the one that says how much.
  it('with no amount goes with what’s on the list of it, whatever it’s called there, unless that’s ticked', async () => {
    vi.mocked(getRecipe).mockResolvedValue(stew())
    onList = [
      { name: '香葱', unit: 'piece', total_quantity: 2, is_food: true, source_recipe_ids: [] },
      { name: '老姜', unit: 'g', total_quantity: 50, is_food: true, checked: true, source_recipe_ids: ['r2'] },
      { name: '蒜或葱', unit: null, total_quantity: null, is_food: true, source_recipe_ids: ['r2'] },
      { name: '鸡腿', unit: 'piece', total_quantity: 4, is_food: true, source_recipe_ids: ['r2'] },
    ]
    expect(await addMissingToList('r1', ['spring onion', 'ginger', 'garlic', 'chicken/leg'])).toMatchObject({ added: 4 })
    expect(put()).toEqual(['姜', '香葱 piece', '蒜', '鸡腿肉，切块 500 g'])
  })

  it('and the names of its parts', async () => {
    const parts = stew()
    parts.ingredients.unshift({ ...parts.ingredients[0], name: '葱油：', quantity: null, unit: null }, { ...parts.ingredients[0], name: 'For the chicken', quantity: null, unit: null })
    vi.mocked(getRecipe).mockResolvedValue(parts)
    await addMissingToList('r1', ['spring onion', 'chicken/leg'])
    expect(put()).toEqual(['葱', '鸡腿肉，切块 500 g'])
  })

  it('may be nothing', async () => {
    vi.mocked(getRecipe).mockResolvedValue(stew())
    expect(await addMissingToList('r1', ['durian'])).toMatchObject({ added: 0 })
    expect(added()).toEqual([])
  })

  it('says when the recipe isn’t there any more, and adds nothing when the list can’t be read', async () => {
    vi.mocked(getRecipe).mockResolvedValue(null)
    expect(await addMissingToList('r1', ['garlic'])).toBeNull()
    vi.mocked(getRecipe).mockResolvedValue(stew())
    failing = 'shopping_list_items'
    await expect(addMissingToList('r1', ['garlic'])).rejects.toThrow('the database had a moment')
    expect(added()).toEqual([])
  })
})

describe('what’s on the list for each recipe', () => {
  it('is the foods, by what they are, ticked or not', async () => {
    onList = [
      { name: '洋葱，切丝', unit: null, total_quantity: null, is_food: true, source_recipe_ids: ['r1', 'r2'] },
      { name: '葱、姜', unit: null, total_quantity: null, is_food: true, source_recipe_ids: ['r1'] },
      { name: '黄油或牛奶', unit: null, total_quantity: null, is_food: true, source_recipe_ids: ['r3'] },
      { name: 'eggs', unit: null, total_quantity: null, is_food: true, source_recipe_ids: [] },
    ]
    expect(await listedFor('room-1')).toEqual({ r1: ['onion', 'spring onion', 'ginger'], r2: ['onion'], r3: ['butter|milk'] })
    expect(asked(queries()[0], 'eq', 'room_id', 'room-1') && asked(queries()[0], 'eq', 'is_food', true)).toBe(true)
    await listedFor(null)
    expect(asked(queries()[1], 'is', 'room_id', null)).toBe(true)
    failing = 'shopping_list_items'
    await expect(listedFor(null)).rejects.toThrow('the database had a moment')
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

  // The answer got lost the first time, so the page sends it once more.
  it.each([false, true])('isn’t added again when it’s there by that id already (ticked: %s)', async (checked) => {
    onList = [{ id: 'an-id', name: 'olive oil', unit: 'ml', total_quantity: 30, is_food: true, checked }]
    await add({ id: 'an-id' })
    expect(added()).toEqual([])
    await add({ id: 'another' })
    expect(added()).toHaveLength(1)
  })

  it('isn’t measured by one that’s ticked', async () => {
    onList = [{ name: 'Olive Oil', unit: 'tbsp', total_quantity: 2, is_food: true, checked: true }]
    await add()
    expect(item()).toMatchObject({ quantity: 30, unit: 'ml' })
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
  // What's ticked, by its name (! for a household thing), and what's at home already.
  const bought = (ticked: string[], atHome: string[] = []) => {
    db.current = fakeDb((q) => (q.on === 'complete_shopping' ? { data: ticked.length }
      : q.on.endsWith('pantry_items') ? { data: atHome.map((name) => ({ name, amount: null })) }
        : { data: ticked.map((name, i) => ({ id: `i${i}`, name: name.replace('!', ''), is_food: !name.startsWith('!') })) }))
  }
  const stored = () => calls('complete_shopping')[0].p_foods

  it('names the items it’s finishing, and the foods among them, each once', async () => {
    bought(['Tofu', ' tofu', '!bin bags'])
    expect(await completeShopping('room-1')).toEqual({ saved: 1, cleared: 3 })
    expect(calls('complete_shopping')).toEqual([{ p_items: ['i0', 'i1', 'i2'], p_foods: ['tofu'], p_room: 'room-1' }])
  })

  // The list has them by the recipe's name for them, which says how to cut them.
  it('puts them at home by their plain names, one for each thing, but not what every kitchen has', async () => {
    bought(['洋葱', '2 large onions, finely chopped', '葱、姜、蒜', '鸡腿肉 500克', '生抽', '盐', '料酒', '调料：', 'For the sauce'])
    expect(await completeShopping()).toMatchObject({ saved: 5 })
    expect(stored()).toEqual(['洋葱', '葱', '姜', '蒜', '鸡腿肉'])
  })

  // Any of the first few will do for each other in a recipe, but whoever bought all of them has all.
  it('and every one of those that are only alike', async () => {
    bought(['生菜', '菠菜', '上海青', '鸡蛋', '土鸡蛋', '鹌鹑蛋', '青椒', '红椒', '猪肝', '猪血', '鲈鱼', '翘嘴鱼'], ['青菜', '猪肉', '鱼'])
    expect(await completeShopping()).toMatchObject({ saved: 12 })
    expect(stored()).toHaveLength(12)
  })

  it('and not again if they’re there under another name, though they count as put there', async () => {
    bought(['西红柿', '鸡腿', '牛奶'], ['番茄', '鸡胸肉'])
    expect(await completeShopping('room-1')).toMatchObject({ saved: 3 })
    expect(stored()).toEqual(['鸡腿', '牛奶'])
    expect(asked(queries().find((q) => q.on === 'room_pantry_items')!, 'eq', 'room_id', 'room-1')).toBe(true)
  })

  it('finishes nothing when it can’t be told what’s there', async () => {
    failing = 'pantry_items'
    await expect(completeShopping()).rejects.toThrow('the database had a moment')
    expect(calls('complete_shopping')).toEqual([])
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

describe('one more of an item, or one less', () => {
  // A row whose amount someone else may change between its being read and changed.
  const kept = (amount: number | null, meanwhile: (number | null)[] = []) => {
    const row = { total_quantity: amount }
    db.current = fakeDb((q) => {
      const change = argsOf(q, 'update')?.[0] as { total_quantity: number } | undefined
      if (!change) return { data: { ...row } }
      if (meanwhile.length) row.total_quantity = meanwhile.shift()!
      const was = argsOf(q, 'is') ? null : q.calls.find((c) => c.method === 'eq' && c.args[0] === 'total_quantity')!.args[1]
      if (was !== row.total_quantity) return { data: [] }
      row.total_quantity = change.total_quantity
      return { data: [{ id: 'a' }] }
    })
    return row
  }

  it.each([
    [2, 1, 3], [2, -1, 1], [1, -1, 1], [null, 1, 1], [null, -1, null], [2.5, 1, 3.5], [100000, 1, 100000],
  ] as const)('%s and %s is %s', async (amount, by, then) => {
    const row = kept(amount)
    expect(await stepItemQuantity('a', by)).toBe(true)
    expect(row.total_quantity).toBe(then)
  })

  it('counts on from what someone else made of it at the same moment', async () => {
    const row = kept(2, [3, 4])
    await stepItemQuantity('a', 1)
    expect(row.total_quantity).toBe(5)
  })

  it('says when it’s gone, and when it can’t be had', async () => {
    db.current = fakeDb(() => ({ data: null }))
    expect(await stepItemQuantity('a', 1)).toBe(false)
    db.current = fakeDb(() => ({ error: new Error('down') }))
    await expect(stepItemQuantity('a', 1)).rejects.toThrow('down')
  })
})
