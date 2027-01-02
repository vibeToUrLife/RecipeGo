import { describe, it, expect, vi, beforeEach } from 'vitest'

// meal-plan.ts imports 'server-only' (a build-time guard against client bundling);
// neutralize it under the jsdom test environment.
vi.mock('server-only', () => ({}))

// The plan as the database has it: a week's rows by its first day where a test
// needs two weeks to differ, or the same ones for any.
const holder = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  weeks: {} as Record<string, Record<string, unknown>[]>,
  db: null as unknown as { client: unknown; queries: unknown[] },
}))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => holder.db.client }))
vi.mock('@/lib/data/shopping', async (original) => ({ ...(await original<object>()), addToList: vi.fn() }))
vi.mock('@/lib/data/recipes', () => ({ listLibraryRecipes: vi.fn(), getRecipe: vi.fn() }))
vi.mock('@/lib/today', () => ({ todayISO: async () => '2026-06-30', mealNow: async () => 'lunch' }))
import {
  getToday, getWeekPlan, addWeekToShoppingList, clearWeek, copyPreviousWeek, fillWeekAtRandom, mealsToCook, putBackPlanEntry, removePlanEntries, removePlanEntry,
  setPlanEntryEaten, updatePlanEntry, usedByMeal,
} from '@/lib/data/meal-plan'
import { addToList } from '@/lib/data/shopping'
import { listLibraryRecipes } from '@/lib/data/recipes'
import { NO_FILTER } from '@/lib/recipe/filter'
import { aRecipe } from '@/lib/__tests__/a-recipe'
import { argsOf, asked, fakeDb, type Query } from './fake-db'

const queries = () => holder.db.queries as Query[]
// Every row saved, and each delete.
const inserted = () => queries().flatMap((q) => (argsOf(q, 'insert')?.[0] as Record<string, unknown>[] | undefined) ?? [])
const deletes = () => queries().filter((q) => argsOf(q, 'delete'))

const row = (over: Record<string, unknown>): Record<string, unknown> => ({
  id: 'e1',
  user_id: 'u1',
  room_id: null,
  recipe_id: 'r1',
  plan_date: '2026-06-29',
  meal_slot: 'dinner',
  servings: 2,
  note: null,
  eaten_at: null,
  created_at: '2026-06-26T10:00:00Z',
  recipes: { title: 'Roast Chicken' },
  ...over,
})
const eaten = { eaten_at: '2026-06-29T19:30:00Z' }

beforeEach(() => {
  holder.rows = []
  holder.weeks = {}
  holder.db = fakeDb((q) => {
    const saved = argsOf(q, 'insert')?.[0]
    if (saved) return { data: [saved].flat().map((_, i) => ({ id: `new${i}` })) }
    return { data: holder.weeks[argsOf(q, 'gte')?.[1] as string] ?? holder.rows }
  })
  vi.mocked(addToList).mockReset()
})

describe('getToday', () => {
  const planned = (id: string, meal_slot: string, over: Record<string, unknown> = {}, recipe: Record<string, unknown> = {}) => ({
    id, meal_slot, servings: 3, note: null, eaten_at: null,
    recipes: { id: 'r1', title: 'Lemon chicken', image_path: 'u1/a.jpg', category: null, ingredients: [{ name: 'chicken' }], steps: [{ id: 's1' }], ...recipe }, ...over,
  })

  it('is the day’s dishes in the order they’re eaten in, with what a card of each shows', async () => {
    holder.rows = [planned('m3', 'dinner'), planned('m1', 'breakfast', { eaten_at: '2026-06-30T00:30:00Z', note: 'no salt' }, { title: 'Soup', category: 'soup', steps: [] }), planned('m4', 'dinner'), planned('m2', 'lunch')]
    const { date, now, meals } = await getToday()
    expect([date, now]).toEqual(['2026-06-30', 'lunch'])
    expect(meals.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4'])
    expect(meals[0]).toEqual({
      id: 'm1', slot: 'breakfast', servings: 3, note: 'no salt', eaten: true, hasSteps: false,
      recipe: { id: 'r1', title: 'Soup', image_path: 'u1/a.jpg', kind: 'soup' },
    })
    // One nobody has said the kind of is told by its name and ingredients, as in the lists.
    expect(meals[1]).toMatchObject({ eaten: false, hasSteps: true, recipe: { kind: 'meat' } })
  })

  it('is your own plan’s, or the room’s', async () => {
    await getToday()
    await getToday('room-1')
    const [own, rooms] = queries()
    expect(asked(own, 'eq', 'plan_date', '2026-06-30')).toBe(true)
    expect(asked(own, 'is', 'room_id', null)).toBe(true)
    expect(asked(rooms, 'eq', 'room_id', 'room-1')).toBe(true)
  })

  it('leaves out a dish whose recipe this person can’t see any more', async () => {
    holder.rows = [planned('m1', 'lunch', { recipes: null }), planned('m2', 'dinner')]
    expect((await getToday()).meals.map((m) => m.id)).toEqual(['m2'])
  })
})

describe('mealsToCook', () => {
  const MEAL = '8f0e7a52-5d1c-4f8e-9f3a-0a1b2c3d4e5f'

  it('is all there is of the recipe today that hasn’t been eaten, in the day’s order', async () => {
    holder.rows = [{ id: 'm2', room_id: null, meal_slot: 'dinner' }, { id: 'm1', room_id: 'room-1', meal_slot: 'breakfast' }]
    expect((await mealsToCook('r1')).map((m) => m.id)).toEqual(['m1', 'm2'])
    const [q] = queries()
    expect(asked(q, 'eq', 'recipe_id', 'r1')).toBe(true)
    expect(asked(q, 'eq', 'plan_date', '2026-06-30')).toBe(true)
    expect(asked(q, 'is', 'eaten_at', null)).toBe(true)
  })

  it('is the one it was started from, whatever day that’s for, unless it was eaten', async () => {
    holder.rows = [{ id: MEAL, room_id: null, meal_slot: 'dinner' }]
    expect(await mealsToCook('r1', MEAL)).toHaveLength(1)
    const [q] = queries()
    expect(asked(q, 'eq', 'id', MEAL)).toBe(true)
    expect(asked(q, 'eq', 'recipe_id', 'r1')).toBe(true)
    expect(asked(q, 'is', 'eaten_at', null)).toBe(true)
    expect(asked(q, 'eq', 'plan_date')).toBe(false)
  })

  it('takes nonsense in the address for none', async () => {
    for (const nonsense of ['', 'm1', `${MEAL},${MEAL}`, "'; drop"]) await mealsToCook('r1', nonsense)
    expect(queries().every((q) => asked(q, 'eq', 'plan_date', '2026-06-30') && !asked(q, 'eq', 'id'))).toBe(true)
  })
})

describe('copyPreviousWeek', () => {
  // Monday 22 June, the week before Monday 29 June.
  const lastWeek = () => [
    row({ id: 'a', plan_date: '2026-06-22', meal_slot: 'dinner', recipe_id: 'r1', servings: 3, note: 'extra spicy', ...eaten }),
    row({ id: 'b', plan_date: '2026-06-24', meal_slot: 'lunch', recipe_id: 'r2' }),
  ]

  it('puts last week’s meals on the same days and meals, not eaten yet', async () => {
    holder.weeks = { '2026-06-22': lastWeek(), '2026-06-29': [] }
    expect(await copyPreviousWeek('2026-06-29', 'room-1')).toEqual({ found: 2, ids: ['new0', 'new1'] })
    expect(inserted()).toEqual([
      { recipe_id: 'r1', plan_date: '2026-06-29', meal_slot: 'dinner', servings: 3, room_id: 'room-1', note: 'extra spicy' },
      { recipe_id: 'r2', plan_date: '2026-07-01', meal_slot: 'lunch', servings: 2, room_id: 'room-1', note: null },
    ])
  })

  it('leaves out a meal this week already has, so copying twice adds nothing', async () => {
    holder.weeks = {
      '2026-06-22': lastWeek(),
      '2026-06-29': [row({ id: 'c', plan_date: '2026-06-29', meal_slot: 'dinner', recipe_id: 'r1' })],
    }
    expect(await copyPreviousWeek('2026-06-29')).toEqual({ found: 2, ids: ['new0'] })
    expect(inserted().map((r) => r.recipe_id)).toEqual(['r2'])
  })

  // Moved to someone's own recipes since: the database won't take it, and one
  // of those used to stop the whole week from being copied.
  it('leaves out a meal whose recipe this person can’t see any more', async () => {
    holder.weeks = { '2026-06-22': [{ ...lastWeek()[0], recipes: null }, lastWeek()[1]], '2026-06-29': [] }
    expect(await copyPreviousWeek('2026-06-29', 'room-1')).toEqual({ found: 1, ids: ['new0'] })
    expect(inserted().map((r) => r.recipe_id)).toEqual(['r2'])
  })

  it('adds nothing when nothing was planned the week before', async () => {
    holder.weeks = { '2026-06-22': [], '2026-06-29': [] }
    expect(await copyPreviousWeek('2026-06-29')).toEqual({ found: 0, ids: [] })
    expect(inserted()).toEqual([])
  })
})

describe('fillWeekAtRandom', () => {
  const recipe = (id: string, servings: number) => aRecipe({ id, servings })
  beforeEach(() => {
    vi.mocked(listLibraryRecipes).mockReset()
    vi.mocked(listLibraryRecipes).mockResolvedValue([recipe('r1', 2), recipe('r2', 4)])
    // Nothing planned in the weeks before, unless a test says so.
    holder.weeks = { '2026-06-08': [] }
  })

  it('adds what a meal is short of, from the plan’s own recipes, each for as many as it serves', async () => {
    // Monday's breakfast has one of the two dishes asked for; r2 is all that's left to give it.
    holder.rows = [row({ plan_date: '2026-06-29', meal_slot: 'breakfast', recipe_id: 'r1' })]
    const result = await fillWeekAtRandom('2026-06-29', 'room-1', NO_FILTER, { perMeal: 2, slots: ['breakfast'], days: ['2026-06-29'] })
    expect(result).toEqual({ ids: ['new0'], recipes: 2, home: 0 })
    expect(listLibraryRecipes).toHaveBeenCalledWith('room-1')
    expect(inserted()).toEqual([
      { recipe_id: 'r2', plan_date: '2026-06-29', meal_slot: 'breakfast', servings: 4, room_id: 'room-1', note: null },
    ])
  })

  it('fills your own plan from your own recipes', async () => {
    const result = await fillWeekAtRandom('2026-06-29', null, NO_FILTER, { perMeal: 1, slots: ['dinner'], days: ['2026-06-29', '2026-06-30'] })
    expect(result.ids).toHaveLength(2)
    expect(listLibraryRecipes).toHaveBeenCalledWith(null)
    expect(inserted().map((r) => [r.plan_date, r.meal_slot, r.room_id])).toEqual([
      ['2026-06-29', 'dinner', null],
      ['2026-06-30', 'dinner', null],
    ])
    // Two days, two recipes: one each, neither twice.
    expect(inserted().map((r) => r.recipe_id).sort()).toEqual(['r1', 'r2'])
  })

  it('saves nothing when every meal chosen has enough already', async () => {
    holder.rows = [row({ plan_date: '2026-06-29', meal_slot: 'dinner', recipe_id: 'r1' })]
    expect(await fillWeekAtRandom('2026-06-29', null, NO_FILTER, { perMeal: 1, slots: ['dinner'], days: ['2026-06-29'] })).toEqual({ ids: [], recipes: 2, home: 0 })
    expect(inserted()).toEqual([])
  })

  it('says there was nothing to pick from, with no recipes', async () => {
    vi.mocked(listLibraryRecipes).mockResolvedValue([])
    expect(await fillWeekAtRandom('2026-06-29', null, NO_FILTER, { perMeal: 2, slots: ['dinner'], days: ['2026-06-29'] })).toEqual({ ids: [], recipes: 0, home: 0 })
    expect(inserted()).toEqual([])
  })
})

describe('fillWeekAtRandom, by what was eaten lately', () => {
  const dinner = { perMeal: 1, slots: ['dinner' as const], days: ['2026-06-29'] }
  const before = (plan_date: string, recipe_id: string) => ({ plan_date, recipe_id })
  beforeEach(() => {
    vi.mocked(listLibraryRecipes).mockReset()
    vi.mocked(listLibraryRecipes).mockResolvedValue(['r1', 'r2', 'r3'].map((id) => aRecipe({ id })))
  })

  it('looks at the three weeks before, on the same plan', async () => {
    holder.weeks = { '2026-06-08': [before('2026-06-27', 'r1'), before('2026-06-10', 'r3')] }
    for (let i = 0; i < 10; i++) await fillWeekAtRandom('2026-06-29', 'room-1', NO_FILTER, dinner)
    // r2 wasn't on any of them.
    expect(new Set(inserted().map((r) => r.recipe_id))).toEqual(new Set(['r2']))

    const looked = queries().find((q) => asked(q, 'gte', 'plan_date', '2026-06-08'))!
    expect(asked(looked, 'lt', 'plan_date', '2026-06-29')).toBe(true)
    expect(asked(looked, 'eq', 'room_id', 'room-1')).toBe(true)
  })

  it('looks at your own plan for your own', async () => {
    holder.weeks = { '2026-06-08': [before('2026-06-27', 'r1'), before('2026-06-10', 'r2')] }
    await fillWeekAtRandom('2026-06-29', null, NO_FILTER, dinner)
    expect(inserted().map((r) => r.recipe_id)).toEqual(['r3'])
    expect(asked(queries().find((q) => asked(q, 'gte', 'plan_date', '2026-06-08'))!, 'is', 'room_id', null)).toBe(true)
  })
})

describe('fillWeekAtRandom, with what’s at home first', () => {
  const dinners = { perMeal: 1, slots: ['dinner' as const], days: ['2026-06-30'] }
  const named = (id: string, ...ingredient_names: string[]) => aRecipe({ id, ingredient_names })
  const planned = (plan_date: string, recipe_id: string, eaten_at: string | null = null) => ({ plan_date, recipe_id, meal_slot: 'lunch', eaten_at })
  // The first pick, over and over.
  const picked = async (options: object = { homeFirst: true }) => {
    const all = new Set<unknown>()
    for (let i = 0; i < 12; i++) {
      holder.db.queries.length = 0
      await fillWeekAtRandom('2026-06-29', 'room-1', NO_FILTER, { ...dinners, ...options })
      all.add(inserted()[0].recipe_id)
    }
    return [...all].sort()
  }
  let home: { name: string; amount: string | null }[], before: unknown[]
  beforeEach(() => {
    home = [{ name: '鸡蛋', amount: null }, { name: '猪肉', amount: null }]
    before = []
    holder.db = fakeDb((q) => {
      const saved = argsOf(q, 'insert')?.[0] as unknown[] | undefined
      if (saved) return { data: saved.map((_, i) => ({ id: `new${i}` })) }
      return { data: q.on === 'room_pantry_items' ? home : asked(q, 'gte', 'plan_date', '2026-06-08') ? before : holder.rows }
    })
    vi.mocked(listLibraryRecipes).mockReset()
    vi.mocked(listLibraryRecipes).mockResolvedValue([
      named('steamed', '鸡蛋', '盐'), named('fried', '鸡蛋', '番茄'), named('pork', '五花肉', '土豆', '胡萝卜'), named('fish', '鲈鱼'), named('greens', '青菜'),
    ])
  })

  it('picks a dish that uses the room’s, if that’s asked for', async () => {
    expect(await picked()).toEqual(['steamed'])
    expect(asked(queries().find((q) => q.on === 'room_pantry_items')!, 'eq', 'room_id', 'room-1')).toBe(true)
    expect((await picked({})).length).toBeGreaterThan(1)
    expect(queries().some((q) => q.on === 'room_pantry_items')).toBe(false)
  })

  it('leaves alone what the meals still to come are to use, this week or before it', async () => {
    holder.rows = [planned('2026-07-01', 'fried')]
    expect(await picked()).toEqual(['pork'])
    holder.rows = []
    before = [planned('2026-06-30', 'fried')]
    expect(await picked()).toEqual(['pork'])
    // Not those of days gone by, or eaten already.
    holder.rows = [planned('2026-06-29', 'fried'), planned('2026-07-01', 'pork', '2026-07-01T04:00:00Z')]
    before = []
    expect(await picked()).toEqual(['steamed'])
  })

  it('says how many of them use what’s at home', async () => {
    const week = { ...dinners, days: ['2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04'], homeFirst: true }
    expect(await fillWeekAtRandom('2026-06-29', 'room-1', NO_FILTER, week)).toEqual({ ids: ['new0', 'new1', 'new2', 'new3', 'new4'], recipes: 5, home: 3 })
    home = []
    expect(await fillWeekAtRandom('2026-06-29', 'room-1', NO_FILTER, week)).toMatchObject({ recipes: 5, home: 0 })
  })
})

describe('fillWeekAtRandom, from some of the recipes', () => {
  const dinner = { perMeal: 2, slots: ['dinner' as const], days: ['2026-06-29'] }
  beforeEach(() => {
    holder.weeks = { '2026-06-08': [] }
    vi.mocked(listLibraryRecipes).mockReset()
    vi.mocked(listLibraryRecipes).mockResolvedValue([
      aRecipe({ id: 'soup', kind: 'soup' }), aRecipe({ id: 'fish', kind: 'seafood', favourite: true }), aRecipe({ id: 'cake', kind: 'dessert', favourite: true }),
    ])
  })

  it('picks from those asked for, and says how many there were', async () => {
    expect(await fillWeekAtRandom('2026-06-29', null, { ...NO_FILTER, category: 'soup' }, dinner)).toEqual({ ids: ['new0'], recipes: 1, home: 0 })
    expect(inserted().map((r) => r.recipe_id)).toEqual(['soup'])
  })

  it('leaves out what’s no meal, unless it’s asked for', async () => {
    expect(await fillWeekAtRandom('2026-06-29', null, { ...NO_FILTER, favourite: true }, dinner)).toEqual({ ids: ['new0'], recipes: 1, home: 0 })
    expect(await fillWeekAtRandom('2026-06-29', null, { ...NO_FILTER, category: 'dessert' }, dinner)).toEqual({ ids: ['new0'], recipes: 1, home: 0 })
    expect(inserted().map((r) => r.recipe_id)).toEqual(['fish', 'cake'])
  })
})

describe('clearWeek', () => {
  it('takes every meal off the room’s week, Monday to Sunday, and says how many went', async () => {
    holder.rows = [row({ id: 'a' }), row({ id: 'b', ...eaten }), row({ id: 'c' })]
    expect(await clearWeek('2026-06-29', 'room-1')).toEqual({ removed: 3 })
    const [q] = deletes()
    expect(asked(q, 'gte', 'plan_date', '2026-06-29')).toBe(true)
    expect(asked(q, 'lte', 'plan_date', '2026-07-05')).toBe(true)
    expect(asked(q, 'eq', 'room_id', 'room-1')).toBe(true)
  })

  it('takes them off your own plan when no room is named', async () => {
    holder.rows = [row({ id: 'a' })]
    expect(await clearWeek('2026-06-29')).toEqual({ removed: 1 })
    expect(asked(deletes()[0], 'is', 'room_id', null)).toBe(true)
  })

  it('has nothing to say of a week with nothing on it', async () => {
    expect(await clearWeek('2026-06-29', null)).toEqual({ removed: 0 })
  })
})

describe('getWeekPlan', () => {
  it('keeps meals ticked as eaten on the plan', async () => {
    holder.rows = [row({}), row({ id: 'e2', recipes: { title: 'Soup' }, ...eaten })]
    const plan = await getWeekPlan('2026-06-29')
    expect(plan.map((e) => [e.id, e.recipe_title, e.eaten_at])).toEqual([
      ['e1', 'Roast Chicken', null],
      ['e2', 'Soup', '2026-06-29T19:30:00Z'],
    ])
  })

  it('has no name for a recipe this person can’t see', async () => {
    holder.rows = [row({ recipes: null })]
    expect((await getWeekPlan('2026-06-29', 'room-1'))[0].recipe_title).toBeNull()
  })
})

describe('what a meal took of what’s at home', () => {
  const home = (meal: unknown) => {
    holder.db = fakeDb((q) => ({ data: q.on === 'meal_plan_entries' ? meal : q.on === 'room_pantry_items' ? [{ name: '番茄', amount: '2个' }] : [{ name: 'eggs', amount: null }] }))
  }
  const recipes = { ingredients: [{ name: '番茄，切块', position: 1 }, { name: '鸡蛋 3个', position: 0 }] }

  it('is of the room’s ingredients for a meal on its plan, and of your own for yours', async () => {
    home({ room_id: 'room-1', recipes })
    expect((await usedByMeal('m1')).map((thing) => thing.name)).toEqual(['番茄'])
    expect(asked(queries()[0], 'eq', 'id', 'm1')).toBe(true)
    expect(asked(queries()[1], 'eq', 'room_id', 'room-1')).toBe(true)
    home({ room_id: null, recipes })
    expect((await usedByMeal('m1')).map((thing) => thing.rows)).toEqual([[{ name: 'eggs', amount: null }]])
  })

  it('is nothing when the meal has gone, or its recipe can’t be seen', async () => {
    home(null)
    expect(await usedByMeal('m1')).toEqual([])
    home({ room_id: 'room-1', recipes: null })
    expect(await usedByMeal('m1')).toEqual([])
  })
})

describe('changing a planned meal', () => {
  const change = () => argsOf(queries()[0], 'update')![0] as Record<string, unknown>
  // As it's sent: what's undefined is left out, and so stays as it is.
  const sent = () => JSON.parse(JSON.stringify(change()))

  it('changes only what’s given, all in one go', async () => {
    holder.rows = [{ id: 'e1' }]
    expect(await updatePlanEntry('e1', { planDate: '2026-07-01', slot: 'lunch', servings: 3 })).toBe(true)
    expect(queries()).toHaveLength(1)
    expect(sent()).toEqual({ plan_date: '2026-07-01', meal_slot: 'lunch', servings: 3 })
    expect(asked(queries()[0], 'eq', 'id', 'e1')).toBe(true)
  })

  it('can take a note off', async () => {
    holder.rows = [{ id: 'e1' }]
    await updatePlanEntry('e1', { note: null })
    expect(sent()).toEqual({ note: null })
  })

  it('says when the meal wasn’t there to change', async () => {
    expect(await updatePlanEntry('e1', { servings: 3 })).toBe(false)
    expect(await setPlanEntryEaten('e1', true)).toBe(false)
  })
})

describe('taking a meal off the plan', () => {
  const was = { id: 'e1', room_id: 'room-1', recipe_id: 'r1', plan_date: '2026-06-29', meal_slot: 'dinner' as const, servings: 3, note: 'no salt', ...eaten, created_at: '2026-06-26T10:00:00Z' }

  it('hands back what it was, its name too, or nothing when it had gone already', async () => {
    holder.rows = [row(was)]
    expect(await removePlanEntry('e1')).toEqual({ ...was, user_id: 'u1', recipe_title: 'Roast Chicken' })
    expect(deletes()).toHaveLength(1)
    expect(asked(deletes()[0], 'eq', 'id', 'e1')).toBe(true)
    holder.rows = [row({ ...was, recipes: null })]
    expect(await removePlanEntry('e1')).toMatchObject({ id: 'e1', recipe_title: null })
    holder.rows = []
    expect(await removePlanEntry('e1')).toBeNull()
  })

  // Its id, when it was planned and when it was ticked as well, or it'd come back
  // as another meal, after the others. Not whose it was, which nobody else can
  // say, nor its name, which isn't the plan's.
  it('puts it back just as it was', async () => {
    await putBackPlanEntry({ ...was, user_id: 'u1', recipe_title: 'Roast Chicken' } as Parameters<typeof putBackPlanEntry>[0])
    expect(queries().map((q) => [q.on, argsOf(q, 'insert')])).toEqual([['meal_plan_entries', [was]]])
  })

  it('is content when it’s back already, but not with anything else that’s wrong', async () => {
    holder.db = fakeDb(() => ({ error: { code: '23505' } }))
    await expect(putBackPlanEntry(was)).resolves.toBeUndefined()
    holder.db = fakeDb(() => ({ error: { code: '23503' } }))
    await expect(putBackPlanEntry(was)).rejects.toEqual({ code: '23503' })
  })
})

describe('removePlanEntries', () => {
  it('takes off a long list a part at a time, for the request’s address to hold it', async () => {
    const ids = Array.from({ length: 230 }, (_, i) => `e${i}`)
    await removePlanEntries(ids)
    const parts = deletes().map((q) => argsOf(q, 'in')![1] as string[])
    expect(parts.map((p) => p.length)).toEqual([100, 100, 30])
    expect(parts.flat()).toEqual(ids)
  })
})

describe('addWeekToShoppingList', () => {
  const planned = (id: string, servings: number) => ({
    servings, recipes: { id, servings: 2, ingredients: [{ name: 'tofu', quantity: 100, unit: 'g' }] },
  })

  it('puts what the week’s meals take on the plan’s own list, in one go', async () => {
    holder.rows = [planned('r1', 2), planned('r2', 4)]
    expect(await addWeekToShoppingList('2026-06-29', 'room-1')).toEqual({ meals: 2, missing: 0 })
    expect(vi.mocked(addToList).mock.calls).toEqual([
      ['room-1', [{ name: 'tofu', quantity: 300, unit: 'g', isFood: true, category: 'Produce', recipeIds: ['r1', 'r2'] }]],
    ])
    // Not the ones ticked as eaten, which have nothing left to buy.
    expect(asked(queries()[0], 'is', 'eaten_at', null)).toBe(true)
  })

  // It used to add the meals before it, then fail; and add those again on the
  // next try.
  it('leaves out a meal whose recipe this person can’t see any more, and counts it', async () => {
    holder.rows = [planned('r1', 2), { servings: 2, recipes: null }]
    expect(await addWeekToShoppingList('2026-06-29', 'room-1')).toEqual({ meals: 1, missing: 1 })
  })
})
