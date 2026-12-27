import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/data/pantry', () => ({ addPantryItem: vi.fn(), removePantryItem: vi.fn(), setPantryAmount: vi.fn() }))
import { setPantryAmountAction, setPantryItemAction } from '@/app/cook/actions'
import { addPantryItem, removePantryItem, setPantryAmount } from '@/lib/data/pantry'

beforeEach(() => vi.clearAllMocks())

describe('what you have at home', () => {
  // What was bought for a recipe goes there under the recipe's name for it.
  it('can go again, or get an amount, however long its name', async () => {
    const long = 'a very long ingredient '.repeat(15).trim()
    await setPantryItemAction(long, false)
    expect(removePantryItem).toHaveBeenCalledWith(long)
    await setPantryAmountAction(long, ' half ')
    expect(setPantryAmount).toHaveBeenCalledWith(long, 'half')
  })

  it('takes nothing without a name', async () => {
    await expect(setPantryItemAction('  ', true)).rejects.toThrow()
    await expect(setPantryAmountAction('', '2')).rejects.toThrow()
    expect(addPantryItem).not.toHaveBeenCalled()
    expect(setPantryAmount).not.toHaveBeenCalled()
  })

  it('takes an amount of a few words, or none', async () => {
    await setPantryAmountAction('rice', '  ')
    expect(setPantryAmount).toHaveBeenCalledWith('rice', null)
    await expect(setPantryAmountAction('rice', 'x'.repeat(101))).rejects.toThrow()
  })
})
