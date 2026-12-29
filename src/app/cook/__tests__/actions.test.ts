import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/data/pantry', () => ({ addToPantry: vi.fn(), removeFromPantry: vi.fn(), setPantryAmount: vi.fn(), copyPantryToRoom: vi.fn() }))
import { revalidatePath } from 'next/cache'
import { addToHomeAction, addTypedAction, copyMyPantryAction, setPantryAmountAction, usedUpAction } from '@/app/cook/actions'
import { addToPantry, copyPantryToRoom, removeFromPantry, setPantryAmount } from '@/lib/data/pantry'

beforeEach(() => vi.clearAllMocks())

describe('what there is at home', () => {
  // What was bought for a recipe goes there under the recipe's name for it.
  it('can go again, or get an amount, however long its name', async () => {
    const long = 'a very long ingredient '.repeat(15).trim()
    await usedUpAction(null, [long])
    expect(removeFromPantry).toHaveBeenCalledWith(null, [long])
    await setPantryAmountAction(null, long, ' half ')
    expect(setPantryAmount).toHaveBeenCalledWith(null, long, 'half')
  })

  it('takes nothing without a name, nor with one of several missing', async () => {
    await expect(addToHomeAction(null, [{ name: 'eggs', amount: null }, { name: '  ', amount: null }])).rejects.toThrow()
    await expect(usedUpAction(null, ['eggs', ''])).rejects.toThrow()
    await expect(setPantryAmountAction('room-1', '', '2')).rejects.toThrow()
    for (const told of [addToPantry, removeFromPantry, setPantryAmount]) expect(told).not.toHaveBeenCalled()
  })

  // The server is sent whatever someone likes to send it.
  it('takes no more at once than can be typed, and nothing but a list of them', async () => {
    const eggs = { name: 'eggs', amount: null }
    for (const things of [[], Array(201).fill(eggs), null, 'eggs', { length: 1, 0: eggs }]) {
      await expect(addToHomeAction(null, things as never)).rejects.toThrow()
      await expect(usedUpAction(null, things as never)).rejects.toThrow()
    }
    expect(addToPantry).not.toHaveBeenCalled()
    expect(removeFromPantry).not.toHaveBeenCalled()
  })

  it('takes what’s typed apart, and says what each thing is there as', async () => {
    expect(await addTypedAction('room-1', ' 冷冻 虾仁 一包、Eggs milk butter')).toEqual({ names: ['冷冻 虾仁', 'eggs', 'milk', 'butter'] })
    expect(addToPantry).toHaveBeenCalledExactlyOnceWith('room-1', [{ name: '冷冻 虾仁', amount: '一包' }, { name: 'Eggs', amount: null }, { name: 'milk', amount: null }, { name: 'butter', amount: null }])
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('takes no more of that than the field does, and nothing without a thing in it', async () => {
    for (const typed of ['', ' 、', '500g', '蛋'.repeat(501), null, ['鸡蛋']]) await expect(addTypedAction(null, typed as never)).rejects.toThrow()
    expect(addToPantry).not.toHaveBeenCalled()
    await addTypedAction(null, '蛋、'.repeat(200))
    expect(addToPantry).toHaveBeenCalledTimes(1)
  })

  it('takes an amount of a few words, or none', async () => {
    await setPantryAmountAction(null, 'rice', '  ')
    expect(setPantryAmount).toHaveBeenCalledWith(null, 'rice', null)
    await expect(setPantryAmountAction(null, 'rice', 'x'.repeat(101))).rejects.toThrow()
    await expect(addToHomeAction(null, [{ name: 'rice', amount: 'x'.repeat(101) }])).rejects.toThrow()
    await addToHomeAction(null, [{ name: 'rice', amount: ' ' }, { name: 'milk' } as never])
    expect(addToPantry).toHaveBeenCalledExactlyOnceWith(null, [{ name: 'rice', amount: null }, { name: 'milk', amount: null }])
  })

  it.each([
    ['something new', () => addToHomeAction('room-1', [{ name: ' eggs ', amount: ' 6 ' }]), addToPantry, ['room-1', [{ name: 'eggs', amount: '6' }]]],
    ['something used up', () => usedUpAction('room-1', ['eggs', '鸡蛋']), removeFromPantry, ['room-1', ['eggs', '鸡蛋']]],
    ['how much is left', () => setPantryAmountAction('room-1', 'eggs', '3'), setPantryAmount, ['room-1', 'eggs', '3']],
    ['what one has oneself', () => copyMyPantryAction('room-1'), copyPantryToRoom, ['room-1']],
  ])('goes to the room it’s for, and every page is drawn anew: %s', async (_what, change, told, args) => {
    expect(await change()).toEqual({})
    expect(told).toHaveBeenCalledWith(...args)
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })
})
