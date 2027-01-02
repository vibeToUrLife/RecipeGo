import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/push/send', () => ({ notifyRoom: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string) => k }))
vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn() }))
vi.mock('@/lib/data/pantry', () => ({ atHomeOf: vi.fn() }))
vi.mock('@/lib/data/shopping', () => ({
  addRecipeToList: vi.fn(),
  addMissingToList: vi.fn(),
  addShoppingItem: vi.fn(),
  completeShopping: vi.fn(),
  clearShoppingList: vi.fn(),
  setItemChecked: vi.fn(async () => true),
  setItemQuantity: vi.fn(async () => true),
  setItemName: vi.fn(async () => true),
  removeItem: vi.fn(),
}))
vi.mock('@/lib/data/meal-plan', () => ({
  addPlanEntry: vi.fn(),
  updatePlanEntry: vi.fn(async () => true),
  setPlanEntryEaten: vi.fn(async () => true),
  removePlanEntry: vi.fn(),
  putBackPlanEntry: vi.fn(),
  removePlanEntries: vi.fn(),
  copyPreviousWeek: vi.fn(),
  clearWeek: vi.fn(),
  fillWeekAtRandom: vi.fn(),
  addWeekToShoppingList: vi.fn(),
  getPlanEntryForNotice: vi.fn(),
  getRecipeTitle: vi.fn(),
  usedByMeal: vi.fn(async () => []),
}))

import { notifyRoom } from '@/lib/push/send'
import { UNDO_MS } from '@/lib/plan/undo'
import { addMissingToList, addRecipeToList, completeShopping } from '@/lib/data/shopping'
import {
  addPlanEntry,
  addWeekToShoppingList,
  clearWeek,
  copyPreviousWeek,
  fillWeekAtRandom,
  getPlanEntryForNotice,
  getRecipeTitle,
  removePlanEntry,
  updatePlanEntry,
} from '@/lib/data/meal-plan'
import {
  addMissingAction,
  addShoppingItemAction,
  addToListAction,
  clearShoppingListAction,
  completeShoppingAction,
  removeItemAction,
  toggleItemAction,
} from '@/app/shopping-list/actions'
import {
  addPlanEntryAction,
  addWeekToShoppingListAction,
  clearWeekAction,
  copyLastWeekAction,
  randomFillAction,
  putBackPlanEntryAction,
  removePlanEntryAction,
  setPlanEntryEatenAction,
  updatePlanEntryAction,
} from '@/app/plan/actions'

const told = () => vi.mocked(notifyRoom).mock.calls.map(([what]) => what)
// notifyRoom given a function works out what to say later; this is what it says.
async function said(i = 0) {
  const what = told()[i]
  return typeof what === 'function' ? what() : what
}

beforeEach(() => void vi.clearAllMocks())
afterEach(() => void vi.useRealTimers())

describe('the shopping list tells the room', () => {
  it('when an item is added to a room’s list', async () => {
    await addShoppingItemAction('r1', { name: ' eggs ', isFood: true, quantity: null, unit: null })
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'listItem', item: 'eggs' } }])
  })

  it('when a room recipe’s ingredients go on the list', async () => {
    vi.mocked(addRecipeToList).mockResolvedValue({ roomId: 'r1', title: 'Mapo tofu' })
    await addToListAction('rec1', 4)
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'listRecipe', recipe: 'Mapo tofu' } }])
  })

  it('when only what’s missing of one does, unless it’s all there already', async () => {
    vi.mocked(addMissingToList).mockResolvedValue({ roomId: 'r1', title: 'Mapo tofu', added: 2 })
    expect(await addMissingAction('rec1', ['tofu', 'leek'])).toEqual({ added: 2 })
    expect(addMissingToList).toHaveBeenCalledWith('rec1', ['tofu', 'leek'])
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'listRecipe', recipe: 'Mapo tofu' } }])
    vi.mocked(addMissingToList).mockResolvedValue({ roomId: 'r1', title: 'Mapo tofu', added: 0 })
    expect(await addMissingAction('rec1', ['tofu'])).toEqual({ added: 0 })
    vi.mocked(addMissingToList).mockResolvedValue(null)
    expect(await addMissingAction('rec1', ['tofu'])).toEqual({ error: 'plan.recipeGone' })
    for (const foods of [[], null, 'tofu']) await expect(addMissingAction('rec1', foods as never)).rejects.toThrow()
    expect(told()).toHaveLength(1)
  })

  it('when the shop is done, with how many items were bought', async () => {
    vi.mocked(completeShopping).mockResolvedValue({ saved: 3, cleared: 5 })
    await completeShoppingAction('r1')
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'listDone', n: 5 } }])
  })

  it('and passes your own list on too, where notifyRoom tells no one', async () => {
    await addShoppingItemAction(null, { name: 'eggs', isFood: true, quantity: null, unit: null })
    expect(told()).toEqual([{ roomId: null, change: { kind: 'listItem', item: 'eggs' } }])
  })

  it('but not for a tick, a removal, clearing the list, or finishing with nothing ticked', async () => {
    await toggleItemAction('it1', true)
    await removeItemAction('it1')
    await clearShoppingListAction('r1')
    vi.mocked(completeShopping).mockResolvedValue({ saved: 0, cleared: 0 })
    await completeShoppingAction('r1')
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  it('nor for an item that wasn’t added', async () => {
    await addShoppingItemAction('r1', { name: '   ', isFood: true, quantity: null, unit: null })
    expect(notifyRoom).not.toHaveBeenCalled()
  })
})

describe('the plan tells the room', () => {
  const meal = { recipeId: 'rec1', planDate: '2026-11-03', slot: 'dinner', servings: 2, roomId: 'r1' }

  it('when a meal is planned, named once the response has gone', async () => {
    vi.mocked(getRecipeTitle).mockResolvedValue('Mapo tofu')
    await addPlanEntryAction(meal)
    expect(getRecipeTitle).not.toHaveBeenCalled()
    expect(await said()).toEqual({ roomId: 'r1', change: { kind: 'planAdded', recipe: 'Mapo tofu', date: '2026-11-03', slot: 'dinner' } })
  })

  it('not for a meal on your own plan, or one that failed to save', async () => {
    await addPlanEntryAction({ ...meal, roomId: null })
    vi.mocked(addPlanEntry).mockRejectedValueOnce(new Error('db down'))
    await expect(addPlanEntryAction(meal)).rejects.toThrow('db down')
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  it('when a meal moves', async () => {
    vi.mocked(getPlanEntryForNotice).mockResolvedValue({ roomId: 'r1', recipe: 'Mapo tofu', date: '2026-11-03', slot: 'dinner' })
    await updatePlanEntryAction('m1', { planDate: '2026-11-05', slot: 'lunch' })
    expect(await said()).toEqual({ roomId: 'r1', change: { kind: 'planMoved', recipe: 'Mapo tofu', date: '2026-11-05', slot: 'lunch' } })
  })

  it('not when the meal turns out to be gone', async () => {
    vi.mocked(updatePlanEntry).mockResolvedValueOnce(false)
    expect(await updatePlanEntryAction('m1', { planDate: '2026-11-05', slot: 'lunch' })).toEqual({ error: 'plan.mealGone' })
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  const congee = {
    id: 'm1', user_id: 'u1', room_id: 'r1', recipe_id: 'rec2', plan_date: '2026-11-08', meal_slot: 'breakfast' as const, servings: 2, note: null,
    eaten_at: null, created_at: '2026-11-01T08:00:00Z', recipe_title: 'Congee' as string | null,
  }

  // What's said of a meal taken off a while ago: nothing till then.
  async function saidInTime() {
    vi.useFakeTimers()
    const say = vi.fn()
    void said().then(say)
    await vi.advanceTimersByTimeAsync(UNDO_MS)
    expect(say).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(say).toHaveBeenCalledTimes(1)
    return say.mock.calls[0][0]
  }

  it('when a meal is taken off, once it’s too late to undo that', async () => {
    vi.mocked(removePlanEntry).mockResolvedValue(congee)
    vi.mocked(getPlanEntryForNotice).mockResolvedValue(null)
    expect(await removePlanEntryAction('m1')).toEqual({ meal: congee })
    expect(await saidInTime()).toEqual({ roomId: 'r1', change: { kind: 'planRemoved', recipe: 'Congee', date: '2026-11-08', slot: 'breakfast' } })
  })

  it('nothing of one that’s back by then, which isn’t news either', async () => {
    vi.mocked(removePlanEntry).mockResolvedValue(congee)
    vi.mocked(getPlanEntryForNotice).mockResolvedValue({ roomId: 'r1', recipe: 'Congee', date: '2026-11-08', slot: 'breakfast' })
    await removePlanEntryAction('m1')
    await putBackPlanEntryAction(congee)
    expect(notifyRoom).toHaveBeenCalledTimes(1)
    expect(getPlanEntryForNotice).not.toHaveBeenCalled()
    expect(await saidInTime()).toBeNull()
    expect(getPlanEntryForNotice).toHaveBeenCalledWith('m1')
  })

  it('without waiting for it where there’s no room, or when it had gone already', async () => {
    vi.mocked(removePlanEntry).mockResolvedValueOnce({ ...congee, room_id: null })
    await removePlanEntryAction('m1')
    vi.mocked(removePlanEntry).mockResolvedValueOnce(null)
    expect(await removePlanEntryAction('m1')).toEqual({})
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  it('of one whose recipe has gone, without a name', async () => {
    vi.mocked(removePlanEntry).mockResolvedValue({ ...congee, recipe_title: null })
    vi.mocked(getPlanEntryForNotice).mockResolvedValue(null)
    await removePlanEntryAction('m1')
    expect(await saidInTime()).toMatchObject({ change: { kind: 'planRemoved', recipe: '' } })
  })

  it('when last week is copied over, with how many meals came', async () => {
    vi.mocked(copyPreviousWeek).mockResolvedValue({ found: 5, ids: ['a', 'b', 'c'] })
    await copyLastWeekAction('2026-11-02', 'r1')
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'planCopied', n: 3, week: '2026-11-02' } }])
  })

  it('not when copying brought nothing', async () => {
    vi.mocked(copyPreviousWeek).mockResolvedValue({ found: 5, ids: [] })
    await copyLastWeekAction('2026-11-02', 'r1')
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  it('when the week is filled at random, with how many meals came', async () => {
    vi.mocked(fillWeekAtRandom).mockResolvedValue({ ids: ['a', 'b', 'c', 'd'], recipes: 9, home: 0 })
    await randomFillAction('2026-11-02', 'r1', { perMeal: 2, slots: ['dinner'], days: ['2026-11-02', '2026-11-03'] })
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'planFilled', n: 4, week: '2026-11-02' } }])
  })

  it('not when every meal had enough and nothing was added', async () => {
    vi.mocked(fillWeekAtRandom).mockResolvedValue({ ids: [], recipes: 9, home: 0 })
    await randomFillAction('2026-11-02', 'r1', { perMeal: 2, slots: ['dinner'], days: ['2026-11-02'] })
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  it('when the whole week is deleted, with how many meals went', async () => {
    vi.mocked(clearWeek).mockResolvedValue({ removed: 14 })
    await clearWeekAction('2026-11-02', 'r1')
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'planCleared', n: 14, week: '2026-11-02' } }])
  })

  it('not when the week had nothing on it to delete', async () => {
    vi.mocked(clearWeek).mockResolvedValue({ removed: 0 })
    await clearWeekAction('2026-11-02', 'r1')
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  it('when the week’s meals go on the shopping list', async () => {
    vi.mocked(addWeekToShoppingList).mockResolvedValue({ meals: 4, missing: 0 })
    await addWeekToShoppingListAction('2026-11-02', 'r1')
    expect(told()).toEqual([{ roomId: 'r1', change: { kind: 'listWeek' } }])
  })

  it('but not for servings or ticking a meal as eaten', async () => {
    await updatePlanEntryAction('m1', { servings: 3, note: 'extra' })
    await setPlanEntryEatenAction('m1', true)
    expect(notifyRoom).not.toHaveBeenCalled()
  })
})
