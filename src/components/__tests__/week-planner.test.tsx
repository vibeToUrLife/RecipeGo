import { useState } from 'react'
import { render, screen, within, fireEvent, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { WeekPlanner } from '@/components/week-planner'
import {
  addWeekToShoppingListAction, clearWeekAction, copyLastWeekAction, putBackPlanEntryAction, removePlanEntriesAction, removePlanEntryAction,
  setPlanEntryEatenAction, updatePlanEntryAction,
} from '@/app/plan/actions'
import { askUsedUp, mealTicked } from '@/components/used-up'
import { toast } from 'sonner'
import { UNDO_MS } from '@/lib/plan/undo'
import { aRecipe } from '@/lib/__tests__/a-recipe'
import type { MealPlanEntryView } from '@/lib/db-types'

// WeekPlanner pulls in a router, toast, a server action, and several child
// components — none relevant to the week-nav label, so stub them out. The
// pop-up that changes a meal is the real one.
const push = vi.fn()
const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }), unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string) => k,
  useLocale: () => 'en',
}))
const keepForOffline = vi.hoisted(() => vi.fn())
vi.mock('@/lib/offline-list', () => ({ keepForOffline }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('@/components/used-up', () => ({ askUsedUp: vi.fn(), mealTicked: vi.fn() }))
vi.mock('@/app/plan/actions', () => ({
  addWeekToShoppingListAction: vi.fn(),
  clearWeekAction: vi.fn(),
  copyLastWeekAction: vi.fn(),
  updatePlanEntryAction: vi.fn(),
  removePlanEntryAction: vi.fn(),
  putBackPlanEntryAction: vi.fn(),
  removePlanEntriesAction: vi.fn(),
  setPlanEntryEatenAction: vi.fn(),
}))
// Which meal it's open for.
vi.mock('@/components/add-meal-dialog', () => ({
  AddMealDialog: ({ to, onClose }: { to: { planDate: string; slot: string } | null; onClose: () => void }) =>
    to && <div data-testid="adding">{to.planDate} {to.slot}<button type="button" onClick={onClose}>close adding</button></div>,
}))
vi.mock('@/components/recipe-view-dialog', () => ({
  RecipeViewDialog: ({ meal, onToggleEaten, onEdit, onAddAnother, onRemove, onClose }: {
    meal: MealPlanEntryView; onToggleEaten: () => void; onEdit: () => void; onAddAnother: () => void; onRemove: () => void; onClose: () => void
  }) => (
    <div data-testid="recipe-view" data-eaten={!!meal.eaten_at}>
      {meal.recipe_id}
      <button type="button" onClick={onToggleEaten}>view: eaten</button>
      <button type="button" onClick={onEdit}>view: change</button>
      <button type="button" onClick={onAddAnother}>view: one more</button>
      <button type="button" onClick={onRemove}>view: off</button>
      <button type="button" onClick={onClose}>close view</button>
    </div>
  ),
}))
// Just the title, with a ✓ after it once eaten, to show which meal sits in which
// slot and whether it's been eaten; and the buttons that look at it, change it
// and tick it (named by a label, not text, so they aren't counted as meals).
// What each meal was handed for carrying it about (see PlannedMeal), for the
// tests to play the mouse or the finger.
type Carry = { onDragOver?: (cell: string | null) => void; onDrop?: (cell: string) => void }
const carried: Record<string, Carry> = {}
vi.mock('@/components/planned-meal', () => ({
  PlannedMeal: ({ entry, onView, onEdit, onToggleEaten, onDragOver, onDrop }: {
    entry: MealPlanEntryView; onView: () => void; onEdit: () => void; onToggleEaten: () => void
  } & Carry) => {
    carried[entry.id] = { onDragOver, onDrop }
    return (
      <span>
        {entry.recipe_title}
        {entry.eaten_at && ' ✓'}
        <button type="button" aria-label={`tick ${entry.recipe_title}`} onClick={onToggleEaten} />
        <button type="button" aria-label={`view ${entry.recipe_title}`} onClick={onView} />
        <button type="button" aria-label={`edit ${entry.recipe_title}`} onClick={onEdit} />
      </span>
    )
  },
}))
let weekStartChanged!: (weekStartsOn: number) => void
vi.mock('@/components/week-start-dialog', () => ({
  WeekStartDialog: ({ open, onChanged }: { open: boolean; onChanged: typeof weekStartChanged }) => {
    weekStartChanged = onChanged
    return open && <div data-testid="week-start" />
  },
}))
// The random fill has its own tests; here, just what the planner hands it, and
// whether it's still the one that was opened.
let randomFill: Record<string, unknown> | undefined
vi.mock('@/components/random-fill-dialog', () => ({
  RandomFillDialog: (props: Record<string, unknown>) => {
    randomFill = props
    const [open, setOpen] = useState(false)
    return <button type="button" aria-expanded={open} onClick={() => setOpen(true)}>random fill</button>
  },
}))

const baseProps = { entries: [], recipes: [], roomId: null, weekStartsOn: 1, atHome: false }

// What's in the plan's ⋯, opened for it.
const inMenu = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'common.more' }))
  return screen.findByRole('menuitem', { name })
}
const fromMenu = async (name: string) => fireEvent.click(await inMenu(name))

describe('WeekPlanner week-nav label', () => {
  it('shows the viewed week range and hides the jump button on the current week', () => {
    render(<WeekPlanner {...baseProps} weekStartISO="2026-06-29" todayWeekISO="2026-06-29" />)
    // Middle label reflects the week in view (Mon 29 Jun – Sun 5 Jul).
    expect(screen.getByText(/29 Jun.*5 Jul/)).toBeInTheDocument()
    // Already on the current week → no "this week" jump button.
    expect(screen.queryByText('plan.thisWeek')).toBeNull()
    // Arrows point one week back / forward, and say so to a screen reader.
    expect(screen.getByRole('link', { name: 'plan.prevWeek' })).toHaveAttribute('href', '/plan?week=2026-06-22')
    expect(screen.getByRole('link', { name: 'plan.nextWeek' })).toHaveAttribute('href', '/plan?week=2026-07-06')
  })

  it('shows the next-week range and a jump-back button when viewing next week', () => {
    render(<WeekPlanner {...baseProps} weekStartISO="2026-07-06" todayWeekISO="2026-06-29" />)
    // Label now shows next week's dates, proving it changes as you navigate.
    expect(screen.getByText(/6 Jul.*12 Jul/)).toBeInTheDocument()
    // Off the current week → jump-back button appears, linking to today's week.
    expect(screen.getByText('plan.thisWeek').closest('a')).toHaveAttribute('href', '/plan')
  })
})

describe('WeekPlanner print/PDF', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('prints the week on demand', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)

    render(<WeekPlanner {...baseProps} weekStartISO="2026-06-29" todayWeekISO="2026-06-29" />)
    await userEvent.click(screen.getByRole('button', { name: 'common.more' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'print.plan' }))

    // Once the menu is gone, not to be on the sheet.
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('leaves the week range on the sheet while the controls around it opt out', () => {
    render(<WeekPlanner {...baseProps} weekStartISO="2026-06-29" todayWeekISO="2026-06-29" />)
    // The range is the printout's only clue about which week it covers, so it
    // must not inherit print:hidden from an ancestor.
    const range = screen.getByText(/29 Jun.*5 Jul/)
    expect(range.closest('.print\\:hidden')).toBeNull()
    // The arrows either side of it, and the buttons, are screen-only.
    expect(document.querySelector('a[href="/plan?week=2026-06-22"]')).toHaveClass('print:hidden')
    expect(screen.getByRole('button', { name: 'common.more' })).toHaveClass('print:hidden')
    for (const name of ['random fill', 'plan.addWeekToList'])
      expect(screen.getByRole('button', { name }).closest('.print\\:hidden')).not.toBeNull()
    expect(within(slot('Mon 29 Jun', 'plan.dinner')).getByRole('button')).toHaveClass('print:hidden')
  })
})

// A week with meals in it, for the tests that move them about or eat them.
const meal = (over: Partial<MealPlanEntryView>): MealPlanEntryView => ({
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
  recipe_title: 'Roast Chicken',
  ...over,
})
// In the server's order (by day): Monday's chicken first, though the soup
// already on Wednesday was added before it.
const chicken = meal({})
const soup = meal({ id: 'e2', recipe_title: 'Soup', plan_date: '2026-07-01', meal_slot: 'lunch', created_at: '2026-06-25T10:00:00Z' })
const week = { ...baseProps, weekStartISO: '2026-06-29', todayWeekISO: '2026-06-29' }

// One meal slot of one day, found by the names of its row and column, also
// behind a pop-up.
const slot = (day: string, name: string) => {
  const column = screen.getAllByRole('columnheader', { hidden: true }).findIndex((head) => head.textContent === name)
  const row = screen.getByRole('rowheader', { name: new RegExp(`^${day}( |$)`), hidden: true }).closest('[role="row"]')!
  return row.children[column] as HTMLElement
}
const mealsIn = (el: HTMLElement) =>
  within(el).queryAllByText(/Roast Chicken|Soup|Fish/).map((n) => n.textContent)

describe('WeekPlanner drag and drop', () => {
  beforeEach(() => {
    vi.mocked(updatePlanEntryAction).mockReset()
    vi.mocked(updatePlanEntryAction).mockResolvedValue({})
    vi.mocked(toast.error).mockClear()
  })

  it('marks each slot for the pointer to find it by', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    expect(slot('Wed 1 Jul', 'plan.lunch')).toHaveAttribute('data-plan-cell', '2026-07-01 lunch')
    expect(slot('Mon 29 Jun', 'plan.dinner')).toHaveAttribute('data-plan-cell', '2026-06-29 dinner')
  })

  it('lights up the slot under the pointer, and only while it’s there', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    const wedLunch = slot('Wed 1 Jul', 'plan.lunch')
    act(() => carried.e1.onDragOver!('2026-07-01 lunch'))
    expect(wedLunch).toHaveClass('ring-2')
    act(() => carried.e1.onDragOver!(null))
    expect(wedLunch).not.toHaveClass('ring-2')
  })

  it('moves a meal let go of on another slot there at once, and saves it', async () => {
    let release!: () => void
    vi.mocked(updatePlanEntryAction).mockImplementation(
      () => new Promise((res) => { release = () => res({}) }),
    )
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    act(() => carried.e1.onDragOver!('2026-07-01 lunch'))
    act(() => carried.e1.onDrop!('2026-07-01 lunch'))
    act(() => carried.e1.onDragOver!(null))

    expect(updatePlanEntryAction).toHaveBeenCalledWith('e1', { planDate: '2026-07-01', slot: 'lunch' })
    expect(slot('Wed 1 Jul', 'plan.lunch')).not.toHaveClass('ring-2')
    // There before the server answers, after the soup that was added first…
    expect(mealsIn(slot('Wed 1 Jul', 'plan.lunch'))).toEqual(['Soup', 'Roast Chicken'])
    expect(mealsIn(slot('Mon 29 Jun', 'plan.dinner'))).toEqual([])

    await act(async () => { release() })
    // …and the server's copy, sorted by day alone, leaves it where it landed.
    rerender(<WeekPlanner {...week} entries={[{ ...chicken, plan_date: '2026-07-01', meal_slot: 'lunch' }, soup]} />)
    expect(mealsIn(slot('Wed 1 Jul', 'plan.lunch'))).toEqual(['Soup', 'Roast Chicken'])
  })

  it('puts the meal back and says why when the move fails', async () => {
    vi.mocked(updatePlanEntryAction).mockResolvedValue({ error: 'Could not update your plan. Please try again.' })
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    act(() => carried.e1.onDrop!('2026-07-01 lunch'))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not update your plan. Please try again.'))
    await waitFor(() => expect(mealsIn(slot('Mon 29 Jun', 'plan.dinner'))).toEqual(['Roast Chicken']))
    expect(mealsIn(slot('Wed 1 Jul', 'plan.lunch'))).toEqual(['Soup'])
  })

  it('puts the meal back and says so when there’s no signal to move it with', async () => {
    vi.mocked(updatePlanEntryAction).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    act(() => carried.e1.onDrop!('2026-07-01 lunch'))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    await waitFor(() => expect(mealsIn(slot('Mon 29 Jun', 'plan.dinner'))).toEqual(['Roast Chicken']))
  })

  it('leaves a meal let go of on its own slot, or somewhere it can’t make out, alone', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    act(() => carried.e1.onDrop!('2026-06-29 dinner'))
    act(() => carried.e1.onDrop!('2026-07-01 brunch'))
    act(() => carried.e1.onDrop!('nonsense'))
    expect(updatePlanEntryAction).not.toHaveBeenCalled()
  })
})

describe('WeekPlanner eaten meals', () => {
  const mondayDinner = () => mealsIn(slot('Mon 29 Jun', 'plan.dinner'))
  const eatenChicken = { ...chicken, eaten_at: '2026-06-29T19:30:00Z' }
  // Holds the save open until the returned release() is called, to look at the
  // plan before the server answers.
  const holdSave = () => {
    let release!: () => void
    vi.mocked(setPlanEntryEatenAction).mockImplementation(
      () => new Promise((res) => { release = () => res({}) }),
    )
    return () => release()
  }

  beforeEach(() => {
    vi.mocked(setPlanEntryEatenAction).mockReset()
    vi.mocked(setPlanEntryEatenAction).mockResolvedValue({})
    vi.mocked(toast.error).mockClear()
  })

  it('ticks a meal as eaten at once, leaving it in its slot, and saves that', async () => {
    const release = holdSave()
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    fireEvent.click(screen.getByRole('button', { name: 'tick Roast Chicken' }))

    expect(setPlanEntryEatenAction).toHaveBeenCalledWith('e1', true)
    // Ticked where it was before the server answers, the rest of the week alone…
    expect(mondayDinner()).toEqual(['Roast Chicken ✓'])
    expect(mealsIn(slot('Wed 1 Jul', 'plan.lunch'))).toEqual(['Soup'])

    await act(async () => { release() })
    // …and the same in the server's copy.
    rerender(<WeekPlanner {...week} entries={[eatenChicken, soup]} />)
    expect(mondayDinner()).toEqual(['Roast Chicken ✓'])
  })

  it('unticks an eaten meal the same way', async () => {
    const release = holdSave()
    const { rerender } = render(<WeekPlanner {...week} entries={[eatenChicken, soup]} />)
    fireEvent.click(screen.getByRole('button', { name: 'tick Roast Chicken' }))

    expect(setPlanEntryEatenAction).toHaveBeenCalledWith('e1', false)
    expect(mondayDinner()).toEqual(['Roast Chicken'])

    await act(async () => { release() })
    rerender(<WeekPlanner {...week} entries={[chicken, soup]} />)
    expect(mondayDinner()).toEqual(['Roast Chicken'])
  })

  it('puts the meal back as it was and says why when the save fails', async () => {
    vi.mocked(setPlanEntryEatenAction).mockResolvedValue({ error: 'Could not update your plan. Please try again.' })
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    fireEvent.click(screen.getByRole('button', { name: 'tick Roast Chicken' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not update your plan. Please try again.'))
    await waitFor(() => expect(mondayDinner()).toEqual(['Roast Chicken']))
  })

  it('asks what’s used up of what it took, unless it’s unticked again meanwhile', async () => {
    const used = [{ name: 'Chicken', amount: '', rows: [{ name: 'chicken', amount: null }] }]
    vi.mocked(askUsedUp).mockClear()
    vi.mocked(mealTicked).mockClear()
    vi.mocked(setPlanEntryEatenAction).mockResolvedValue({ used })
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    const tick = () => fireEvent.click(screen.getByRole('button', { name: 'tick Roast Chicken' }))
    tick()
    await waitFor(() => expect(askUsedUp).toHaveBeenCalledExactlyOnceWith(null, 'e1', used))
    expect(mealTicked).toHaveBeenLastCalledWith(null, 'e1', true)

    rerender(<WeekPlanner {...week} entries={[eatenChicken, soup]} />)
    vi.mocked(setPlanEntryEatenAction).mockResolvedValue({})
    tick()
    expect(mealTicked).toHaveBeenLastCalledWith(null, 'e1', false)
    await act(async () => {})

    // The answer to the first tick comes once it's unticked.
    rerender(<WeekPlanner {...week} entries={[chicken, soup]} />)
    const answers: ((a: object) => void)[] = []
    vi.mocked(setPlanEntryEatenAction).mockImplementation(() => new Promise((ok) => { answers.push(ok) }))
    tick()
    tick()
    await act(async () => answers.forEach((answer, i) => answer(i ? {} : { used })))
    expect(askUsedUp).toHaveBeenCalledTimes(1)
  })

  it('has nothing to add to the shopping list once every meal is eaten', () => {
    const addWeek = () => screen.getByRole('button', { name: 'plan.addWeekToList' })
    const { rerender } = render(<WeekPlanner {...week} entries={[eatenChicken, soup]} />)
    expect(addWeek()).toBeEnabled()

    rerender(<WeekPlanner {...week} entries={[eatenChicken, { ...soup, eaten_at: '2026-07-01T12:30:00Z' }]} />)
    expect(addWeek()).toBeDisabled()
  })
})

describe('WeekPlanner today', () => {
  // Thursday 2 July 2026, mid-morning, by the phone's clock.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 6, 2, 10))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.querySelector('body > header')?.remove()
  })

  const todayCard = () => document.querySelector<HTMLElement>('[aria-current="date"]')
  // jsdom does no layout: today is `top` px down the screen, 80 high, the rest at 0.
  const placeToday = (top: number) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const at = this.getAttribute('aria-current') === 'date' ? top : 0
      return { top: at, bottom: at && at + 80 } as DOMRect
    })
  const spyScroll = () => vi.spyOn(window, 'scrollTo').mockImplementation(() => {})

  it("marks today's card, and only it", () => {
    render(<WeekPlanner {...week} />)
    expect(within(todayCard()!).getByRole('rowheader')).toHaveAccessibleName('Thu 2 Jul plan.today')
    expect(within(todayCard()!).getByText('plan.today')).toBeInTheDocument()
    expect(screen.getAllByText('plan.today')).toHaveLength(1)
  })

  it('marks no day on another week', () => {
    render(<WeekPlanner {...week} weekStartISO="2026-07-06" />)
    expect(todayCard()).toBeNull()
    expect(screen.queryByText('plan.today')).toBeNull()
  })

  it("brings today's card up under the header pinned there", () => {
    document.body.insertAdjacentHTML('beforeend', '<header></header>')
    Object.defineProperty(document.querySelector('header'), 'offsetHeight', { value: 61 })
    placeToday(1500)
    const scrollTo = spyScroll()

    render(<WeekPlanner {...week} />)
    expect(scrollTo).toHaveBeenCalledWith({ top: 1500 - 61 - 12 })
  })

  it("leaves the page alone when all of today shows already", () => {
    placeToday(window.innerHeight - 80)
    const scrollTo = spyScroll()
    render(<WeekPlanner {...week} />)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("brings it up from under what's pinned to the foot of a phone's screen", () => {
    document.body.insertAdjacentHTML('beforeend', '<nav data-bottom-nav></nav>')
    const nav = document.querySelector('nav[data-bottom-nav]')!
    Object.defineProperty(nav, 'offsetHeight', { value: 57 })
    placeToday(window.innerHeight - 90)
    const scrollTo = spyScroll()
    render(<WeekPlanner {...week} />)
    nav.remove()
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('leaves the page alone once it has been scrolled', () => {
    placeToday(1500)
    const scrollTo = spyScroll()
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(300)
    render(<WeekPlanner {...week} />)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("doesn't scroll again when the week refreshes for a change on another device", () => {
    placeToday(1500)
    const scrollTo = spyScroll()
    const { rerender } = render(<WeekPlanner {...week} />)
    rerender(<WeekPlanner {...week} entries={[chicken]} />)
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })
})

describe('WeekPlanner a meal’s pop-ups', () => {
  beforeEach(() => vi.mocked(updatePlanEntryAction).mockReset().mockResolvedValue({}))
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const note = () => screen.getByRole('textbox')

  it('shows the recipe of the meal tapped, or what there is to change about it', async () => {
    render(<WeekPlanner {...week} entries={[chicken, meal({ id: 'e2', recipe_id: 'r2', recipe_title: 'Soup' })]} />)
    expect(screen.queryByTestId('recipe-view')).toBeNull()
    press('view Soup')
    expect(screen.getByTestId('recipe-view')).toHaveTextContent('r2')
    press('close view')
    expect(screen.queryByTestId('recipe-view')).toBeNull()
    press('edit Roast Chicken')
    expect(screen.getByRole('dialog')).toHaveTextContent('Roast Chicken')
    expect(screen.queryByTestId('recipe-view')).toBeNull()
  })

  it('goes from the recipe to what there is to change about the meal, or to one more dish for it', () => {
    render(<WeekPlanner {...week} entries={[soup]} />)
    press('view Soup')
    press('view: change')
    expect(screen.getByRole('dialog')).toHaveTextContent('Soup')
    expect(screen.queryByTestId('recipe-view')).toBeNull()
    press('common.close')

    press('view Soup')
    press('view: one more')
    expect(screen.queryByTestId('recipe-view')).toBeNull()
    expect(screen.getByTestId('adding')).toHaveTextContent('2026-07-01 lunch')
    press('close adding')
    expect(screen.queryByTestId('adding')).toBeNull()
  })

  it('ticks the meal from its pop-up, which then goes: it’s done', async () => {
    vi.mocked(setPlanEntryEatenAction).mockReset().mockResolvedValue({})
    render(<WeekPlanner {...week} entries={[chicken]} />)
    press('view Roast Chicken')
    expect(screen.getByTestId('recipe-view')).toHaveAttribute('data-eaten', 'false')
    press('view: eaten')
    await waitFor(() => expect(setPlanEntryEatenAction).toHaveBeenCalledExactlyOnceWith('e1', true))
    expect(screen.queryByTestId('recipe-view')).toBeNull()
  })

  it('adds to the meal whose ＋ was pressed', () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken]} />)
    expect(screen.getAllByRole('button', { name: /^plan\.addTo/ })).toHaveLength(21)
    fireEvent.click(within(slot('Wed 1 Jul', 'plan.breakfast')).getByRole('button', { name: 'plan.addTo' }))
    expect(screen.getByTestId('adding')).toHaveTextContent('2026-07-01 breakfast')
    // It goes with the week it's for.
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" entries={[]} />)
    expect(screen.queryByTestId('adding')).toBeNull()
  })

  // Someone else in the room moves the meal while its note is being typed: it's
  // drawn anew in its new place, and the pop-up went with the old one.
  it('keeps what’s being typed when someone else moves the meal, and saves only that', async () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken]} />)
    press('edit Roast Chicken')
    fireEvent.change(note(), { target: { value: 'for Ana' } })
    rerender(<WeekPlanner {...week} entries={[{ ...chicken, meal_slot: 'lunch', servings: 6 }]} />)
    expect(note()).toHaveValue('for Ana')
    press('common.save')
    await waitFor(() => expect(updatePlanEntryAction).toHaveBeenCalledWith('e1', { note: 'for Ana' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('keeps it even when someone else takes the meal off, to be told so on saving', async () => {
    vi.mocked(updatePlanEntryAction).mockResolvedValue({ error: 'plan.mealGone' })
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken]} />)
    press('edit Roast Chicken')
    fireEvent.change(note(), { target: { value: 'for Ana' } })
    rerender(<WeekPlanner {...week} entries={[]} />)
    press('common.save')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('plan.mealGone'))
    expect(note()).toHaveValue('for Ana')
  })

  it('goes with the week it was on, not to open again on coming back', async () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken]} />)
    press('edit Roast Chicken')
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" entries={[]} />)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    rerender(<WeekPlanner {...week} entries={[chicken]} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('WeekPlanner taking a meal off', () => {
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const fish = { ...chicken, id: 'e3', recipe_id: 'r3', recipe_title: 'Fish', created_at: '2026-06-28T00:00:00Z' }
  const mondayDinner = () => mealsIn(slot('Mon 29 Jun', 'plan.dinner'))
  // The Undo of what was last said.
  const undo = () => {
    const [, options] = vi.mocked(toast).mock.calls.at(-1)!
    act(() => (options as unknown as { action: { onClick: () => void } }).action.onClick())
  }
  beforeEach(() => {
    vi.mocked(removePlanEntryAction).mockReset().mockResolvedValue({ meal: chicken })
    vi.mocked(putBackPlanEntryAction).mockReset().mockResolvedValue({})
    vi.mocked(toast).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it.each([
    ['the pop-up with its recipe', ['view Roast Chicken', 'view: off']],
    ['the one to change it in', ['edit Roast Chicken', 'plan.remove']],
  ])('takes it from the screen at once, in %s, and can put it back where it was', async (_where, taps) => {
    let answer!: () => void
    vi.mocked(removePlanEntryAction).mockImplementation(() => new Promise((res) => { answer = () => res({ meal: chicken }) }))
    vi.mocked(putBackPlanEntryAction).mockImplementation(() => new Promise((res) => { answer = () => res({}) }))
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, fish, soup]} />)
    taps.forEach(press)
    expect(removePlanEntryAction).toHaveBeenCalledExactlyOnceWith('e1')
    expect(mondayDinner()).toEqual(['Fish'])
    expect(screen.queryByTestId('recipe-view')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(toast).not.toHaveBeenCalled()

    await act(async () => answer())
    rerender(<WeekPlanner {...week} entries={[fish, soup]} />)
    expect(toast).toHaveBeenCalledExactlyOnceWith('plan.removed', { duration: UNDO_MS, action: { label: 'common.undo', onClick: expect.any(Function) } })

    undo()
    expect(putBackPlanEntryAction).toHaveBeenCalledExactlyOnceWith(chicken)
    expect(mondayDinner()).toEqual(['Roast Chicken', 'Fish'])
    await act(async () => answer())
    rerender(<WeekPlanner {...week} entries={[chicken, fish, soup]} />)
    expect(mondayDinner()).toEqual(['Roast Chicken', 'Fish'])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('puts it back by itself, and says so, when there’s no reaching the server', async () => {
    vi.mocked(removePlanEntryAction).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<WeekPlanner {...week} entries={[chicken]} />)
    press('view Roast Chicken')
    press('view: off')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('plan.removeFailed'))
    await waitFor(() => expect(mondayDinner()).toEqual(['Roast Chicken']))
    expect(toast).not.toHaveBeenCalled()
  })

  it('says why when it can’t be put back', async () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken]} />)
    press('view Roast Chicken')
    press('view: off')
    await waitFor(() => expect(toast).toHaveBeenCalled())
    rerender(<WeekPlanner {...week} entries={[]} />)
    vi.mocked(putBackPlanEntryAction).mockResolvedValueOnce({ error: 'plan.recipeGone' }).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    undo()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('plan.recipeGone'))
    undo()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('plan.putBackFailed'))
    await waitFor(() => expect(mondayDinner()).toEqual([]))
  })

  // One without a recipe can't be planned.
  it.each([
    ['its recipe has gone', { meal: { ...chicken, recipe_title: null } }],
    ['someone else had taken it off already', {}],
  ])('has no Undo when %s', async (_why, answer) => {
    vi.mocked(removePlanEntryAction).mockResolvedValue(answer)
    render(<WeekPlanner {...week} entries={[chicken]} />)
    press('view Roast Chicken')
    press('view: off')
    await waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith('plan.removedNameless'))
  })
})

describe('WeekPlanner the first day of the week', () => {
  beforeEach(() => replace.mockClear())
  it('is chosen in a pop-up, from the menu, which says what it is now', async () => {
    render(<WeekPlanner {...week} />)
    expect(screen.queryByTestId('week-start')).toBeNull()
    await fromMenu('plan.weekStarts')
    expect(await screen.findByTestId('week-start')).toBeInTheDocument()
  })
  // Weeks from Monday, and Tuesday 29 December: `day` is today.
  const plan = (day: string, weekStartISO: string, roomId: string | null = null) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${day}T12:00:00`))
    render(<WeekPlanner {...baseProps} roomId={roomId} weekStartISO={weekStartISO} todayWeekISO="2026-12-28" />)
  }
  afterEach(() => vi.useRealTimers())

  // It went by the first of the days in view, which can belong to the week
  // before: from Wednesdays on, today was gone from the page.
  it.each([
    [0, '2026-12-27'], [1, '2026-12-28'], [2, '2026-12-29'], [3, '2026-12-23'], [4, '2026-12-24'], [5, '2026-12-25'], [6, '2026-12-26'],
  ])('keeps today in view, weeks starting on day %i', (from, first) => {
    plan('2026-12-29', '2026-12-28')
    weekStartChanged(from)
    expect(replace).toHaveBeenCalledExactlyOnceWith(`/plan?week=${first}`)
  })

  it('keeps most of the days of any other week', () => {
    plan('2026-12-29', '2027-01-04', 'room-1')
    weekStartChanged(0)
    expect(replace).toHaveBeenLastCalledWith('/rooms/room-1/plan?week=2027-01-03')
    weekStartChanged(6)
    expect(replace).toHaveBeenLastCalledWith('/rooms/room-1/plan?week=2027-01-02')
    weekStartChanged(4)
    expect(replace).toHaveBeenLastCalledWith('/rooms/room-1/plan?week=2027-01-07')
  })
})

describe('WeekPlanner order within a meal', () => {
  // Added in one go, they carry the same moment, and the one ticked comes last
  // from the database, which only sorts by day.
  it('stays the same for dishes that came together', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => meal({ id, recipe_title: `Soup ${id}` }))
    const { rerender } = render(<WeekPlanner {...week} entries={[a, b, c]} />)
    const order = () => mealsIn(slot('Mon 29 Jun', 'plan.dinner')).map((name) => name!.slice(0, 6))
    expect(order()).toEqual(['Soup a', 'Soup b', 'Soup c'])
    rerender(<WeekPlanner {...week} entries={[c, b, { ...a, eaten_at: '2026-06-29T19:00:00Z' }]} />)
    expect(order()).toEqual(['Soup a', 'Soup b', 'Soup c'])
  })
})

describe('WeekPlanner random fill', () => {
  // Left open while the week changed, it asked for the days of the week before.
  it('starts anew with the week', () => {
    const { rerender } = render(<WeekPlanner {...week} />)
    const open = () => screen.getByRole('button', { name: 'random fill' }).getAttribute('aria-expanded')
    fireEvent.click(screen.getByRole('button', { name: 'random fill' }))
    rerender(<WeekPlanner {...week} entries={[chicken]} />)
    expect(open()).toBe('true')
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" />)
    expect(open()).toBe('false')
  })

  it('is for the week in view, with the plan’s own recipes', () => {
    const recipes = [aRecipe({ id: 'r1' }), aRecipe({ id: 'r2' }), aRecipe({ id: 'r3' })]
    const { unmount } = render(<WeekPlanner {...week} recipes={recipes} roomId="room-1" atHome />)
    expect(randomFill).toMatchObject({ weekStartISO: '2026-06-29', recipes, roomId: 'room-1', atHome: true, avoid: [] })
    unmount()
    render(<WeekPlanner {...week} />)
    expect(randomFill).toMatchObject({ weekStartISO: '2026-06-29', recipes: [], roomId: null, atHome: false, avoid: [] })
  })

  it('is told which dish has gone from which meal since the plan was opened, so another is picked there', () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    expect(randomFill!.avoid).toEqual([])
    // The chicken is taken off Monday's dinner (here, or on someone else's phone).
    rerender(<WeekPlanner {...week} entries={[soup]} />)
    expect(randomFill!.avoid).toEqual([{ planDate: '2026-06-29', slot: 'dinner', recipeId: 'r1' }])
    // Still known after the week changes again; a meal added isn't one gone.
    rerender(<WeekPlanner {...week} entries={[soup, meal({ id: 'e3', recipe_id: 'r9', plan_date: '2026-06-30' })]} />)
    expect(randomFill!.avoid).toEqual([{ planDate: '2026-06-29', slot: 'dinner', recipeId: 'r1' }])
  })

  it('counts a meal moved elsewhere as gone from where it was', () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    rerender(<WeekPlanner {...week} entries={[{ ...chicken, plan_date: '2026-07-02', meal_slot: 'lunch' }, soup]} />)
    expect(randomFill!.avoid).toEqual([{ planDate: '2026-06-29', slot: 'dinner', recipeId: 'r1' }])
  })

  it('starts afresh on another week, or another plan', () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    rerender(<WeekPlanner {...week} entries={[soup]} />)
    // Next week's meals aren't this week's gone.
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" entries={[]} />)
    expect(randomFill!.avoid).toEqual([])
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" entries={[meal({ id: 'n1', plan_date: '2026-07-06' })]} />)
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" roomId="room-1" entries={[]} />)
    expect(randomFill!.avoid).toEqual([])
  })
})

describe('WeekPlanner delete all', () => {
  const ask = async () => {
    await fromMenu('plan.clearAll')
    await screen.findByRole('dialog')
  }
  const asking = () => screen.queryByRole('dialog')
  const yes = () => within(screen.getByRole('dialog')).getByRole('button', { name: 'plan.clearConfirm' })
  const mondayDinner = () => mealsIn(slot('Mon 29 Jun', 'plan.dinner'))
  const wednesdayLunch = () => mealsIn(slot('Wed 1 Jul', 'plan.lunch'))
  beforeEach(() => {
    vi.mocked(clearWeekAction).mockReset()
    vi.mocked(clearWeekAction).mockResolvedValue({ removed: 2 })
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('asks first, in a pop-up of its own, then takes every meal off the week in view at once', async () => {
    let release!: () => void
    vi.mocked(clearWeekAction).mockImplementation(() => new Promise((res) => { release = () => res({ removed: 2 }) }))
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} roomId="room-1" />)
    // Nothing to answer until it's pressed.
    expect(asking()).toBeNull()
    await ask()
    // A pop-up that says what's about to go: nothing yet, it wants a yes, and
    // the safe choice has the focus.
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'plan.clearTitle' })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('plan.clearBody')
    expect(clearWeekAction).not.toHaveBeenCalled()
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'common.cancel' })).toHaveFocus())
    expect(mondayDinner()).toEqual(['Roast Chicken'])

    fireEvent.click(yes())
    expect(clearWeekAction).toHaveBeenCalledWith('2026-06-29', 'room-1')
    // Gone from the screen before the server answers, and so is the question.
    expect(mondayDinner()).toEqual([])
    expect(wednesdayLunch()).toEqual([])
    await waitFor(() => expect(asking()).toBeNull())

    await act(async () => { release() })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('plan.clearedAll'))
    rerender(<WeekPlanner {...week} entries={[]} roomId="room-1" />)
    // With nothing left for it to delete.
    expect(await inMenu('plan.clearAll')).toHaveAttribute('aria-disabled', 'true')
  })

  it('says a room’s plan goes for everyone in it, and only for a room', async () => {
    const { unmount } = render(<WeekPlanner {...week} entries={[chicken, soup]} roomId="room-1" />)
    await ask()
    expect(screen.getByRole('dialog')).toHaveTextContent('plan.clearRoom')
    unmount()

    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    await ask()
    expect(screen.getByRole('dialog')).toHaveTextContent('plan.clearBody')
    expect(screen.getByRole('dialog')).not.toHaveTextContent('plan.clearRoom')
  })

  it.each([
    ['Cancel', () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'common.cancel' }))],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
  ])('backs out on %s, deleting nothing', async (_how, back) => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    await ask()
    back()
    await waitFor(() => expect(asking()).toBeNull())
    expect(clearWeekAction).not.toHaveBeenCalled()
    expect(mondayDinner()).toEqual(['Roast Chicken'])
    expect(await inMenu('plan.clearAll')).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('has nothing to delete on a week with no meals', async () => {
    render(<WeekPlanner {...week} />)
    expect(await inMenu('plan.clearAll')).toHaveAttribute('aria-disabled', 'true')
  })

  it('puts the meals back and says so when it failed, or there’s no reaching the server', async () => {
    vi.mocked(clearWeekAction).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    await ask()
    fireEvent.click(yes())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('plan.clearFailed'))
    await waitFor(() => expect(mondayDinner()).toEqual(['Roast Chicken']))
    expect(wednesdayLunch()).toEqual(['Soup'])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('stops asking when the week changes, or when someone else has deleted them meanwhile', async () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    await ask()
    rerender(<WeekPlanner {...week} entries={[]} />)
    await waitFor(() => expect(asking()).toBeNull())
    // And doesn't start asking again by itself when a meal comes back.
    rerender(<WeekPlanner {...week} entries={[chicken]} />)
    expect(asking()).toBeNull()

    await ask()
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" entries={[meal({ id: 'n1', plan_date: '2026-07-06' })]} />)
    await waitFor(() => expect(asking()).toBeNull())
    expect(clearWeekAction).not.toHaveBeenCalled()
  })
})

describe('WeekPlanner copy last week', () => {
  const copy = () => fromMenu('plan.copyLastWeek')
  beforeEach(() => {
    vi.mocked(copyLastWeekAction).mockReset()
    vi.mocked(removePlanEntriesAction).mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.info).mockClear()
  })

  it('copies last week into the week in view, with an Undo that takes back what came', async () => {
    vi.mocked(copyLastWeekAction).mockResolvedValue({ found: 3, ids: ['n1', 'n2'] })
    vi.mocked(removePlanEntriesAction).mockResolvedValue({})
    render(<WeekPlanner {...week} roomId="room-1" />)
    await copy()

    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(copyLastWeekAction).toHaveBeenCalledWith('2026-06-29', 'room-1')
    const [message, options] = vi.mocked(toast.success).mock.calls[0]
    expect(message).toBe('plan.copiedLastWeek')
    act(() => (options as unknown as { action: { onClick: () => void } }).action.onClick())
    await waitFor(() => expect(removePlanEntriesAction).toHaveBeenCalledWith(['n1', 'n2']))
  })

  it.each([
    [{ found: 0, ids: [] }, 'plan.nothingLastWeek'],
    [{ found: 2, ids: [] }, 'plan.lastWeekAlreadyHere'],
  ])('says why nothing came: %o', async (result, message) => {
    vi.mocked(copyLastWeekAction).mockResolvedValue(result)
    render(<WeekPlanner {...week} />)
    await copy()
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(message))
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('WeekPlanner adding the week to the shopping list', () => {
  const add = () => fireEvent.click(screen.getByRole('button', { name: 'plan.addWeekToList' }))
  beforeEach(() => {
    vi.mocked(addWeekToShoppingListAction).mockReset()
    for (const say of [toast.success, toast.error, toast.info]) vi.mocked(say).mockClear()
    push.mockClear()
    keepForOffline.mockClear()
  })

  it('says how many meals went, and goes to the list', async () => {
    vi.mocked(addWeekToShoppingListAction).mockResolvedValue({ meals: 2, missing: 0 })
    render(<WeekPlanner {...week} roomId="room-1" entries={[chicken, soup]} />)
    add()
    await waitFor(() => expect(push).toHaveBeenCalledWith('/rooms/room-1/shopping-list'))
    expect(addWeekToShoppingListAction).toHaveBeenCalledWith('2026-06-29', 'room-1')
    expect(toast.success).toHaveBeenCalledWith('plan.addedMeals', { description: undefined })
    expect(keepForOffline).not.toHaveBeenCalled() // which the list sees to
  })

  it('leaves them where they are once they’ve gone to another page', async () => {
    let answer!: (a: { meals: number; missing: number }) => void
    vi.mocked(addWeekToShoppingListAction).mockImplementation(() => new Promise((res) => { answer = res }))
    const { unmount } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    add()
    unmount()
    await act(async () => answer({ meals: 2, missing: 0 }))
    expect(toast.success).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    // The copy kept of the list for the shop has to have them, though.
    expect(keepForOffline.mock.calls).toEqual([['/shopping-list']])
  })

  // A room's recipe that someone has since moved to their own used to fail the
  // whole week for everyone else.
  it('says that some couldn’t go, their recipes gone from the room', async () => {
    vi.mocked(addWeekToShoppingListAction).mockResolvedValue({ meals: 1, missing: 1 })
    render(<WeekPlanner {...week} roomId="room-1" entries={[chicken, soup]} />)
    add()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('plan.addedMeals', { description: 'plan.mealsLeftOut' }))
  })

  it('stays where it is when none could', async () => {
    vi.mocked(addWeekToShoppingListAction).mockResolvedValue({ meals: 0, missing: 2 })
    render(<WeekPlanner {...week} roomId="room-1" entries={[chicken, soup]} />)
    add()
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('plan.mealsLeftOut'))
    expect(push).not.toHaveBeenCalled()
  })

  it('says so with no signal, rather than breaking the page', async () => {
    vi.mocked(addWeekToShoppingListAction).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    add()
    // Without an answer, it may be there already, and would be twice.
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('shop.addUnsure'))
    expect(push).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'plan.addWeekToList' })).toBeEnabled()
  })
})
