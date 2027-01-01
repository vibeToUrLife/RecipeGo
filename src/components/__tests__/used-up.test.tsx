import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, toast } from 'sonner'
import { addToHomeAction, usedUpAction } from '@/app/cook/actions'
import { askUsedUp, mealTicked } from '@/components/used-up'
import type { UsedThing } from '@/lib/cook/match'

vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/app/cook/actions', () => ({ addToHomeAction: vi.fn(), usedUpAction: vi.fn() }))

// By the names it's there under, each with its amount.
const thing = (name: string, rows: Record<string, string | null> = { [name]: null }): UsedThing => ({
  name, amount: Object.values(rows).filter(Boolean).join(' + '), rows: Object.entries(rows).map(([its, amount]) => ({ name: its, amount })),
})
const eggs = thing('鸡蛋', { 鸡蛋: '6个', eggs: null }), tomato = thing('番茄'), leek = thing('葱')

const groups = () => screen.queryAllByRole('group', { name: 'cook.usedUpAsk' })
// What's asked about, a * on what's been tapped.
const things = (at = 0) => within(groups()[at]).getAllByRole('button').map((b) => `${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}${b.textContent}`)
const tap = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })) })
// Ticked, and the server says what it took.
const eat = (roomId: string | null, meal: string, used: UsedThing[]) => {
  mealTicked(roomId, meal, true)
  askUsedUp(roomId, meal, used)
}
// Toasts come and go a moment after they're told to, and React sees to it at the
// end of each second here.
const pass = async (ms = 1000) => {
  for (let left = ms; left > 0; left -= 1000) await act(() => vi.advanceTimersByTimeAsync(Math.min(left, 1000)))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, addListener: () => {} }))
  for (const action of [addToHomeAction, usedUpAction]) vi.mocked(action).mockReset().mockResolvedValue({})
  render(<Toaster />)
})
afterEach(async () => {
  await pass(20_000)
  expect(groups()).toEqual([])
  toast.dismiss()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('what’s used up, once a meal has been eaten', () => {
  it('is taken off the ingredients at home with a tap, under all its names, and put back with another', async () => {
    eat('room-1', 'm1', [eggs, tomato])
    await pass(3000)
    expect(things()).toEqual(['鸡蛋6个', '番茄'])
    await tap('鸡蛋6个')
    expect(usedUpAction).toHaveBeenCalledExactlyOnceWith('room-1', ['鸡蛋', 'eggs'])
    expect(things()).toEqual(['*鸡蛋6个', '番茄'])
    await tap('鸡蛋6个')
    expect(addToHomeAction).toHaveBeenCalledExactlyOnceWith('room-1', [{ name: '鸡蛋', amount: '6个' }, { name: 'eggs', amount: null }])
    expect(things()).toEqual(['鸡蛋6个', '番茄'])
  })

  it('isn’t asked about when it took nothing there is at home', async () => {
    eat(null, 'm1', [])
    await pass(3000)
    expect(groups()).toEqual([])
  })

  it('stays when that couldn’t be saved, and says so', async () => {
    vi.mocked(usedUpAction).mockRejectedValue(new Error('no signal'))
    eat(null, 'm1', [tomato])
    await pass(3000)
    await tap('番茄')
    await pass()
    expect(things()).toEqual(['番茄'])
    expect(screen.getByText('cook.saveFailed')).toBeInTheDocument()
  })

  // Each went back to what it was before that tap: the last of them, to used up.
  it('is there still when two taps on it both fail, however late they do', async () => {
    const failing: (() => void)[] = []
    for (const action of [addToHomeAction, usedUpAction]) vi.mocked(action).mockImplementation(() => new Promise((_, no) => { failing.push(() => no(new Error('no signal'))) }))
    eat(null, 'm1', [tomato])
    await pass(3000)
    await tap('番茄')
    await tap('番茄')
    expect(things()).toEqual(['番茄'])
    for (const fail of failing) await act(async () => fail())
    expect(things()).toEqual(['番茄'])
  })

  it('goes back to what the server said last when only the second fails', async () => {
    eat(null, 'm1', [tomato])
    await pass(3000)
    await tap('番茄')
    vi.mocked(addToHomeAction).mockRejectedValue(new Error('no signal'))
    await tap('番茄')
    expect(things()).toEqual(['*番茄'])
  })

  // It comes up over the plan: a tap meant for the next meal's ✓ took the food off.
  it('waits for the last of several meals to be ticked, and is asked once for all', async () => {
    eat(null, 'm1', [eggs, tomato])
    for (const [meal, used] of [['m2', [leek]], ['m3', [tomato]]] as const) {
      await pass(900)
      expect(groups()).toEqual([])
      eat(null, meal, [...used])
    }
    await pass(1300)
    expect(groups()).toEqual([])
    await pass(1200)
    expect(groups()).toHaveLength(1)
    expect(things()).toEqual(['鸡蛋6个', '番茄', '葱'])
  })

  it('waits for ticks on meals that took nothing, too', async () => {
    eat(null, 'm1', [eggs])
    await pass(1000)
    mealTicked(null, 'm2', true)
    await pass(1000)
    expect(groups()).toEqual([])
    await pass(1500)
    expect(things()).toEqual(['鸡蛋6个'])
  })

  // Ticked by having cooked it, which is said first.
  it('waits for as long as it’s told to', async () => {
    mealTicked(null, 'm1', true, 5000)
    askUsedUp(null, 'm1', [eggs])
    await pass(4500)
    expect(groups()).toEqual([])
    await pass(1500)
    expect(things()).toEqual(['鸡蛋6个'])
  })

  it('takes no taps for a moment as it comes up, or grows', async () => {
    eat(null, 'm1', [eggs])
    await act(() => vi.advanceTimersByTimeAsync(1600))
    await tap('鸡蛋6个')
    await tap('common.close')
    expect(usedUpAction).not.toHaveBeenCalled()
    expect(things()).toEqual(['鸡蛋6个'])
    await pass()
    await tap('鸡蛋6个')
    expect(usedUpAction).toHaveBeenCalledTimes(1)

    eat(null, 'm2', [leek])
    await act(() => vi.advanceTimersByTimeAsync(1600))
    expect(things()).toEqual(['*鸡蛋6个', '葱'])
    await tap('葱')
    expect(usedUpAction).toHaveBeenCalledTimes(1)
    await pass()
    await tap('葱')
    expect(usedUpAction).toHaveBeenLastCalledWith(null, ['葱'])
  })

  it('is asked in one go for a meal ticked later, each thing once, as it was tapped already', async () => {
    eat(null, 'm1', [eggs, tomato])
    await pass(3000)
    await tap('番茄')
    eat(null, 'm2', [leek, tomato])
    await pass(3000)
    expect(groups()).toHaveLength(1)
    expect(things()).toEqual(['鸡蛋6个', '*番茄', '葱'])
  })

  it('isn’t asked about a meal that wasn’t eaten after all', async () => {
    eat(null, 'm1', [eggs])
    eat(null, 'm2', [leek])
    mealTicked(null, 'm1', false)
    await pass(3000)
    expect(things()).toEqual(['葱'])
    mealTicked('room-1', 'm2', false)
    mealTicked(null, 'm3', false)
    await pass(3000)
    expect(things()).toEqual(['葱'])
    mealTicked(null, 'm2', false)
    await pass(2000)
    expect(groups()).toEqual([])
    // Nor if it's unticked before it was asked. Eaten once more, it is.
    eat(null, 'm2', [leek])
    mealTicked(null, 'm2', false)
    await pass(3000)
    expect(groups()).toEqual([])
    eat(null, 'm2', [leek])
    await pass(3000)
    expect(things()).toEqual(['葱'])
  })

  it('is asked for each room’s ingredients apart', async () => {
    eat(null, 'm1', [eggs])
    eat('room-1', 'm2', [leek])
    await pass(3000)
    expect(groups()).toHaveLength(2)
    await tap('葱')
    expect(usedUpAction).toHaveBeenCalledExactlyOnceWith('room-1', ['葱'])
  })

  it('goes by itself some time after the last tap, but not from under the mouse, and at once when closed', async () => {
    eat(null, 'm1', [eggs, tomato])
    await pass(14_000)
    await tap('番茄')
    await pass(14_000)
    expect(groups()).toHaveLength(1)
    const box = groups()[0].parentElement!
    fireEvent.pointerEnter(box, { pointerType: 'mouse' })
    await pass(60_000)
    expect(groups()).toHaveLength(1)
    fireEvent.pointerLeave(box)
    await pass(17_000)
    expect(groups()).toEqual([])

    eat(null, 'm1', [eggs])
    await pass(3000)
    await tap('common.close')
    await pass(2000)
    expect(groups()).toEqual([])
  })
})
