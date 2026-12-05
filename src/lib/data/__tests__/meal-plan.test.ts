import { describe, it, expect, vi, beforeEach } from 'vitest'

// meal-plan.ts imports 'server-only' (a build-time guard against client bundling);
// neutralize it under the jsdom test environment.
vi.mock('server-only', () => ({}))

const holder = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  // A week's rows by its first day, where a test needs two weeks to differ.
  weeks: {} as Record<string, Record<string, unknown>[]>,
  inserted: [] as Record<string, unknown>[],
  // Each delete of a week: its first and last day, and whose (a room's id, or null).
  cleared: [] as { first: string; last: string; scope: string | null }[],
}))
// The week's query as getWeekPlan builds it, ending in the scope filter; and
// an insert, which hands back an id for each row.
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        gte: (_column: string, first: string) => {
          const rows = () => Promise.resolve({ data: holder.weeks[first] ?? holder.rows, error: null })
          return { lte: () => ({ order: () => ({ eq: rows, is: rows }) }) }
        },
      }),
      insert: (rows: Record<string, unknown>[]) => {
        holder.inserted.push(...rows)
        return { select: async () => ({ data: rows.map((_, i) => ({ id: `new${i}` })), error: null }) }
      },
      // A week's delete as clearWeek builds it, handing back what went.
      delete: () => ({
        gte: (_column: string, first: string) => ({
          lte: (_column2: string, last: string) => {
            const gone = (scope: string | null) => ({
              select: async () => {
                holder.cleared.push({ first, last, scope })
                return { data: holder.rows.map((r) => ({ id: r.id })), error: null }
              },
            })
            return { eq: (_room: string, id: string) => gone(id), is: () => gone(null) }
          },
        }),
      }),
    }),
  }),
}))
vi.mock('@/lib/data/shopping', () => ({ addRecipeToList: vi.fn() }))
vi.mock('@/lib/data/recipes', () => ({ listRecipes: vi.fn() }))
import { getWeekPlan, addWeekToShoppingList, clearWeek, copyPreviousWeek, fillWeekAtRandom } from '@/lib/data/meal-plan'
import { addRecipeToList } from '@/lib/data/shopping'
import { listRecipes } from '@/lib/data/recipes'
import type { Recipe } from '@/lib/db-types'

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
  holder.inserted = []
  holder.cleared = []
  vi.mocked(addRecipeToList).mockReset()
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
    expect(holder.inserted).toEqual([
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
    expect(holder.inserted.map((r) => r.recipe_id)).toEqual(['r2'])
  })

  it('adds nothing when nothing was planned the week before', async () => {
    holder.weeks = { '2026-06-22': [], '2026-06-29': [] }
    expect(await copyPreviousWeek('2026-06-29')).toEqual({ found: 0, ids: [] })
    expect(holder.inserted).toEqual([])
  })
})

describe('fillWeekAtRandom', () => {
  const recipe = (id: string, servings: number) => ({ id, servings }) as Recipe
  beforeEach(() => {
    vi.mocked(listRecipes).mockReset()
    vi.mocked(listRecipes).mockResolvedValue([recipe('r1', 2), recipe('r2', 4)])
  })

  it('adds what a meal is short of, from the plan’s own recipes, each for as many as it serves', async () => {
    // Monday's breakfast has one of the two dishes asked for; r2 is all that's left to give it.
    holder.rows = [row({ plan_date: '2026-06-29', meal_slot: 'breakfast', recipe_id: 'r1' })]
    const result = await fillWeekAtRandom('2026-06-29', 'room-1', { perMeal: 2, slots: ['breakfast'], days: ['2026-06-29'] })
    expect(result).toEqual({ ids: ['new0'], recipes: 2 })
    expect(listRecipes).toHaveBeenCalledWith('room-1')
    expect(holder.inserted).toEqual([
      { recipe_id: 'r2', plan_date: '2026-06-29', meal_slot: 'breakfast', servings: 4, room_id: 'room-1', note: null },
    ])
  })

  it('fills your own plan from your own recipes', async () => {
    const result = await fillWeekAtRandom('2026-06-29', null, { perMeal: 1, slots: ['dinner'], days: ['2026-06-29', '2026-06-30'] })
    expect(result.ids).toHaveLength(2)
    expect(listRecipes).toHaveBeenCalledWith(null)
    expect(holder.inserted.map((r) => [r.plan_date, r.meal_slot, r.room_id])).toEqual([
      ['2026-06-29', 'dinner', null],
      ['2026-06-30', 'dinner', null],
    ])
    // Two days, two recipes: one each, neither twice.
    expect(holder.inserted.map((r) => r.recipe_id).sort()).toEqual(['r1', 'r2'])
  })

  it('saves nothing when every meal chosen has enough already', async () => {
    holder.rows = [row({ plan_date: '2026-06-29', meal_slot: 'dinner', recipe_id: 'r1' })]
    expect(await fillWeekAtRandom('2026-06-29', null, { perMeal: 1, slots: ['dinner'], days: ['2026-06-29'] })).toEqual({ ids: [], recipes: 2 })
    expect(holder.inserted).toEqual([])
  })

  it('says there was nothing to pick from, with no recipes', async () => {
    vi.mocked(listRecipes).mockResolvedValue([])
    expect(await fillWeekAtRandom('2026-06-29', null, { perMeal: 2, slots: ['dinner'], days: ['2026-06-29'] })).toEqual({ ids: [], recipes: 0 })
    expect(holder.inserted).toEqual([])
  })
})

describe('clearWeek', () => {
  it('takes every meal off the room’s week, Monday to Sunday, and says how many went', async () => {
    holder.rows = [row({ id: 'a' }), row({ id: 'b', ...eaten }), row({ id: 'c' })]
    expect(await clearWeek('2026-06-29', 'room-1')).toEqual({ removed: 3 })
    expect(holder.cleared).toEqual([{ first: '2026-06-29', last: '2026-07-05', scope: 'room-1' }])
  })

  it('takes them off your own plan when no room is named', async () => {
    holder.rows = [row({ id: 'a' })]
    expect(await clearWeek('2026-06-29')).toEqual({ removed: 1 })
    expect(holder.cleared).toEqual([{ first: '2026-06-29', last: '2026-07-05', scope: null }])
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
})

describe('addWeekToShoppingList', () => {
  it('adds only the meals not eaten yet', async () => {
    holder.rows = [
      row({ id: 'e1', recipe_id: 'r1', servings: 2 }),
      row({ id: 'e2', recipe_id: 'r2', servings: 4, ...eaten }),
    ]
    expect(await addWeekToShoppingList('2026-06-29')).toEqual({ meals: 1 })
    expect(addRecipeToList).toHaveBeenCalledTimes(1)
    expect(addRecipeToList).toHaveBeenCalledWith('r1', 2)
  })

  it('adds every meal on a database without the eaten_at column yet', async () => {
    // Rows as they come back before the migration: no eaten_at at all.
    holder.rows = [row({ id: 'e1', recipe_id: 'r1' }), row({ id: 'e2', recipe_id: 'r2' })]
    for (const r of holder.rows) delete r.eaten_at
    expect(await addWeekToShoppingList('2026-06-29')).toEqual({ meals: 2 })
    expect(addRecipeToList).toHaveBeenCalledTimes(2)
  })
})
