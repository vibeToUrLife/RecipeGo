import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/push/send', () => ({ notifyRoom: vi.fn(), pushConfigured: vi.fn(() => false) }))
vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn() }))
vi.mock('@/lib/data/pantry', () => ({ atHomeOf: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k) }))
vi.mock('@/lib/data/meal-plan', () => ({
  addPlanEntry: vi.fn(),
  updatePlanEntry: vi.fn(),
  setPlanEntryEaten: vi.fn(),
  removePlanEntry: vi.fn(),
  removePlanEntries: vi.fn(),
  copyPreviousWeek: vi.fn(),
  clearWeek: vi.fn(),
  fillWeekAtRandom: vi.fn(),
  addWeekToShoppingList: vi.fn(),
  getPlanEntryForNotice: vi.fn(),
  getRecipeTitle: vi.fn(),
}))

import { revalidatePath } from 'next/cache'
import { addPlanEntry, addWeekToShoppingList, clearWeek, fillWeekAtRandom, updatePlanEntry } from '@/lib/data/meal-plan'
import { addPlanEntryAction, addWeekToShoppingListAction, clearWeekAction, randomFillAction, updatePlanEntryAction } from '@/app/plan/actions'
import { MAX_AVOID, MAX_PER_MEAL } from '@/lib/plan/random-fill'

// The week of Monday 29 June 2026.
const WEEK = '2026-06-29'
const days = ['2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05']
const all = { perMeal: 2, slots: ['breakfast', 'lunch', 'dinner'], days }
const ANY = { favourite: false, quick: false, category: null }
const options = (nth: number) => vi.mocked(fillWeekAtRandom).mock.calls[nth][3]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fillWeekAtRandom).mockResolvedValue({ ids: ['n1', 'n2'], recipes: 5, home: 0 })
})

describe('randomFillAction', () => {
  it('fills the week as chosen, and hands back what was added for the Undo', async () => {
    expect(await randomFillAction(WEEK, 'room-1', all)).toEqual({ ids: ['n1', 'n2'], recipes: 5, home: 0 })
    expect(fillWeekAtRandom).toHaveBeenCalledWith(WEEK, 'room-1', ANY, { ...all, avoid: [], homeFirst: false })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('takes only real meals and this week’s days, each once and in order', async () => {
    await randomFillAction(WEEK, null, {
      perMeal: 1,
      slots: ['dinner', 'brunch', 'lunch', 'dinner'],
      days: ['2026-07-04', '2026-06-28', '2026-06-30', '2026-07-06', '2026-06-30', 'nonsense'],
    })
    expect(fillWeekAtRandom).toHaveBeenCalledWith(WEEK, null, ANY, {
      perMeal: 1,
      slots: ['lunch', 'dinner'],
      days: ['2026-06-30', '2026-07-04'],
      avoid: [],
      homeFirst: false,
    })
  })

  it('takes what’s at home first only when that’s asked for', async () => {
    await randomFillAction(WEEK, null, { ...all, homeFirst: true })
    await randomFillAction(WEEK, null, { ...all, homeFirst: 'yes' as unknown as boolean })
    expect([options(0).homeFirst, options(1).homeFirst]).toEqual([true, false])
  })

  it('passes on what was lately taken off which meal, less anything that makes no sense', async () => {
    const off = { planDate: '2026-06-29', slot: 'breakfast', recipeId: 'r1' }
    await randomFillAction(WEEK, null, {
      ...all,
      avoid: [
        off,
        { planDate: 'Monday', slot: 'breakfast', recipeId: 'r2' },
        { planDate: '2026-06-29', slot: 'brunch', recipeId: 'r3' },
        { planDate: '2026-06-29', slot: 'lunch', recipeId: 7 as unknown as string },
        { planDate: '2026-06-29', slot: 'lunch', recipeId: 'x'.repeat(65) },
        null as unknown as typeof off,
        { ...off, extra: 'ignored' } as typeof off,
      ],
    })
    expect(options(0).avoid).toEqual([off, off])
  })

  it('keeps only the latest of a very long list of those, and shrugs off one that isn’t a list', async () => {
    const many = Array.from({ length: MAX_AVOID + 50 }, (_, i) => ({ planDate: '2026-06-29', slot: 'dinner', recipeId: `r${i}` }))
    await randomFillAction(WEEK, null, { ...all, avoid: many })
    const kept = options(0).avoid!
    expect(kept).toHaveLength(MAX_AVOID)
    expect(kept.at(-1)!.recipeId).toBe(`r${MAX_AVOID + 49}`)

    await randomFillAction(WEEK, null, { ...all, avoid: 'r1' as unknown as typeof many })
    expect(options(1).avoid).toEqual([])
  })

  it('picks from the recipes asked for, and from all of them where that makes no sense', async () => {
    const filter = { favourite: true, quick: false, category: 'soup' as const }
    await randomFillAction(WEEK, null, { ...all, filter })
    await randomFillAction(WEEK, null, { ...all, filter: { favourite: 'yes', category: 'pudding' } as unknown as typeof filter })
    await randomFillAction(WEEK, null, { ...all, filter: 'soup' as unknown as typeof filter })
    expect(vi.mocked(fillWeekAtRandom).mock.calls.map((call) => call[2])).toEqual([filter, ANY, ANY])
  })

  it.each([
    ['no dishes a meal', { ...all, perMeal: 0 }],
    ['more dishes a meal than a meal takes', { ...all, perMeal: MAX_PER_MEAL + 1 }],
    ['half a dish', { ...all, perMeal: 1.5 }],
    ['a number that isn’t one', { ...all, perMeal: '2' as unknown as number }],
    ['no meal', { ...all, slots: [] }],
    ['no meal there is', { ...all, slots: ['brunch'] }],
    ['no day', { ...all, days: [] }],
    ['only days of other weeks', { ...all, days: ['2026-06-28', '2026-07-06'] }],
  ])('refuses %s, filling nothing', async (_what, options) => {
    const res = await randomFillAction(WEEK, null, options)
    expect(res.error).toEqual(expect.any(String))
    expect(res.ids).toBeUndefined()
    expect(fillWeekAtRandom).not.toHaveBeenCalled()
  })

  it('refuses a week that isn’t a date', async () => {
    expect((await randomFillAction('next week', null, all)).error).toBe('common.errorRetry')
    expect(fillWeekAtRandom).not.toHaveBeenCalled()
  })

  it('takes the fullest meal a meal can be', async () => {
    expect((await randomFillAction(WEEK, null, { ...all, perMeal: MAX_PER_MEAL })).error).toBeUndefined()
    expect(fillWeekAtRandom).toHaveBeenCalledTimes(1)
  })

})

describe('clearWeekAction', () => {
  it('deletes the week’s meals, a room’s or your own, and says how many went', async () => {
    vi.mocked(clearWeek).mockResolvedValue({ removed: 9 })
    expect(await clearWeekAction(WEEK, 'room-1')).toEqual({ removed: 9 })
    expect(clearWeek).toHaveBeenCalledWith(WEEK, 'room-1')
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')

    await clearWeekAction(WEEK)
    expect(clearWeek).toHaveBeenLastCalledWith(WEEK, null)
  })

  it('refuses a week that isn’t a date, deleting nothing', async () => {
    expect(await clearWeekAction('this week', null)).toEqual({ error: 'common.errorRetry' })
    expect(await clearWeekAction(undefined as unknown as string, null)).toEqual({ error: 'common.errorRetry' })
    expect(clearWeek).not.toHaveBeenCalled()
  })
})

describe('addPlanEntryAction', () => {
  const meal = { recipeId: 'r1', planDate: '2026-06-29', slot: 'dinner', servings: 2, roomId: 'room-1', note: ' extra ' }

  it('plans a meal, its note without the spaces round it', async () => {
    expect(await addPlanEntryAction(meal)).toEqual({})
    expect(addPlanEntry).toHaveBeenCalledWith({ ...meal, note: 'extra' })
  })

  // Deleted, or moved out of the room, while the plan was open.
  it.each(['23503', '42501'])('says the recipe is gone when the database won’t have it (%s)', async (code) => {
    vi.mocked(addPlanEntry).mockRejectedValue(Object.assign(new Error('refused'), { code }))
    expect(await addPlanEntryAction(meal)).toEqual({ error: 'plan.recipeGone' })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it.each([
    ['a day that isn’t one', { ...meal, planDate: '' }],
    ['a day in the year 26', { ...meal, planDate: '0026-12-30' }],
    ['the 30th of February', { ...meal, planDate: '2026-02-30' }],
    ['a meal there isn’t', { ...meal, slot: 'brunch' }],
    ['nobody', { ...meal, servings: 0 }],
    ['half a person', { ...meal, servings: 1.5 }],
    ['more people than a recipe is for', { ...meal, servings: 1001 }],
    ['a note that’s too long', { ...meal, note: 'x'.repeat(501) }],
  ])('refuses %s', async (_what, asked) => {
    expect((await addPlanEntryAction(asked)).error).toEqual(expect.any(String))
    expect(addPlanEntry).not.toHaveBeenCalled()
  })
})

describe('updatePlanEntryAction', () => {
  it('changes only what’s given', async () => {
    vi.mocked(updatePlanEntry).mockResolvedValue(true)
    expect(await updatePlanEntryAction('m1', { note: '  ' })).toEqual({})
    expect(updatePlanEntry).toHaveBeenLastCalledWith('m1', { planDate: undefined, slot: undefined, servings: undefined, note: null })
    await updatePlanEntryAction('m1', { servings: 3 })
    expect(updatePlanEntry).toHaveBeenLastCalledWith('m1', { planDate: undefined, slot: undefined, servings: 3, note: undefined })
  })

  it('says so when the meal isn’t on the plan any more, and shows the plan as it is', async () => {
    vi.mocked(updatePlanEntry).mockResolvedValue(false)
    expect(await updatePlanEntryAction('m1', { servings: 3 })).toEqual({ error: 'plan.mealGone' })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  // The date box can be cleared, or have half a year in it.
  it('refuses a move to no day, or to one long gone', async () => {
    for (const planDate of ['', '0026-12-30']) {
      expect((await updatePlanEntryAction('m1', { planDate, slot: 'lunch' })).error, planDate).toEqual(expect.any(String))
    }
    expect(updatePlanEntry).not.toHaveBeenCalled()
  })
})

describe('addWeekToShoppingListAction', () => {
  it('passes on how many meals went, and how many couldn’t', async () => {
    vi.mocked(addWeekToShoppingList).mockResolvedValue({ meals: 3, missing: 1 })
    expect(await addWeekToShoppingListAction(WEEK, 'room-1')).toEqual({ meals: 3, missing: 1 })
  })
})
