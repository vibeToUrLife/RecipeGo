import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/push/send', () => ({ notifyRoom: vi.fn(), pushConfigured: vi.fn(() => false) }))
vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn() }))
vi.mock('@/lib/data/meal-plan', () => ({
  addPlanEntry: vi.fn(),
  updatePlanServings: vi.fn(),
  updatePlanNote: vi.fn(),
  movePlanEntry: vi.fn(),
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
import { clearWeek, fillWeekAtRandom } from '@/lib/data/meal-plan'
import { clearWeekAction, randomFillAction } from '@/app/plan/actions'
import { MAX_AVOID, MAX_PER_MEAL } from '@/lib/plan/random-fill'

// The week of Monday 29 June 2026.
const WEEK = '2026-06-29'
const days = ['2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05']
const all = { perMeal: 2, slots: ['breakfast', 'lunch', 'dinner'], days }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fillWeekAtRandom).mockResolvedValue({ ids: ['n1', 'n2'], recipes: 5 })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('randomFillAction', () => {
  it('fills the week as chosen, and hands back what was added for the Undo', async () => {
    expect(await randomFillAction(WEEK, 'room-1', all)).toEqual({ ids: ['n1', 'n2'], recipes: 5 })
    expect(fillWeekAtRandom).toHaveBeenCalledWith(WEEK, 'room-1', { ...all, avoid: [] })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('takes only real meals and this week’s days, each once and in order', async () => {
    await randomFillAction(WEEK, null, {
      perMeal: 1,
      slots: ['dinner', 'brunch', 'lunch', 'dinner'],
      days: ['2026-07-04', '2026-06-28', '2026-06-30', '2026-07-06', '2026-06-30', 'nonsense'],
    })
    expect(fillWeekAtRandom).toHaveBeenCalledWith(WEEK, null, {
      perMeal: 1,
      slots: ['lunch', 'dinner'],
      days: ['2026-06-30', '2026-07-04'],
      avoid: [],
    })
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
    expect(vi.mocked(fillWeekAtRandom).mock.calls[0][2].avoid).toEqual([off, off])
  })

  it('keeps only the latest of a very long list of those, and shrugs off one that isn’t a list', async () => {
    const many = Array.from({ length: MAX_AVOID + 50 }, (_, i) => ({ planDate: '2026-06-29', slot: 'dinner', recipeId: `r${i}` }))
    await randomFillAction(WEEK, null, { ...all, avoid: many })
    const kept = vi.mocked(fillWeekAtRandom).mock.calls[0][2].avoid!
    expect(kept).toHaveLength(MAX_AVOID)
    expect(kept.at(-1)!.recipeId).toBe(`r${MAX_AVOID + 49}`)

    await randomFillAction(WEEK, null, { ...all, avoid: 'r1' as unknown as typeof many })
    expect(vi.mocked(fillWeekAtRandom).mock.calls[1][2].avoid).toEqual([])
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
    ['choices that aren’t lists', { perMeal: 2, slots: 'dinner' as unknown as string[], days: null as unknown as string[] }],
  ])('refuses %s, filling nothing', async (_what, options) => {
    const res = await randomFillAction(WEEK, null, options)
    expect(res.error).toEqual(expect.any(String))
    expect(res.ids).toBeUndefined()
    expect(fillWeekAtRandom).not.toHaveBeenCalled()
  })

  it('refuses a week that isn’t a date, or no choices at all', async () => {
    expect((await randomFillAction('next week', null, all)).error).toBe('Invalid week.')
    expect((await randomFillAction(WEEK, null, undefined as unknown as typeof all)).error).toEqual(expect.any(String))
    expect(fillWeekAtRandom).not.toHaveBeenCalled()
  })

  it('takes the fullest meal a meal can be', async () => {
    expect((await randomFillAction(WEEK, null, { ...all, perMeal: MAX_PER_MEAL })).error).toBeUndefined()
    expect(fillWeekAtRandom).toHaveBeenCalledTimes(1)
  })

  it('says so, rather than breaking the page, when it can’t be saved', async () => {
    vi.mocked(fillWeekAtRandom).mockRejectedValue(new Error('the database had a moment'))
    expect(await randomFillAction(WEEK, 'room-1', all)).toEqual({ error: 'Could not fill the plan. Please try again.' })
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
    expect(await clearWeekAction('this week', null)).toEqual({ error: 'Invalid week.' })
    expect(await clearWeekAction(undefined as unknown as string, null)).toEqual({ error: 'Invalid week.' })
    expect(clearWeek).not.toHaveBeenCalled()
  })

  it('says so, rather than breaking the page, when they can’t be deleted', async () => {
    vi.mocked(clearWeek).mockRejectedValue(new Error('the database had a moment'))
    expect((await clearWeekAction(WEEK, 'room-1')).error).toEqual(expect.any(String))
  })
})
