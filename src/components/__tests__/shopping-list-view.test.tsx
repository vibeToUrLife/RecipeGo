import { render, screen, waitFor, within, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ShoppingListView } from '@/components/shopping-list-view'
import {
  clearShoppingListAction,
  completeShoppingAction,
  removeItemAction,
  stepItemQuantityAction,
  toggleItemAction,
  updateItemNameAction,
  updateItemQuantityAction,
  addShoppingItemAction,
} from '@/app/shopping-list/actions'
import { catchUp } from '@/lib/catch-up'
import { usedUpAction } from '@/app/cook/actions'
import { atHomeFor } from '@/lib/cook/at-home'
import { toast } from 'sonner'
import type { ShoppingListRow } from '@/lib/data/shopping'
import { forgetTick, rememberTick, unsentTicks } from '@/lib/offline-list'
import { isUuid } from '@/lib/is-uuid'
import { LEAVING } from '@/lib/leaving'

vi.mock('server-only', () => ({}))
vi.mock('@/components/i18n-provider', () => ({
  useLocale: () => 'en',
  useT: () => (k: string, values?: { n?: number; amount?: string; name?: string }) =>
    (k === 'shop.clearBody' ? `${values?.n} to go` : k === 'shop.left' ? `${k} ${values?.n}` : k === 'shop.atHomeAmount' ? `${k} ${values?.amount}`
      : k === 'shop.usedUpOne' ? `${k} ${values?.name}` : k === 'common.comma' ? ', ' : k),
}))
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/app/cook/actions', () => ({ usedUpAction: vi.fn() }))
vi.mock('@/app/shopping-list/actions', () => ({
  toggleItemAction: vi.fn(),
  removeItemAction: vi.fn(),
  completeShoppingAction: vi.fn(),
  clearShoppingListAction: vi.fn(),
  addShoppingItemAction: vi.fn(),
  stepItemQuantityAction: vi.fn(),
  updateItemQuantityAction: vi.fn(),
  updateItemNameAction: vi.fn(),
}))

const row = (over: Partial<ShoppingListRow> = {}): ShoppingListRow => ({
  id: 'it1',
  name: 'carrot',
  total_quantity: 2,
  unit: null,
  category: 'Produce',
  checked: false,
  source_recipe_ids: [],
  is_food: true,
  room_id: null,
  ...over,
})

beforeEach(() => {
  vi.mocked(updateItemNameAction).mockReset()
  vi.mocked(updateItemNameAction).mockResolvedValue({})
  vi.mocked(updateItemQuantityAction).mockReset()
  vi.mocked(updateItemQuantityAction).mockResolvedValue({})
  vi.mocked(stepItemQuantityAction).mockReset().mockResolvedValue({})
  vi.mocked(clearShoppingListAction).mockReset()
  vi.mocked(clearShoppingListAction).mockResolvedValue({})
  vi.mocked(toast.error).mockClear()
})

// The name reads as a button until it's clicked; the field carries an aria-label.
const nameButton = (text: string) => screen.getByRole('button', { name: text })
const nameField = () => screen.getByLabelText('shop.editName')

async function renameTo(from: string, to: string, key = '{Enter}') {
  await userEvent.click(nameButton(from))
  const field = nameField()
  await userEvent.clear(field)
  await userEvent.type(field, `${to}${key}`)
}

// Holds the rename in flight so the optimistic list can be inspected before
// useOptimistic hands back to the (unchanged, in a test) server state.
function pendingRename() {
  let release!: () => void
  vi.mocked(updateItemNameAction).mockImplementation(
    () => new Promise((res) => { release = () => res({}) }),
  )
  return async () => { await act(async () => { release() }) }
}

describe('ShoppingListView inline rename', () => {
  it('turns the name into a field on click and saves it on Enter', async () => {
    const { rerender } = render(<ShoppingListView items={[row()]} />)
    expect(screen.queryByLabelText('shop.editName')).toBeNull()

    await renameTo('carrot', 'potato')

    await waitFor(() => expect(updateItemNameAction).toHaveBeenCalledWith('it1', 'potato'))
    // Field closes again once committed…
    await waitFor(() => expect(screen.queryByLabelText('shop.editName')).toBeNull())
    // …and the revalidated list from the server is what the row settles on.
    rerender(<ShoppingListView items={[row({ name: 'potato' })]} />)
    expect(nameButton('potato')).toBeInTheDocument()
  })

  it('re-files a renamed food item under its new aisle right away', async () => {
    const finish = pendingRename()
    render(<ShoppingListView items={[row()]} />)
    expect(screen.getByRole('heading', { name: 'aisle.Produce' })).toBeInTheDocument()

    await renameTo('carrot', 'chicken thigh')

    // Optimistic: the row moves aisle without waiting on the server.
    const meat = await screen.findByRole('heading', { name: 'aisle.Meat & Seafood' })
    expect(within(meat.closest('section')!).getByRole('button', { name: 'chicken thigh' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'aisle.Produce' })).toBeNull()
    await finish()
  })

  it('leaves a daily item where it is — those are always Other', async () => {
    const finish = pendingRename()
    render(<ShoppingListView items={[row({ name: 'bin bags', is_food: false, category: 'Other' })]} />)

    await renameTo('bin bags', 'milk bottles')

    await waitFor(() => expect(nameButton('milk bottles')).toBeInTheDocument())
    // The "milk" keyword must not drag a non-food row into Dairy & Eggs.
    expect(screen.queryByRole('heading', { name: 'aisle.Dairy & Eggs' })).toBeNull()
    expect(screen.getByText('shop.dailyHeading')).toBeInTheDocument()
    await finish()
  })

  it('reverts on Escape without saving', async () => {
    render(<ShoppingListView items={[row()]} />)
    await renameTo('carrot', 'potato', '{Escape}')

    await waitFor(() => expect(nameButton('carrot')).toBeInTheDocument())
    expect(updateItemNameAction).not.toHaveBeenCalled()
  })

  it('refuses to blank out a name', async () => {
    render(<ShoppingListView items={[row()]} />)
    await userEvent.click(nameButton('carrot'))
    await userEvent.clear(nameField())
    await userEvent.tab() // blur commits

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.enterName'))
    expect(updateItemNameAction).not.toHaveBeenCalled()
    expect(nameButton('carrot')).toBeInTheDocument()
  })

  it('does not call the server when the name is unchanged', async () => {
    render(<ShoppingListView items={[row()]} />)
    await userEvent.click(nameButton('carrot'))
    await userEvent.tab()

    await waitFor(() => expect(nameButton('carrot')).toBeInTheDocument())
    expect(updateItemNameAction).not.toHaveBeenCalled()
  })

  it('keeps the checked row struck through while it is still editable', async () => {
    render(<ShoppingListView items={[row({ checked: true })]} />)
    expect(nameButton('carrot')).toHaveClass('line-through')
    await userEvent.click(nameButton('carrot'))
    expect(nameField()).toBeInTheDocument()
  })
})

describe('ShoppingListView clear all', () => {
  const twoRows = [
    row(),
    row({ id: 'it2', name: 'bin bags', is_food: false, category: 'Other', checked: true }),
  ]
  const clearAll = () => screen.getByRole('button', { name: 'shop.clearAll' })
  const confirm = () => screen.getByRole('button', { name: 'shop.clearConfirm' })

  it('asks first, then empties the whole list, ticked or not', async () => {
    let release!: () => void
    vi.mocked(clearShoppingListAction).mockImplementation(
      () => new Promise((res) => { release = () => res({}) }),
    )
    const { rerender } = render(<ShoppingListView items={twoRows} />)

    await userEvent.click(clearAll())
    const dialog = screen.getByRole('dialog', { name: 'shop.clearTitle' })
    expect(dialog).toHaveTextContent('2 to go')
    expect(dialog).not.toHaveTextContent('shop.clearRoom')
    expect(clearShoppingListAction).not.toHaveBeenCalled()

    await userEvent.click(confirm())
    expect(clearShoppingListAction).toHaveBeenCalledWith(null)
    // Optimistic: the list empties without waiting on the server.
    expect(screen.getByText('shop.empty')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'carrot' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'bin bags' })).toBeNull()

    await act(async () => { release() })
    rerender(<ShoppingListView items={[]} />)
    expect(screen.getByText('shop.empty')).toBeInTheDocument()
  })

  it("clears the room's list on a room page", async () => {
    render(<ShoppingListView items={[row({ room_id: 'room-1' })]} roomId="room-1" />)
    await userEvent.click(clearAll())
    expect(screen.getByRole('dialog')).toHaveTextContent('shop.clearRoom') // it goes for everyone in it
    await userEvent.click(confirm())
    expect(clearShoppingListAction).toHaveBeenCalledWith('room-1')
  })

  it('backs out on Cancel', async () => {
    render(<ShoppingListView items={twoRows} />)
    await userEvent.click(clearAll())
    const cancel = screen.getByRole('button', { name: 'common.cancel' })
    expect(cancel).toHaveFocus() // the safe choice, not the destructive one
    await userEvent.click(cancel)

    expect(clearShoppingListAction).not.toHaveBeenCalled()
    expect(clearAll()).toBeInTheDocument()
    expect(nameButton('carrot')).toBeInTheDocument()
  })

  it('brings the items back and says so when clearing fails', async () => {
    vi.mocked(clearShoppingListAction).mockRejectedValue(new Error('offline'))
    render(<ShoppingListView items={twoRows} />)
    await userEvent.click(clearAll())
    await userEvent.click(confirm())

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.clearFailed'))
    expect(await screen.findByRole('button', { name: 'carrot' })).toBeInTheDocument()
    expect(nameButton('bin bags')).toBeInTheDocument()
  })

  it('is not offered when the list is already empty', () => {
    render(<ShoppingListView items={[]} />)
    expect(screen.queryByRole('button', { name: 'shop.clearAll' })).toBeNull()
  })
})

describe('ShoppingListView quantity − / +', () => {
  const minus = () => screen.getByRole('button', { name: 'shop.decQtyAria' })
  const plus = () => screen.getByRole('button', { name: 'shop.incQtyAria' })
  const qtyField = () => screen.getByLabelText('shop.editQtyAria')

  it('+ adds one, shows it at once and saves it', async () => {
    let release!: () => void
    vi.mocked(stepItemQuantityAction).mockImplementation(
      () => new Promise((res) => { release = () => res({}) }),
    )
    render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)

    await userEvent.click(plus())

    expect(stepItemQuantityAction).toHaveBeenCalledWith('it1', 1)
    expect(qtyField()).toHaveValue(3)
    await act(async () => { release() })
  })

  it('− takes one off', async () => {
    render(<ShoppingListView items={[row({ total_quantity: 3 })]} />)
    await userEvent.click(minus())
    expect(stepItemQuantityAction).toHaveBeenCalledWith('it1', -1)
  })

  it('− stops at 1 — taking an item off the list is ✕', async () => {
    const { rerender } = render(<ShoppingListView items={[row({ total_quantity: 1 })]} />)
    expect(minus()).toBeDisabled()

    // From a fraction above 1 it lands on 1 rather than going under.
    let release!: () => void
    vi.mocked(stepItemQuantityAction).mockImplementation(() => new Promise((res) => { release = () => res({}) }))
    rerender(<ShoppingListView items={[row({ total_quantity: 1.5 })]} />)
    await userEvent.click(minus())
    expect(qtyField()).toHaveValue(1)
    await act(async () => { release() })
  })

  it('+ starts an unspecified quantity at 1', async () => {
    render(<ShoppingListView items={[row({ total_quantity: null })]} />)
    expect(minus()).toBeDisabled()
    await userEvent.click(plus())
    expect(stepItemQuantityAction).toHaveBeenCalledWith('it1', 1)
  })

  it('+ stops at the 100000 cap', () => {
    render(<ShoppingListView items={[row({ total_quantity: 100000 })]} />)
    expect(plus()).toBeDisabled()
    expect(minus()).toBeEnabled()
  })

  it('counts on from a number typed but not yet saved', async () => {
    render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    await userEvent.clear(qtyField())
    await userEvent.type(qtyField(), '5')

    await userEvent.click(plus())

    // Leaving the field saves the 5; + then steps from it, not from the old 2.
    expect(updateItemQuantityAction).toHaveBeenCalledWith('it1', 5)
    expect(stepItemQuantityAction).toHaveBeenCalledWith('it1', 1)
    const [saved] = vi.mocked(updateItemQuantityAction).mock.invocationCallOrder, [stepped] = vi.mocked(stepItemQuantityAction).mock.invocationCallOrder
    expect(saved).toBeLessThan(stepped)
  })

  it('counts on from the typed number when the click leaves focus in the field', async () => {
    render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    await userEvent.clear(qtyField())
    await userEvent.type(qtyField(), '5')

    // No blur this time, so nothing has saved the 5 before + runs.
    fireEvent.click(plus())

    expect(updateItemQuantityAction).toHaveBeenCalledTimes(1)
    expect(updateItemQuantityAction).toHaveBeenCalledWith('it1', 6)
    expect(stepItemQuantityAction).not.toHaveBeenCalled()
  })
})

// It's a list for several people, and each of them may be at the same item.
describe('what’s being typed over an item', () => {
  const amount = () => screen.getByLabelText<HTMLInputElement>('shop.editQtyAria')
  // What a browser says of a number box with 2e in it; it gives its text as ''.
  const unreadable = (box: HTMLInputElement) => Object.defineProperty(box, 'validity', { configurable: true, value: { badInput: true } })

  it('stays as it is when someone else changes it', async () => {
    const { rerender } = render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    await userEvent.clear(amount())
    await userEvent.type(amount(), '1')
    rerender(<ShoppingListView items={[row({ total_quantity: 3 })]} />)
    await userEvent.type(amount(), '5{Enter}')
    expect(vi.mocked(updateItemQuantityAction).mock.calls).toEqual([['it1', 15]])
  })

  it('so does a name', async () => {
    const { rerender } = render(<ShoppingListView items={[row()]} />)
    await userEvent.click(nameButton('carrot'))
    await userEvent.type(nameField(), 's, big')
    rerender(<ShoppingListView items={[row({ name: 'potato' })]} />)
    await userEvent.type(nameField(), ' ones{Enter}')
    expect(vi.mocked(updateItemNameAction).mock.calls).toEqual([['it1', 'carrots, big ones']])
  })

  it('leaves their change alone where nothing was typed', async () => {
    const { rerender } = render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    await userEvent.click(nameButton('carrot'))
    rerender(<ShoppingListView items={[row({ name: 'potato', total_quantity: 2 })]} />)
    expect(nameField()).toHaveValue('potato')
    await userEvent.click(amount())
    rerender(<ShoppingListView items={[row({ name: 'potato', total_quantity: 3 })]} />)
    expect(amount()).toHaveValue(3)
    await userEvent.tab()
    expect(updateItemNameAction).not.toHaveBeenCalled()
    expect(updateItemQuantityAction).not.toHaveBeenCalled()
  })

  it('is dropped by Escape', async () => {
    render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    await userEvent.type(amount(), '77{Escape}')
    expect(amount()).not.toHaveFocus()
    expect(amount()).toHaveValue(2)
    expect(updateItemQuantityAction).not.toHaveBeenCalled()

    // And only that time.
    await userEvent.clear(amount())
    await userEvent.type(amount(), '7{Enter}')
    expect(vi.mocked(updateItemQuantityAction).mock.calls).toEqual([['it1', 7]])
  })

  it('doesn’t take the amount away when it isn’t one', async () => {
    render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    await userEvent.clear(amount())
    unreadable(amount())
    await userEvent.tab()
    expect(toast.error).toHaveBeenCalledWith('shop.badQty')
    expect(updateItemQuantityAction).not.toHaveBeenCalled()
    expect(amount()).toHaveValue(2)
  })

  it('or is counted on from, by + and −', async () => {
    render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    await userEvent.clear(amount())
    unreadable(amount())
    fireEvent.click(screen.getByRole('button', { name: 'shop.incQtyAria' }))
    expect(stepItemQuantityAction).toHaveBeenCalledWith('it1', 1)
    expect(updateItemQuantityAction).not.toHaveBeenCalled()
  })

  it('has room to be seen, as long as an amount can be', async () => {
    render(<ShoppingListView items={[row({ total_quantity: 2 })]} />)
    const room = () => amount().style.getPropertyValue('--typed')
    expect(room()).toBe('0')
    await userEvent.type(amount(), '250.5')
    expect(room()).toBe('6')
    await userEvent.type(amount(), '55555555')
    expect(room()).toBe('8')
  })
})

// The amounts, their units and ✕ used to stand further left or right in each row
// as its unit was longer or shorter, or there was none.
describe('ShoppingListView’s columns', () => {
  // What a row has in them. The checkbox's own input is hidden, and takes none.
  const parts = (li: HTMLElement) => [...li.children].filter((e) => e.tagName !== 'INPUT').map((e) => e.textContent)

  it('keep a place for the unit where there’s none', () => {
    render(<ShoppingListView items={[
      row({ total_quantity: null, unit: 'to taste' }),
      row({ id: 'it2', name: 'lemon', category: 'Other' }),
      row({ id: 'it3', name: 'soap', is_food: false, category: 'Other' }),
    ]} />)
    expect(screen.getAllByRole('listitem').map(parts)).toEqual([
      ['', 'carrot', '', 'unit.to taste', ''],
      ['', 'lemon', '', '', ''],
      ['', 'soap', '', '', ''],
    ])
  })

  it('have room for the longest amount there is', () => {
    const digits = () => screen.getAllByLabelText('shop.editQtyAria')[0].closest<HTMLElement>('[style*="--digits"]')!.style.getPropertyValue('--digits')
    const { rerender } = render(<ShoppingListView items={[row(), row({ id: 'it2', total_quantity: 1333.33 })]} />)
    expect(digits()).toBe('7')
    rerender(<ShoppingListView items={[row(), row({ id: 'it2', total_quantity: null })]} />)
    expect(digits()).toBe('1')
  })
})

describe('what’s bought', () => {
  const names = (of: HTMLElement) => within(of).queryAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))
  const bought = () => {
    const heading = screen.queryByRole('heading', { name: /^shop.bought/ })
    return heading && names(heading.closest('section')!)
  }
  const tick = (name: string) => act(async () => {
    fireEvent.pointerDown(document.body)
    fireEvent.click(screen.getByRole('checkbox', { name }))
  })
  const later = (ms: number) => act(async () => { vi.advanceTimersByTime(ms) })
  const list = ['apple', 'bok choy', 'carrot', 'daikon'].map((name) => row({ id: name, name }))
  const withTicks = (...ticked: string[]) => list.map((i) => ({ ...i, checked: ticked.includes(i.name) }))
  // The list as it is in the app: a tick's answer brings it along, as it is now.
  function Live({ start }: { start: ShoppingListRow[] }) {
    const [items, setItems] = useState(start)
    vi.mocked(toggleItemAction).mockImplementation(async (id, checked) => {
      setItems((now) => now.map((i) => (i.id === id ? { ...i, checked } : i)))
      return {}
    })
    return <ShoppingListView items={items} />
  }

  beforeEach(() => {
    vi.mocked(toggleItemAction).mockReset()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  })
  afterEach(() => vi.useRealTimers())

  it('stands at the bottom, with the button that clears it, and what’s left above it', () => {
    render(<ShoppingListView items={withTicks('bok choy')} />)
    expect(bought()).toEqual(['bok choy'])
    expect(names(document.body)).toEqual(['apple', 'carrot', 'daikon', 'bok choy'])
    expect(screen.getByRole('button', { name: 'shop.done' })).toBeEnabled()
  })

  it('isn’t spoken of before there’s any', () => {
    render(<ShoppingListView items={list} />)
    expect(bought()).toBeNull()
    expect(screen.queryByRole('button', { name: 'shop.done' })).toBeNull()
  })

  // Or the next one would come to be under the finger that ticks.
  it('goes there only once nothing has been touched for a moment', async () => {
    render(<Live start={list} />)
    await tick('apple')
    await later(1000)
    expect(names(document.body)).toEqual(list.map((i) => i.name))
    expect(screen.getByRole('checkbox', { name: 'apple' })).toBeChecked()
    await tick('carrot')
    await later(1000)
    expect(bought()).toEqual([])
    fireEvent.scroll(window)
    await later(1000)
    expect(bought()).toEqual([])

    await later(300)
    expect(bought()).toEqual(['apple', 'carrot'])
    expect(names(document.body)).toEqual(['bok choy', 'daikon', 'apple', 'carrot'])

    // The last ones ticked come first.
    await tick('daikon')
    await later(1300)
    expect(bought()).toEqual(['daikon', 'apple', 'carrot'])
    await later(5000)
    expect(bought()).toEqual(['daikon', 'apple', 'carrot'])
  })

  it('goes back up, where it was, when it’s unticked', async () => {
    render(<Live start={withTicks('bok choy', 'carrot')} />)
    await tick('bok choy')
    await later(1000)
    expect(bought()).toEqual(['bok choy', 'carrot'])
    await later(300)
    expect(bought()).toEqual(['carrot'])
    expect(names(document.body)).toEqual(['apple', 'bok choy', 'daikon', 'carrot'])
  })

  it('doesn’t move while something’s being typed in the list', async () => {
    render(<Live start={list} />)
    await tick('apple')
    act(() => screen.getAllByLabelText('shop.editQtyAria')[1].focus())
    await later(10_000)
    expect(bought()).toEqual([])
    act(() => (document.activeElement as HTMLElement).blur())
    await later(1300)
    expect(bought()).toEqual(['apple'])
  })

  // It went along with its item, and what was under the finger was another choice.
  it('doesn’t move while the menu of another is open', async () => {
    function AtHomeToo() {
      const [items, setItems] = useState(list)
      vi.mocked(toggleItemAction).mockImplementation(async (id, checked) => {
        setItems((now) => now.map((i) => (i.id === id ? { ...i, checked } : i)))
        return {}
      })
      return <ShoppingListView items={items} atHome={atHomeFor(['daikon'], [{ name: 'daikon', amount: null }])} />
    }
    render(<AtHomeToo />)
    await tick('apple')
    fireEvent.click(screen.getByRole('button', { name: 'daikon: shop.atHome' }))
    await later(5000)
    expect(screen.getByRole('button', { name: 'daikon: shop.atHome' })).toHaveAttribute('aria-expanded', 'true')
    expect(bought()).toEqual([])
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await later(100)
    expect(screen.getByRole('button', { name: 'daikon: shop.atHome' })).toHaveAttribute('aria-expanded', 'false')
    act(() => (document.activeElement as HTMLElement).blur())
    await later(1300)
    expect(bought()).toEqual(['apple'])
  })

  it('moves as soon as someone else ticks it, if nobody’s touching this phone', async () => {
    const { rerender } = render(<ShoppingListView items={list} />)
    rerender(<ShoppingListView items={withTicks('carrot')} />)
    await later(0)
    expect(bought()).toEqual(['carrot'])
  })

  it('leaves what’s still to buy at a glance, down to nothing', () => {
    const { rerender } = render(<ShoppingListView items={withTicks('carrot')} />)
    expect(screen.getByText('shop.left 3')).toBeInTheDocument()
    rerender(<ShoppingListView items={withTicks(...list.map((i) => i.name))} />)
    expect(screen.getByText('shop.allBought')).toBeInTheDocument()
  })

  it('has its amount to read, no longer to change', () => {
    render(<ShoppingListView items={[row({ checked: true, total_quantity: 2, unit: 'kg' })]} />)
    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent('carrot2unit.kg')
    expect(within(item).queryByLabelText('shop.editQtyAria')).toBeNull()
  })
})

describe('something put on the list by hand', () => {
  const name = () => screen.getByLabelText('shop.itemName')
  const added = () => vi.mocked(addShoppingItemAction).mock.lastCall![1]
  beforeEach(() => vi.mocked(addShoppingItemAction).mockReset().mockResolvedValue({}))

  it.each([
    ['鸡蛋 6个', { name: '鸡蛋', quantity: 6, unit: 'piece' }],
    ['鸡胸 200g', { name: '鸡胸', quantity: 200, unit: 'g' }],
    ['6 eggs', { name: 'eggs', quantity: 6, unit: null }],
    ['牛奶 2盒', { name: '牛奶（盒）', quantity: 2, unit: null }],
    ['milk', { name: 'milk', quantity: null, unit: null }],
    ['100plus', { name: '100plus', quantity: null, unit: null }],
    ['5号电池', { name: '5号电池', quantity: null, unit: null }],
  ])('can be typed in one go, how much of it too: %s', async (typed, item) => {
    render(<ShoppingListView items={[]} />)
    await userEvent.type(name(), `${typed}{Enter}`)
    expect(added()).toMatchObject({ ...item, isFood: true })
    expect(name()).toHaveValue('')
  })

  it('is left as it’s typed where the amount has been told on its own', async () => {
    render(<ShoppingListView items={[]} />)
    await userEvent.type(screen.getByLabelText('shop.quantityAria'), '3')
    await userEvent.type(name(), '果汁 1l{Enter}')
    expect(added()).toMatchObject({ name: '果汁 1l', quantity: 3, unit: null })
  })

  // The boxes for its amount, unit and kind take a line from the list.
  it('asks for more than its name only once it’s begun, on a phone', async () => {
    render(<ShoppingListView items={[row()]} />)
    const more = screen.getByLabelText('shop.unitAria').parentElement!
    expect(more).toHaveClass('max-sm:hidden')
    await userEvent.click(name())
    expect(more).not.toHaveClass('max-sm:hidden')
  })

  it('with nothing typed yet, leads to where it’s typed', async () => {
    render(<ShoppingListView items={[]} />)
    await userEvent.click(screen.getByRole('button', { name: 'common.add' }))
    expect(name()).toHaveFocus()
    expect(addShoppingItemAction).not.toHaveBeenCalled()
  })
})

// What isn't a unit of the app is kept with the name: 牛奶（盒）.
describe('what’s counted in something of its own', () => {
  const milk = row({ name: '牛奶（盒）', total_quantity: 2, category: 'Dairy & Eggs' })

  it('shows that where the unit goes', () => {
    render(<ShoppingListView items={[milk, { ...milk, id: 'it2', total_quantity: null }]} />)
    const [counted, not] = screen.getAllByRole('listitem')
    expect(within(counted).getByRole('button', { name: '牛奶' })).toBeInTheDocument()
    expect(counted).toHaveTextContent('牛奶盒')
    expect(within(not).getByRole('button', { name: '牛奶（盒）' })).toBeInTheDocument()
  })

  it('keeps it when it’s renamed', async () => {
    render(<ShoppingListView items={[milk]} />)
    await renameTo('牛奶', '豆奶')
    await waitFor(() => expect(updateItemNameAction).toHaveBeenCalledWith('it1', '豆奶（盒）'))
  })

  it('has another instead, where that’s typed with the name', async () => {
    render(<ShoppingListView items={[milk]} />)
    await renameTo('牛奶', '牛奶（瓶）')
    await waitFor(() => expect(updateItemNameAction).toHaveBeenCalledWith('it1', '牛奶（瓶）'))
  })
})

describe('ShoppingListView sharing', () => {
  const shareButton = () => screen.getByRole('button', { name: 'shop.share' })
  const restore: (() => void)[] = []
  // Give the browser a share sheet, or a clipboard, for one test.
  function stub<K extends 'share' | 'clipboard'>(key: K, value: unknown) {
    const before = Object.getOwnPropertyDescriptor(navigator, key)
    Object.defineProperty(navigator, key, { value, configurable: true })
    restore.push(() => (before ? Object.defineProperty(navigator, key, before) : delete (navigator as unknown as Record<string, unknown>)[key]))
  }
  beforeEach(() => { while (restore.length) restore.pop()!() })

  it('sends what’s left to buy through the share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stub('share', share)
    render(<ShoppingListView items={[row({ name: 'carrot' }), row({ id: 'it2', name: 'leek', checked: true })]} />)
    fireEvent.click(shareButton())

    await waitFor(() => expect(share).toHaveBeenCalled())
    const { title, text } = share.mock.calls[0][0]
    expect(title).toBe('shop.title')
    expect(text).toContain('- carrot 2')
    expect(text).not.toContain('leek')
  })

  it('says nothing when the share sheet is closed without sending', async () => {
    stub('share', vi.fn().mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' })))
    render(<ShoppingListView items={[row()]} />)
    fireEvent.click(shareButton())
    await waitFor(() => expect(navigator.share).toHaveBeenCalled())
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('copies the list where there’s no share sheet', async () => {
    stub('share', undefined)
    const writeText = vi.fn().mockResolvedValue(undefined)
    stub('clipboard', { writeText })
    render(<ShoppingListView items={[row({ name: 'carrot' })]} />)
    fireEvent.click(shareButton())

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('shop.listCopied'))
    expect(writeText.mock.calls[0][0]).toContain('- carrot 2')
  })

  it('has nothing to share once everything is ticked', () => {
    render(<ShoppingListView items={[row({ checked: true })]} />)
    expect(shareButton()).toBeDisabled()
  })
})

describe('ShoppingListView with no signal', () => {
  let online = true
  const box = () => screen.getByRole('checkbox')
  const status = () => screen.queryByRole('status')
  const goOnline = (on: boolean) => {
    online = on
    act(() => { window.dispatchEvent(new Event(on ? 'online' : 'offline')) })
  }
  const noSignal = () => new TypeError('Load failed')

  beforeEach(() => {
    online = true
    Object.defineProperty(navigator, 'onLine', { get: () => online, configurable: true })
    for (const id of Object.keys(unsentTicks('alex'))) forgetTick('alex', id)
    vi.mocked(toggleItemAction).mockReset()
    vi.mocked(toggleItemAction).mockResolvedValue({})
    vi.mocked(completeShoppingAction).mockReset()
    vi.mocked(completeShoppingAction).mockResolvedValue({ saved: 0, cleared: 1 })
    vi.mocked(removeItemAction).mockReset()
    vi.mocked(catchUp).mockClear()
    vi.mocked(toast.success).mockClear()
  })
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).onLine
    vi.useRealTimers()
  })

  it('keeps a tick on the phone, and says so', async () => {
    online = false
    render(<ShoppingListView userId="alex" items={[row()]} />)
    expect(status()).toHaveTextContent('shop.offline')

    fireEvent.click(box())

    await waitFor(() => expect(unsentTicks('alex')).toEqual({ it1: true }))
    expect(box()).toBeChecked()
    expect(toggleItemAction).not.toHaveBeenCalled()
  })

  it('sends the kept ticks once the signal is back', async () => {
    online = false
    const { rerender } = render(<ShoppingListView userId="alex" items={[row()]} />)
    fireEvent.click(box())
    await waitFor(() => expect(unsentTicks('alex')).toEqual({ it1: true }))

    goOnline(true)

    await waitFor(() => expect(toggleItemAction).toHaveBeenCalledWith('it1', true))
    await waitFor(() => expect(unsentTicks('alex')).toEqual({}))
    rerender(<ShoppingListView userId="alex" items={[row({ checked: true })]} />) // the list as the server now has it
    expect(box()).toBeChecked()
    expect(status()).toBeNull()
  })

  it('keeps a tick that could not be sent, shown ticked and waiting', async () => {
    vi.mocked(toggleItemAction).mockRejectedValue(noSignal())
    render(<ShoppingListView userId="alex" items={[row()]} />)

    fireEvent.click(box())

    await waitFor(() => expect(status()).toHaveTextContent('shop.unsentTicks'))
    expect(unsentTicks('alex')).toEqual({ it1: true })
    expect(box()).toBeChecked()
  })

  it('tries again every 20 seconds while a weak signal keeps failing', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    vi.mocked(toggleItemAction).mockRejectedValue(noSignal())
    const { unmount } = render(<ShoppingListView userId="alex" items={[row()]} />)
    fireEvent.click(box())
    await waitFor(() => expect(unsentTicks('alex')).toEqual({ it1: true }))
    const tries = vi.mocked(toggleItemAction).mock.calls.length

    vi.mocked(toggleItemAction).mockResolvedValue({})
    await act(async () => { vi.advanceTimersByTime(20_000) })

    await waitFor(() => expect(unsentTicks('alex')).toEqual({}))
    expect(toggleItemAction).toHaveBeenCalledTimes(tries + 1)
    // jsdom goes by the same clock for its animation frames: one still waiting
    // when it's put back would keep all later ones waiting too.
    unmount()
    vi.runOnlyPendingTimers()
  })

  it('shows ticks kept from before when the list opens, and sends them', async () => {
    rememberTick('alex', 'it1', true)
    render(<ShoppingListView userId="alex" items={[row()]} />)

    expect(box()).toBeChecked()
    await waitFor(() => expect(toggleItemAction).toHaveBeenCalledWith('it1', true))
    await waitFor(() => expect(unsentTicks('alex')).toEqual({}))
  })

  // The copy kept for offline is fetched afresh a moment after a change, if
  // there's still a signal: ticks that got through just before it went aren't in it.
  it('shows a tick the server has had since the list was read', async () => {
    vi.mocked(toggleItemAction).mockResolvedValue({ at: 2000 })
    const { rerender } = render(<ShoppingListView userId="alex" items={[row()]} renderedAt={1000} />)
    fireEvent.click(box())
    await waitFor(() => expect(toggleItemAction).toHaveBeenCalled())
    rerender(<ShoppingListView userId="alex" items={[row({ checked: true })]} renderedAt={2000} />)
    expect(box()).toBeChecked()

    rerender(<ShoppingListView key="opened again" userId="alex" items={[row()]} renderedAt={1000} />)
    expect(box()).toBeChecked()
    expect(status()).toBeNull() // there's nothing left to send
    // Someone else has unticked it since.
    rerender(<ShoppingListView key="opened again" userId="alex" items={[row()]} renderedAt={3000} />)
    expect(box()).not.toBeChecked()
  })

  it('leaves alone those someone else made on this phone', async () => {
    rememberTick('bo', 'it1', true)
    render(<ShoppingListView userId="alex" items={[row()]} />)
    expect(box()).not.toBeChecked()

    fireEvent.click(box()) // Alex's own goes
    await waitFor(() => expect(toggleItemAction).toHaveBeenCalledTimes(1))
    expect(unsentTicks('bo')).toEqual({ it1: true })
    forgetTick('bo', 'it1')
  })

  it('lets a tick sent now replace one still waiting', async () => {
    vi.mocked(toggleItemAction).mockRejectedValue(noSignal())
    rememberTick('alex', 'it1', true)
    render(<ShoppingListView userId="alex" items={[row()]} />)
    await waitFor(() => expect(toggleItemAction).toHaveBeenCalled()) // the waiting one fails again
    expect(box()).toBeChecked()

    vi.mocked(toggleItemAction).mockResolvedValue({})
    fireEvent.click(box()) // untick

    await waitFor(() => expect(toggleItemAction).toHaveBeenLastCalledWith('it1', false))
    await waitFor(() => expect(unsentTicks('alex')).toEqual({}))
  })

  it('sends the waiting ticks before finishing the shop', async () => {
    vi.mocked(toggleItemAction).mockRejectedValue(noSignal())
    rememberTick('alex', 'it1', true)
    render(<ShoppingListView userId="alex" items={[row()]} />)
    await waitFor(() => expect(toggleItemAction).toHaveBeenCalled())
    const tries = vi.mocked(toggleItemAction).mock.calls.length

    vi.mocked(toggleItemAction).mockResolvedValue({})
    fireEvent.click(screen.getByRole('button', { name: 'shop.done' }))

    await waitFor(() => expect(completeShoppingAction).toHaveBeenCalledWith(null))
    const { calls, invocationCallOrder } = vi.mocked(toggleItemAction).mock
    expect(calls.slice(tries)).toEqual([['it1', true]])
    expect(invocationCallOrder[tries]).toBeLessThan(vi.mocked(completeShoppingAction).mock.invocationCallOrder[0])
  })

  it('does not finish the shop while ticks still cannot be sent', async () => {
    vi.mocked(toggleItemAction).mockRejectedValue(noSignal())
    rememberTick('alex', 'it1', true)
    render(<ShoppingListView userId="alex" items={[row()]} />)

    fireEvent.click(screen.getByRole('button', { name: 'shop.done' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.completeFailed'))
    expect(completeShoppingAction).not.toHaveBeenCalled()
    expect(unsentTicks('alex')).toEqual({ it1: true })
  })

  // Unticked, and "Done" pressed at once: the server hadn't heard of it, and put
  // away what they had just taken back out.
  it('waits for ticks on their way before finishing the shop, and doesn’t if one couldn’t be sent', async () => {
    let answer!: { come: (a: object) => void; fail: (e: Error) => void }
    vi.mocked(toggleItemAction).mockImplementation(() => new Promise((come, fail) => { answer = { come, fail } }))
    const items = [row({ id: 'it1', name: 'milk', checked: true }), row({ id: 'it2', name: 'eggs', checked: true })]
    render(<ShoppingListView userId="alex" items={items} />)
    const untickAndFinish = async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'milk' }))
      fireEvent.click(await screen.findByRole('button', { name: 'shop.done' }))
      await act(async () => {})
      expect(completeShoppingAction).not.toHaveBeenCalled()
    }
    await untickAndFinish()
    vi.mocked(toggleItemAction).mockRejectedValue(noSignal())
    await act(async () => answer.fail(noSignal()))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.completeFailed'))
    expect(completeShoppingAction).not.toHaveBeenCalled()

    act(() => forgetTick('alex', 'it1'))
    vi.mocked(toggleItemAction).mockImplementation(() => new Promise((come, fail) => { answer = { come, fail } }))
    await untickAndFinish()
    await act(async () => answer.come({}))
    await waitFor(() => expect(completeShoppingAction).toHaveBeenCalledOnce())
  })

  // It may well have been done: the items were off the list, and still shown.
  it('catches up when finishing the shop got no answer', async () => {
    vi.mocked(completeShoppingAction).mockRejectedValueOnce(noSignal())
    render(<ShoppingListView userId="alex" items={[row({ checked: true })]} renderedAt={Date.now()} />)
    fireEvent.click(screen.getByRole('button', { name: 'shop.done' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.completeFailed'))
    expect(catchUp).toHaveBeenCalledOnce()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('says so when an item cannot be removed, and brings it back', async () => {
    vi.mocked(removeItemAction).mockRejectedValue(noSignal())
    render(<ShoppingListView userId="alex" items={[row()]} />)

    fireEvent.click(screen.getByRole('button', { name: 'shop.removeItem' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.removeFailed'))
    await waitFor(() => expect(nameButton('carrot')).toBeInTheDocument())
  })

  it('says so when an item was taken off the list by someone else meanwhile', async () => {
    vi.mocked(toggleItemAction).mockResolvedValue({ error: 'It’s gone' })
    render(<ShoppingListView userId="alex" items={[row()]} />)
    fireEvent.click(box())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('It’s gone'))
    // There's nothing left to tick, now or later.
    expect(unsentTicks('alex')).toEqual({})
  })

  describe('adding an item', () => {
    const name = () => screen.getByLabelText('shop.itemName')
    const quantity = () => screen.getByLabelText('shop.quantityAria')

    it('puts back what was typed when it can’t be sent', async () => {
      vi.mocked(addShoppingItemAction).mockRejectedValue(noSignal())
      render(<ShoppingListView userId="alex" items={[row()]} />)
      await userEvent.type(quantity(), '3')
      await userEvent.type(name(), 'eggs{Enter}')
      // It may have got there, and only the answer been lost.
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.addUnsure'))
      expect(name()).toHaveValue('eggs')
      expect(quantity()).toHaveValue(3)
    })

    // The answer may have got lost, not what was sent.
    it('sends it again as the same item, but anything else as another', async () => {
      const ids = () => vi.mocked(addShoppingItemAction).mock.calls.map(([, item]) => item.id)
      vi.mocked(addShoppingItemAction).mockClear().mockRejectedValue(noSignal())
      render(<ShoppingListView userId="alex" items={[]} />)
      await userEvent.type(name(), 'eggs{Enter}')
      await waitFor(() => expect(name()).toHaveValue('eggs'))
      await userEvent.type(name(), '{Enter}')
      await waitFor(() => expect(name()).toHaveValue('eggs'))
      await userEvent.type(name(), ' 6{Enter}')
      await waitFor(() => expect(ids()).toHaveLength(3))
      expect(ids()[1]).toBe(ids()[0])
      expect(ids()[2]).not.toBe(ids()[0])
    })

    it('takes it out of the box when it turns out to be on the list', async () => {
      vi.mocked(addShoppingItemAction).mockRejectedValue(noSignal())
      const { rerender } = render(<ShoppingListView userId="alex" items={[]} />)
      await userEvent.type(name(), 'eggs{Enter}')
      await waitFor(() => expect(name()).toHaveValue('eggs'))
      const id = vi.mocked(addShoppingItemAction).mock.lastCall![1].id!
      rerender(<ShoppingListView userId="alex" items={[row()]} />)
      expect(name()).toHaveValue('eggs')
      rerender(<ShoppingListView userId="alex" items={[row(), row({ id, name: 'eggs', total_quantity: null })]} />)
      expect(name()).toHaveValue('')
    })

    it('doesn’t take an amount that isn’t one for none', async () => {
      vi.mocked(addShoppingItemAction).mockClear()
      render(<ShoppingListView userId="alex" items={[]} />)
      await userEvent.type(name(), 'eggs')
      Object.defineProperty(quantity(), 'validity', { configurable: true, value: { badInput: true } })
      await userEvent.type(name(), '{Enter}')
      expect(toast.error).toHaveBeenCalledWith('shop.badQty')
      expect(addShoppingItemAction).not.toHaveBeenCalled()
    })

    it('but not over the next one, if that’s being typed already', async () => {
      let fail!: () => void
      vi.mocked(addShoppingItemAction).mockImplementation(() => new Promise((_, rej) => { fail = () => rej(noSignal()) }))
      render(<ShoppingListView userId="alex" items={[row()]} />)
      await userEvent.type(screen.getByLabelText('shop.quantityAria'), '12')
      await userEvent.type(name(), 'eggs{Enter}')
      await userEvent.type(name(), 'mil')
      await act(async () => fail())
      expect(name()).toHaveValue('mil')
      expect(screen.getByLabelText('shop.quantityAria')).toHaveValue(null) // twelve of the eggs, not of this
    })

    // On a weak signal that takes a while, and people don't wait for it.
    describe('and changing it before it has been saved', () => {
      let saved!: () => void
      const idOf = () => vi.mocked(addShoppingItemAction).mock.lastCall![1].id!
      const amount = () => screen.getByLabelText('shop.editQtyAria')
      beforeEach(() => {
        vi.mocked(addShoppingItemAction).mockImplementation(() => new Promise((res) => { saved = () => res({}) }))
      })

      it('changes that same item, by the id it’s being saved under', async () => {
        render(<ShoppingListView userId="alex" items={[]} />)
        await userEvent.type(name(), 'eggs{Enter}')
        expect(isUuid(idOf())).toBe(true)

        await userEvent.click(screen.getByLabelText('shop.incQtyAria'))
        await userEvent.click(box())
        await userEvent.click(screen.getByLabelText('shop.removeItem'))

        expect(stepItemQuantityAction).toHaveBeenCalledWith(idOf(), 1)
        expect(toggleItemAction).toHaveBeenCalledWith(idOf(), true)
        expect(removeItemAction).toHaveBeenCalledWith(idOf())
        await act(async () => saved())
      })

      it('leaves what’s being typed in it alone as the list comes back with it', async () => {
        const { rerender } = render(<ShoppingListView userId="alex" items={[]} />)
        await userEvent.type(name(), 'eggs{Enter}')
        await userEvent.type(amount(), '12')
        const list = [row({ id: idOf(), name: 'eggs', total_quantity: null, category: 'Dairy & Eggs' })]
        await act(async () => { saved(); rerender(<ShoppingListView userId="alex" items={list} />) })
        expect(amount()).toHaveFocus()
        expect(amount()).toHaveValue(12)
      })

      it('keeps a tick on it that couldn’t be sent, like any other', async () => {
        vi.mocked(toggleItemAction).mockRejectedValue(noSignal())
        render(<ShoppingListView userId="alex" items={[]} />)
        await userEvent.type(name(), 'eggs{Enter}')
        await userEvent.click(box())
        await act(async () => saved())
        expect(unsentTicks('alex')).toEqual({ [idOf()]: true })
      })
    })

    // Enter picks the word being spelled in Chinese; it isn't the end of the name.
    it('isn’t sent by the Enter that finishes a Chinese word', () => {
      vi.mocked(addShoppingItemAction).mockClear()
      render(<ShoppingListView userId="alex" items={[row()]} />)
      fireEvent.change(name(), { target: { value: 'ji dan' } })
      fireEvent.keyDown(name(), { key: 'Enter', isComposing: true })
      fireEvent.keyDown(name(), { key: 'Enter', keyCode: 229 }) // Safari
      expect(addShoppingItemAction).not.toHaveBeenCalled()
      expect(name()).toHaveValue('ji dan')
    })
  })

  describe('the copy the service worker keeps', () => {
    const postMessage = vi.fn()
    const KEEP = { type: 'keep', path: '/shopping-list' }
    let hidden = false
    beforeEach(() => {
      postMessage.mockClear()
      hidden = false
      Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve({ active: { postMessage } }) }, configurable: true })
      Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true })
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    })
    afterEach(() => {
      delete (navigator as unknown as Record<string, unknown>).serviceWorker
      delete (document as unknown as Record<string, unknown>).visibilityState
    })

    it('is asked for once the list has settled', async () => {
      const { rerender } = render(<ShoppingListView userId="alex" items={[row()]} />)
      rerender(<ShoppingListView userId="alex" items={[row({ checked: true })]} />) // a change starts the wait again
      await act(async () => { vi.advanceTimersByTime(1999) })
      expect(postMessage).not.toHaveBeenCalled()

      await act(async () => { vi.advanceTimersByTime(1) })
      expect(postMessage).toHaveBeenCalledTimes(1)
      expect(postMessage).toHaveBeenCalledWith(KEEP)
    })

    // Something added at home, and the phone in the pocket: the copy opened in the
    // shop was from before it.
    it('is asked for at once when they leave it, or put the phone away', async () => {
      const { unmount } = render(<ShoppingListView userId="alex" items={[row()]} />)
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
      expect(postMessage).not.toHaveBeenCalled()
      hidden = true
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
      expect(postMessage).toHaveBeenCalledTimes(1)
      unmount() // it's the same still
      await act(async () => {})
      expect(postMessage).toHaveBeenCalledTimes(1)

      render(<ShoppingListView userId="alex" items={[row()]} roomId="r1" />).unmount()
      await act(async () => {})
      expect(postMessage).toHaveBeenCalledTimes(2)
      expect(postMessage).toHaveBeenLastCalledWith({ type: 'keep', path: '/rooms/r1/shopping-list' })
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
      expect(postMessage).toHaveBeenCalledTimes(2)
    })

    it('waits for the list to settle after what they did, while they’re on it', async () => {
      render(<ShoppingListView userId="alex" items={[row()]} />)
      await act(async () => { vi.advanceTimersByTime(2000) })
      postMessage.mockClear()
      fireEvent.click(screen.getByRole('button', { name: 'shop.removeItem' }))
      await act(async () => {})
      expect(removeItemAction).toHaveBeenCalled()
      expect(postMessage).not.toHaveBeenCalled()
    })

    it('is asked for again when what they did is answered only after they’ve left', async () => {
      let answer!: (a: object) => void
      vi.mocked(removeItemAction).mockImplementation(() => new Promise((res) => { answer = res }))
      const { unmount } = render(<ShoppingListView userId="alex" items={[row()]} />)
      fireEvent.click(screen.getByRole('button', { name: 'shop.removeItem' }))
      window.dispatchEvent(new Event(LEAVING))
      unmount()
      await act(async () => {})
      expect(postMessage).toHaveBeenCalledTimes(1)
      await act(async () => answer({}))
      expect(postMessage).toHaveBeenCalledTimes(2)
      expect(postMessage).toHaveBeenLastCalledWith(KEEP)
    })
  })

  describe('catching up with the server', () => {
    const minutesAgo = (n: number) => Date.now() - n * 60_000

    it('leaves a list fresh from the server alone', async () => {
      render(<ShoppingListView userId="alex" items={[row()]} renderedAt={Date.now()} />)
      await act(async () => {})
      expect(catchUp).not.toHaveBeenCalled()
    })

    it('fetches the list afresh when the one opened is a copy kept earlier', async () => {
      render(<ShoppingListView userId="alex" items={[row()]} renderedAt={minutesAgo(5)} />)
      await waitFor(() => expect(catchUp).toHaveBeenCalledTimes(1))
    })

    // The service worker marks those: one kept a moment ago is behind too.
    it('does so for a copy kept only just now, and not for the next list opened', async () => {
      document.documentElement.setAttribute('data-kept', '')
      const { unmount } = render(<ShoppingListView userId="alex" items={[row()]} renderedAt={Date.now()} />)
      await waitFor(() => expect(catchUp).toHaveBeenCalledTimes(1))
      unmount()
      render(<ShoppingListView userId="alex" items={[row()]} renderedAt={Date.now()} />)
      await act(async () => {})
      expect(catchUp).toHaveBeenCalledTimes(1)
    })

    // A clock a minute or more fast made every answer look old, and each was
    // asked for again as soon as it came, for as long as the list was open.
    it.each([['fast', -10], ['slow', 10]])('asks once, not for ever, on a phone whose clock is %s', async (_which, minutes) => {
      const { rerender } = render(<ShoppingListView userId="alex" items={[row()]} renderedAt={minutesAgo(-minutes)} />)
      await waitFor(() => expect(catchUp).toHaveBeenCalledTimes(1))
      for (let i = 1; i <= 3; i++) {
        rerender(<ShoppingListView userId="alex" items={[row()]} renderedAt={minutesAgo(-minutes) + i * 1000} />)
        await act(async () => {})
      }
      expect(catchUp).toHaveBeenCalledTimes(1)
    })

    it('catches up on what others changed once the phone is back online', async () => {
      render(<ShoppingListView userId="alex" items={[row()]} renderedAt={Date.now()} />)
      goOnline(false)
      goOnline(true)
      await waitFor(() => expect(catchUp).toHaveBeenCalledTimes(1))
    })
  })
})

describe('what’s at home already', () => {
  const eggs = row({ id: 'eggs', name: ' Eggs' })
  const list = (items: ShoppingListRow[], atHome: Record<string, string | null>, roomId?: string) => (
    <ShoppingListView items={items} roomId={roomId} atHome={atHomeFor(items.map((i) => i.name), Object.entries(atHome).map(([name, amount]) => ({ name, amount })))} />
  )
  const marks = () => screen.queryAllByRole('button', { name: /shop\.atHome/ }).map((b) => b.getAttribute('aria-label')!.trim())
  const choose = async (what: string) => {
    await userEvent.click(screen.getByRole('button', { name: /shop\.atHome/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: what }))
  }

  beforeEach(() => {
    vi.mocked(removeItemAction).mockReset().mockResolvedValue({})
    vi.mocked(usedUpAction).mockReset().mockResolvedValue({})
    vi.mocked(completeShoppingAction).mockReset()
    vi.mocked(toast.success).mockClear()
  })

  it('is marked, with how much there is of it', () => {
    const { rerender } = render(list([eggs, row()], { eggs: null }))
    expect(marks()).toEqual(['Eggs: shop.atHome'])
    rerender(list([eggs, row()], { eggs: '2 left', carrot: null }))
    expect(marks().sort()).toEqual(['Eggs: shop.atHomeAmount 2 left', 'carrot: shop.atHome'])
    rerender(list([eggs, row()], {}))
    expect(marks()).toEqual([])
  })

  // It used to be only what went by the very same name.
  it('is, by whatever name it goes there, which it then says', () => {
    const { rerender } = render(list([eggs], { 鸡蛋: '6' }))
    expect(marks()).toEqual(['Eggs: shop.atHomeAmount 鸡蛋 6'])
    rerender(list([row({ name: '鸡腿肉，切块' })], { 鸡肉: null }))
    expect(marks()).toEqual(['鸡腿肉，切块: shop.atHomeAmount 鸡肉'])
    // Its own name, with how it's cut.
    rerender(list([row({ name: '2 carrots, diced' })], { '2 carrots, diced': '1 left' }))
    expect(marks()).toEqual(['2 carrots, diced: shop.atHomeAmount 1 left'])
    rerender(list([row({ name: '葱、姜、蒜' })], { 葱: '一把', 蒜: null }))
    expect(marks()).toEqual(['葱、姜、蒜: shop.atHomeAmount 葱 一把, 蒜'])
  })

  it('is food: a daily thing by the same name isn’t', () => {
    render(list([row({ name: 'Mint', is_food: false })], { mint: null }))
    expect(marks()).toEqual([])
  })

  it('needn’t be bought: off the list it goes', async () => {
    let done!: () => void
    vi.mocked(removeItemAction).mockImplementation(() => new Promise((ok) => { done = () => ok({}) }))
    render(list([eggs], { eggs: null }, 'room-1'))
    await choose('shop.dontBuy')
    expect(removeItemAction).toHaveBeenCalledExactlyOnceWith('eggs')
    expect(usedUpAction).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText('Eggs')).toBeNull())
    await act(async () => done())
  })

  it('or is used up after all: it stays to be bought, and off the ingredients it goes', async () => {
    let done!: () => void
    vi.mocked(usedUpAction).mockImplementation(() => new Promise((ok) => { done = () => ok({}) }))
    render(list([eggs], { eggs: '2 left' }, 'room-1'))
    await choose('shop.usedUp')
    expect(usedUpAction).toHaveBeenCalledExactlyOnceWith('room-1', ['eggs'])
    expect(removeItemAction).not.toHaveBeenCalled()
    await waitFor(() => expect(marks()).toEqual([]))
    expect(nameButton('Eggs')).toBeInTheDocument()
    await act(async () => done())
  })

  it('is used up under all its names at once, and each of several by itself', async () => {
    let done!: () => void
    vi.mocked(usedUpAction).mockImplementation(() => new Promise((ok) => { done = () => ok({}) }))
    render(list([row({ name: '葱、西红柿' })], { 番茄: '2个', 西红柿: null, 葱: null }))
    expect(marks()).toEqual(['葱、西红柿: shop.atHomeAmount 番茄 2个, 葱'])
    await choose('shop.usedUpOne 番茄')
    expect(usedUpAction).toHaveBeenCalledExactlyOnceWith(null, ['番茄', '西红柿'])
    await waitFor(() => expect(marks()).toEqual(['葱、西红柿: shop.atHomeAmount 葱']))
    await act(async () => done())
  })

  it('stays marked when that couldn’t be saved', async () => {
    vi.mocked(usedUpAction).mockRejectedValue(new TypeError('Load failed'))
    render(list([eggs], { eggs: null }))
    await choose('shop.usedUp')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('cook.saveFailed'))
    await waitFor(() => expect(marks()).toEqual(['Eggs: shop.atHome']))
  })

  it.each([
    ['the room’s, from a room’s list', 'room-1', 'shop.doneSavedRoom'],
    ['your own, from yours', undefined, 'shop.doneSavedFood'],
  ])('says whose ingredients the food went to on finishing: %s', async (_whose, roomId, says) => {
    vi.mocked(completeShoppingAction).mockResolvedValue({ saved: 1, cleared: 1 })
    render(list([row({ checked: true })], {}, roomId))
    await userEvent.click(screen.getByRole('button', { name: 'shop.done' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(says))
  })
})
