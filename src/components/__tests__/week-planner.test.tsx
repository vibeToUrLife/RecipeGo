import { render, screen, within, fireEvent, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { WeekPlanner } from '@/components/week-planner'
import { clearWeekAction, copyLastWeekAction, movePlanEntryAction, removePlanEntriesAction, setPlanEntryEatenAction } from '@/app/plan/actions'
import { PLAN_ENTRY_DRAG_TYPE } from '@/lib/plan/drag'
import { toast } from 'sonner'
import type { MealPlanEntryView } from '@/lib/db-types'

// WeekPlanner pulls in a router, toast, a server action, and three child
// components — none relevant to the week-nav label, so stub them out.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string) => k,
  useLocale: () => 'en',
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@/app/plan/actions', () => ({
  addWeekToShoppingListAction: vi.fn(),
  clearWeekAction: vi.fn(),
  copyLastWeekAction: vi.fn(),
  movePlanEntryAction: vi.fn(),
  removePlanEntriesAction: vi.fn(),
  setPlanEntryEatenAction: vi.fn(),
}))
vi.mock('@/components/add-meal-dialog', () => ({ AddMealDialog: () => null }))
// Just the title, with a ✓ after it once eaten, to show which meal sits in which
// slot and whether it's been eaten; and the button that ticks it (named by a
// label, not text, so it isn't counted as a meal).
// What each meal was handed for a finger carrying it (see PlannedMeal), for the
// tests to play the finger.
type Carry = { onDragOver?: (cell: string | null) => void; onDrop?: (cell: string) => void }
const carried: Record<string, Carry> = {}
vi.mock('@/components/planned-meal', () => ({
  PlannedMeal: ({ entry, onToggleEaten, onDragOver, onDrop }: { entry: MealPlanEntryView; onToggleEaten: () => void } & Carry) => {
    carried[entry.id] = { onDragOver, onDrop }
    return (
      <span>
        {entry.recipe_title}
        {entry.eaten_at && ' ✓'}
        <button type="button" aria-label={`tick ${entry.recipe_title}`} onClick={onToggleEaten} />
      </span>
    )
  },
}))
vi.mock('@/components/week-start-selector', () => ({ WeekStartSelector: () => null }))
// The random fill has its own tests; here, just what the planner hands it.
let randomFill: Record<string, unknown> | undefined
vi.mock('@/components/random-fill-dialog', () => ({
  RandomFillDialog: (props: Record<string, unknown>) => {
    randomFill = props
    return <button type="button">random fill</button>
  },
}))

const baseProps = { entries: [], recipes: [], roomId: null, weekStartsOn: 1 }

describe('WeekPlanner week-nav label', () => {
  it('shows the viewed week range and hides the jump button on the current week', () => {
    render(<WeekPlanner {...baseProps} weekStartISO="2026-06-29" todayWeekISO="2026-06-29" />)
    // Middle label reflects the week in view (Mon 29 Jun – Sun 5 Jul).
    expect(screen.getByText(/29 Jun.*5 Jul/)).toBeInTheDocument()
    // Already on the current week → no "this week" jump button.
    expect(screen.queryByText('plan.thisWeek')).toBeNull()
    // Arrows point one week back / forward.
    expect(document.querySelector('a[href="/plan?week=2026-06-22"]')).not.toBeNull()
    expect(document.querySelector('a[href="/plan?week=2026-07-06"]')).not.toBeNull()
  })

  it('shows the next-week range and a jump-back button when viewing next week', () => {
    render(<WeekPlanner {...baseProps} weekStartISO="2026-07-06" todayWeekISO="2026-06-29" />)
    // Label now shows next week's dates, proving it changes as you navigate.
    expect(screen.getByText(/6 Jul.*12 Jul/)).toBeInTheDocument()
    // Off the current week → jump-back button appears, linking to today's week.
    expect(screen.getByText('plan.thisWeek').closest('a')).toHaveAttribute('href', '/plan?week=2026-06-29')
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
    await userEvent.click(screen.getByRole('button', { name: 'print.plan' }))

    expect(print).toHaveBeenCalledTimes(1)
  })

  it('leaves the week range on the sheet while the controls around it opt out', () => {
    render(<WeekPlanner {...baseProps} weekStartISO="2026-06-29" todayWeekISO="2026-06-29" />)
    // The range is the printout's only clue about which week it covers, so it
    // must not inherit print:hidden from an ancestor.
    const range = screen.getByText(/29 Jun.*5 Jul/)
    expect(range.closest('.print\\:hidden')).toBeNull()
    // The arrows either side of it are screen-only.
    expect(document.querySelector('a[href="/plan?week=2026-06-22"]')).toHaveClass('print:hidden')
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

// One meal slot of one day, found by the labels on screen.
const slot = (day: string, name: string) =>
  within(screen.getByText(day).parentElement!).getByText(name).parentElement!
const mealsIn = (el: HTMLElement) =>
  within(el).queryAllByText(/Roast Chicken|Soup/).map((n) => n.textContent)

describe('WeekPlanner drag and drop', () => {
  // A drag in progress, as the browser shows it to each slot it passes over.
  const drag = (data: Record<string, string>) => ({
    types: Object.keys(data),
    getData: (type: string) => data[type] ?? '',
    dropEffect: 'none',
  })
  const mealDrag = (id: string) => drag({ [PLAN_ENTRY_DRAG_TYPE]: id })

  beforeEach(() => {
    vi.mocked(movePlanEntryAction).mockReset()
    vi.mocked(movePlanEntryAction).mockResolvedValue({ ok: true })
    vi.mocked(toast.error).mockClear()
  })

  it('moves a meal dropped on another slot there at once, and saves it', async () => {
    let release!: () => void
    vi.mocked(movePlanEntryAction).mockImplementation(
      () => new Promise((res) => { release = () => res({ ok: true }) }),
    )
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    const wedLunch = slot('Wed 1 Jul', 'plan.lunch')

    // Taking the drag is what lets the browser drop it here; the slot lights up.
    expect(fireEvent.dragOver(wedLunch, { dataTransfer: mealDrag('e1') })).toBe(false)
    expect(wedLunch).toHaveClass('ring-2')
    fireEvent.drop(wedLunch, { dataTransfer: mealDrag('e1') })

    expect(movePlanEntryAction).toHaveBeenCalledWith('e1', '2026-07-01', 'lunch')
    expect(wedLunch).not.toHaveClass('ring-2')
    // There before the server answers, after the soup that was added first…
    expect(mealsIn(wedLunch)).toEqual(['Soup', 'Roast Chicken'])
    expect(mealsIn(slot('Mon 29 Jun', 'plan.dinner'))).toEqual([])

    await act(async () => { release() })
    // …and the server's copy, sorted by day alone, leaves it where it landed.
    rerender(<WeekPlanner {...week} entries={[{ ...chicken, plan_date: '2026-07-01', meal_slot: 'lunch' }, soup]} />)
    expect(mealsIn(slot('Wed 1 Jul', 'plan.lunch'))).toEqual(['Soup', 'Roast Chicken'])
  })

  it('leaves a meal dropped back on its own slot alone', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    fireEvent.drop(slot('Mon 29 Jun', 'plan.dinner'), { dataTransfer: mealDrag('e1') })
    expect(movePlanEntryAction).not.toHaveBeenCalled()
  })

  it('puts the meal back and says why when the move fails', async () => {
    vi.mocked(movePlanEntryAction).mockResolvedValue({ error: 'Could not update your plan. Please try again.' })
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    fireEvent.drop(slot('Wed 1 Jul', 'plan.lunch'), { dataTransfer: mealDrag('e1') })

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not update your plan. Please try again.'))
    await waitFor(() => expect(mealsIn(slot('Mon 29 Jun', 'plan.dinner'))).toEqual(['Roast Chicken']))
    expect(mealsIn(slot('Wed 1 Jul', 'plan.lunch'))).toEqual(['Soup'])
  })

  it('ignores dragged text, links and files', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    const wedLunch = slot('Wed 1 Jul', 'plan.lunch')
    const text = drag({ 'text/plain': 'e1' })

    // Not taken, so the browser won't drop it here.
    expect(fireEvent.dragOver(wedLunch, { dataTransfer: text })).toBe(true)
    expect(wedLunch).not.toHaveClass('ring-2')
    fireEvent.drop(wedLunch, { dataTransfer: text })
    expect(movePlanEntryAction).not.toHaveBeenCalled()
  })

  it("ignores a meal that isn't on this week's grid", () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    fireEvent.drop(slot('Wed 1 Jul', 'plan.lunch'), { dataTransfer: mealDrag('from-another-tab') })
    expect(movePlanEntryAction).not.toHaveBeenCalled()
  })

  it('stops lighting up a slot once the drag has left it', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    const wedLunch = slot('Wed 1 Jul', 'plan.lunch')
    const leave = (to: Element) => {
      const e = new Event('dragleave', { bubbles: true })
      Object.defineProperty(e, 'relatedTarget', { value: to })
      fireEvent(wedLunch, e)
    }
    fireEvent.dragOver(wedLunch, { dataTransfer: mealDrag('e1') })

    leave(within(wedLunch).getByText('Soup')) // onto a meal inside it: still over it
    expect(wedLunch).toHaveClass('ring-2')
    leave(document.body)
    expect(wedLunch).not.toHaveClass('ring-2')
  })
})

describe('WeekPlanner drag and drop with a finger', () => {
  beforeEach(() => {
    vi.mocked(movePlanEntryAction).mockReset()
    vi.mocked(movePlanEntryAction).mockResolvedValue({ ok: true })
  })

  it('marks each slot for a finger to find it by', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    expect(slot('Wed 1 Jul', 'plan.lunch')).toHaveAttribute('data-plan-cell', '2026-07-01 lunch')
    expect(slot('Mon 29 Jun', 'plan.dinner')).toHaveAttribute('data-plan-cell', '2026-06-29 dinner')
  })

  it('lights up the slot under the finger, and only while it’s there', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    const wedLunch = slot('Wed 1 Jul', 'plan.lunch')
    act(() => carried.e1.onDragOver!('2026-07-01 lunch'))
    expect(wedLunch).toHaveClass('ring-2')
    act(() => carried.e1.onDragOver!(null))
    expect(wedLunch).not.toHaveClass('ring-2')
  })

  it('moves a meal let go of on another slot there at once, and saves it', async () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    act(() => carried.e1.onDrop!('2026-07-01 lunch'))
    expect(movePlanEntryAction).toHaveBeenCalledWith('e1', '2026-07-01', 'lunch')
    expect(mealsIn(slot('Wed 1 Jul', 'plan.lunch'))).toEqual(['Soup', 'Roast Chicken'])
    expect(mealsIn(slot('Mon 29 Jun', 'plan.dinner'))).toEqual([])
    await waitFor(() => expect(movePlanEntryAction).toHaveBeenCalledTimes(1))
  })

  it('leaves a meal let go of on its own slot, or somewhere it can’t make out, alone', () => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    act(() => carried.e1.onDrop!('2026-06-29 dinner'))
    act(() => carried.e1.onDrop!('2026-07-01 brunch'))
    act(() => carried.e1.onDrop!('nonsense'))
    expect(movePlanEntryAction).not.toHaveBeenCalled()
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
      () => new Promise((res) => { release = () => res({ ok: true }) }),
    )
    return () => release()
  }

  beforeEach(() => {
    vi.mocked(setPlanEntryEatenAction).mockReset()
    vi.mocked(setPlanEntryEatenAction).mockResolvedValue({ ok: true })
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
    document.querySelectorAll('body > header, body > nav').forEach((el) => el.remove())
  })

  const todayCard = () => document.querySelector<HTMLElement>('[aria-current="date"]')
  // jsdom does no layout: today's card starts `top` px down the screen, the rest at 0.
  const placeToday = (top: number) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: this.getAttribute('aria-current') === 'date' ? top : 0 } as DOMRect
    })
  const spyScroll = () => vi.spyOn(window, 'scrollTo').mockImplementation(() => {})

  it("marks today's card, and only it", () => {
    render(<WeekPlanner {...week} />)
    expect(todayCard()).toHaveTextContent('Thu 2 Jul')
    expect(within(todayCard()!).getByText('plan.today')).toBeInTheDocument()
    expect(screen.getAllByText('plan.today')).toHaveLength(1)
  })

  it('marks no day on another week', () => {
    render(<WeekPlanner {...week} weekStartISO="2026-07-06" />)
    expect(todayCard()).toBeNull()
    expect(screen.queryByText('plan.today')).toBeNull()
  })

  it("brings today's card up under the header and the pill row pinned there", () => {
    // What's pinned to the top: a 61px header, and a 44px pill row under it.
    document.body.insertAdjacentHTML('beforeend',
      '<header style="position: sticky; top: 0px"></header><nav style="position: sticky; top: 61px"></nav>')
    Object.defineProperty(document.querySelector('header'), 'offsetHeight', { value: 61 })
    Object.defineProperty(document.querySelector('nav'), 'offsetHeight', { value: 44 })
    placeToday(1500)
    const scrollTo = spyScroll()

    render(<WeekPlanner {...week} />)
    expect(scrollTo).toHaveBeenCalledWith({ top: 1500 - 61 - 44 - 12 })
  })

  it("leaves the page alone when today's card is already in the top half of the screen", () => {
    placeToday(window.innerHeight / 2 - 1)
    const scrollTo = spyScroll()
    render(<WeekPlanner {...week} />)
    expect(scrollTo).not.toHaveBeenCalled()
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

describe('WeekPlanner random fill', () => {
  it('offers it beside copying last week, for the week in view and the plan’s own recipes', () => {
    const recipes = [{ id: 'r1' }, { id: 'r2' }, { id: 'r3' }] as unknown as Parameters<typeof WeekPlanner>[0]['recipes']
    render(<WeekPlanner {...week} recipes={recipes} roomId="room-1" />)
    expect(randomFill).toEqual({ weekStartISO: '2026-06-29', recipeCount: 3, roomId: 'room-1', avoid: [] })
    const button = screen.getByRole('button', { name: 'random fill' })
    expect(button.parentElement).toBe(screen.getByRole('button', { name: 'plan.copyLastWeek' }).parentElement)
    // With the other controls, off the printed plan.
    expect(button.parentElement).toHaveClass('print:hidden')
  })

  it('is for your own plan too', () => {
    render(<WeekPlanner {...week} />)
    expect(randomFill).toEqual({ weekStartISO: '2026-06-29', recipeCount: 0, roomId: null, avoid: [] })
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
  const ask = () => fireEvent.click(screen.getByRole('button', { name: 'plan.clearAll' }))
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
    ask()
    // A pop-up that says what's about to go, not another button in the row:
    // nothing yet, it wants a yes, and the safe choice has the focus.
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'plan.clearTitle' })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('plan.clearBody')
    // (The page behind is hidden from screen readers while it asks.)
    expect(screen.getByRole('button', { name: 'plan.copyLastWeek', hidden: true }).parentElement).not.toContainElement(yes())
    expect(clearWeekAction).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: 'common.cancel' })).toHaveFocus()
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
    // Back to the one button, with nothing left for it to delete.
    expect(screen.getByRole('button', { name: 'plan.clearAll' })).toBeDisabled()
  })

  it('says a room’s plan goes for everyone in it, and only for a room', () => {
    const { unmount } = render(<WeekPlanner {...week} entries={[chicken, soup]} roomId="room-1" />)
    ask()
    expect(screen.getByRole('dialog')).toHaveTextContent('plan.clearRoom')
    unmount()

    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    ask()
    expect(screen.getByRole('dialog')).toHaveTextContent('plan.clearBody')
    expect(screen.getByRole('dialog')).not.toHaveTextContent('plan.clearRoom')
  })

  it.each([
    ['Cancel', () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'common.cancel' }))],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
  ])('backs out on %s, deleting nothing', async (_how, back) => {
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    ask()
    back()
    await waitFor(() => expect(asking()).toBeNull())
    expect(clearWeekAction).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'plan.clearAll' })).toBeEnabled()
    expect(mondayDinner()).toEqual(['Roast Chicken'])
  })

  it('has nothing to delete on a week with no meals', () => {
    render(<WeekPlanner {...week} />)
    expect(screen.getByRole('button', { name: 'plan.clearAll' })).toBeDisabled()
  })

  it('sits with the other controls, off the printed plan', () => {
    render(<WeekPlanner {...week} entries={[chicken]} />)
    const button = screen.getByRole('button', { name: 'plan.clearAll' })
    expect(button.parentElement).toBe(screen.getByRole('button', { name: 'plan.copyLastWeek' }).parentElement)
    expect(button.parentElement).toHaveClass('print:hidden')
  })

  it.each([
    ['the server says it couldn’t', () => vi.mocked(clearWeekAction).mockResolvedValue({ error: 'Could not delete the week’s meals. Please try again.' })],
    ['there’s no reaching the server', () => vi.mocked(clearWeekAction).mockRejectedValue(new TypeError('Failed to fetch'))],
  ])('puts the meals back and says so, in the app’s own words, when %s', async (_why, fail) => {
    fail()
    render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    ask()
    fireEvent.click(yes())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('plan.clearFailed'))
    await waitFor(() => expect(mondayDinner()).toEqual(['Roast Chicken']))
    expect(wednesdayLunch()).toEqual(['Soup'])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('stops asking when the week changes, or when someone else has deleted them meanwhile', async () => {
    const { rerender } = render(<WeekPlanner {...week} entries={[chicken, soup]} />)
    ask()
    rerender(<WeekPlanner {...week} entries={[]} />)
    await waitFor(() => expect(asking()).toBeNull())
    // And doesn't start asking again by itself when a meal comes back.
    rerender(<WeekPlanner {...week} entries={[chicken]} />)
    expect(asking()).toBeNull()

    ask()
    expect(asking()).not.toBeNull()
    rerender(<WeekPlanner {...week} weekStartISO="2026-07-06" entries={[meal({ id: 'n1', plan_date: '2026-07-06' })]} />)
    await waitFor(() => expect(asking()).toBeNull())
    expect(clearWeekAction).not.toHaveBeenCalled()
  })
})

describe('WeekPlanner copy last week', () => {
  const copy = () => fireEvent.click(screen.getByRole('button', { name: 'plan.copyLastWeek' }))
  beforeEach(() => {
    vi.mocked(copyLastWeekAction).mockReset()
    vi.mocked(removePlanEntriesAction).mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.info).mockClear()
  })

  it('copies last week into the week in view, with an Undo that takes back what came', async () => {
    vi.mocked(copyLastWeekAction).mockResolvedValue({ found: 3, ids: ['n1', 'n2'] })
    vi.mocked(removePlanEntriesAction).mockResolvedValue({ ok: true })
    render(<WeekPlanner {...week} roomId="room-1" />)
    copy()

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
    copy()
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(message))
    expect(toast.success).not.toHaveBeenCalled()
  })
})
