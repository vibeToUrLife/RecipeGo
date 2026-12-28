import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/data/pantry', () => ({ addPantryItem: vi.fn(), removePantryItem: vi.fn(), setPantryAmount: vi.fn(), copyPantryToRoom: vi.fn() }))
import { revalidatePath } from 'next/cache'
import { copyMyPantryAction, setPantryAmountAction, setPantryItemAction } from '@/app/cook/actions'
import { addPantryItem, copyPantryToRoom, removePantryItem, setPantryAmount } from '@/lib/data/pantry'

beforeEach(() => vi.clearAllMocks())

describe('what there is at home', () => {
  // What was bought for a recipe goes there under the recipe's name for it.
  it('can go again, or get an amount, however long its name', async () => {
    const long = 'a very long ingredient '.repeat(15).trim()
    await setPantryItemAction(null, long, false)
    expect(removePantryItem).toHaveBeenCalledWith(null, long)
    await setPantryAmountAction(null, long, ' half ')
    expect(setPantryAmount).toHaveBeenCalledWith(null, long, 'half')
  })

  it('takes nothing without a name', async () => {
    await expect(setPantryItemAction(null, '  ', true)).rejects.toThrow()
    await expect(setPantryAmountAction('room-1', '', '2')).rejects.toThrow()
    expect(addPantryItem).not.toHaveBeenCalled()
    expect(setPantryAmount).not.toHaveBeenCalled()
  })

  it('takes an amount of a few words, or none', async () => {
    await setPantryAmountAction(null, 'rice', '  ')
    expect(setPantryAmount).toHaveBeenCalledWith(null, 'rice', null)
    await expect(setPantryAmountAction(null, 'rice', 'x'.repeat(101))).rejects.toThrow()
  })

  it.each([
    ['something new', () => setPantryItemAction('room-1', ' eggs ', true), addPantryItem, ['room-1', 'eggs']],
    ['something used up', () => setPantryItemAction('room-1', 'eggs', false), removePantryItem, ['room-1', 'eggs']],
    ['how much is left', () => setPantryAmountAction('room-1', 'eggs', '3'), setPantryAmount, ['room-1', 'eggs', '3']],
    ['what one has oneself', () => copyMyPantryAction('room-1'), copyPantryToRoom, ['room-1']],
  ])('goes to the room it’s for, and every page is drawn anew: %s', async (_what, change, told, args) => {
    expect(await change()).toEqual({})
    expect(told).toHaveBeenCalledWith(...args)
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })
})
