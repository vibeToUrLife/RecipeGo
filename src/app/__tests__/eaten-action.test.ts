import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/push/send', () => ({ notifyRoom: vi.fn(), pushConfigured: () => false }))
vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string) => k }))
vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn() }))
vi.mock('@/lib/data/pantry', () => ({ atHomeOf: vi.fn() }))
vi.mock('@/lib/data/meal-plan', () => ({ setPlanEntryEaten: vi.fn(), usedByMeal: vi.fn() }))

import { revalidatePath } from 'next/cache'
import { getPlannedRecipeAction, setPlanEntryEatenAction } from '@/app/plan/actions'
import { setPlanEntryEaten, usedByMeal } from '@/lib/data/meal-plan'
import { atHomeOf } from '@/lib/data/pantry'
import { getRecipe } from '@/lib/data/recipes'

const used = [{ name: 'Eggs', amount: '6', rows: [{ name: 'eggs', amount: '6' }] }]

beforeEach(() => {
  vi.mocked(setPlanEntryEaten).mockReset().mockResolvedValue(true)
  vi.mocked(usedByMeal).mockReset().mockResolvedValue(used)
})

it('says what an eaten meal took of what’s at home, but not one that’s unticked', async () => {
  expect(await setPlanEntryEatenAction('m1', true)).toEqual({ used })
  expect(setPlanEntryEaten).toHaveBeenCalledWith('m1', true)
  expect(await setPlanEntryEatenAction('m1', false)).toEqual({})
  expect(usedByMeal).toHaveBeenCalledExactlyOnceWith('m1')
  expect(revalidatePath).toHaveBeenCalledTimes(2)
})

it('says when the meal has gone, and asks nothing', async () => {
  vi.mocked(setPlanEntryEaten).mockResolvedValue(false)
  expect(await setPlanEntryEatenAction('m1', true)).toEqual({ error: 'plan.mealGone' })
  expect(usedByMeal).not.toHaveBeenCalled()
})

// The tick is saved by then, and stays.
it('asks nothing when it can’t be told', async () => {
  vi.mocked(usedByMeal).mockRejectedValue(new Error('the database had a moment'))
  expect(await setPlanEntryEatenAction('m1', true)).toEqual({ used: [] })
})

it('hands a planned recipe over with what there is at home of its ingredients', async () => {
  const recipe = { id: 'r1', room_id: 'room-1', title: 'Laksa' } as Awaited<ReturnType<typeof getRecipe>>
  const atHome = new Map([['prawns', [{ name: 'Prawns', amount: '', foods: ['prawn'], keys: ['prawn'], names: ['prawns'] }]]])
  vi.mocked(getRecipe).mockResolvedValue(recipe)
  vi.mocked(atHomeOf).mockResolvedValue(atHome)
  expect(await getPlannedRecipeAction('r1')).toEqual({ ...recipe, atHome })
  expect(atHomeOf).toHaveBeenCalledExactlyOnceWith(recipe)
  vi.mocked(getRecipe).mockResolvedValue(null)
  expect(await getPlannedRecipeAction('r1')).toBeNull()
})
