import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RandomFillDialog } from '@/components/random-fill-dialog'
import { randomFillAction, removePlanEntriesAction } from '@/app/plan/actions'
import { aRecipe } from '@/lib/__tests__/a-recipe'
import { toast } from 'sonner'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k, useLocale: () => 'en' }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@/app/plan/actions', () => ({ randomFillAction: vi.fn(), removePlanEntriesAction: vi.fn() }))

// The week of Monday 29 June 2026.
const WEEK = '2026-06-29'
const DAYS = ['2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05']
const MEALS = ['breakfast', 'lunch', 'dinner']
const ANY = { favourite: false, quick: false, category: null }
const recipes = (n: number) => Array.from({ length: n }, (_, i) => aRecipe({ id: `r${i}` }))

function open(props: Partial<Parameters<typeof RandomFillDialog>[0]> = {}) {
  const view = render(<RandomFillDialog weekStartISO={WEEK} recipes={recipes(20)} roomId="room-1" atHome {...props} />)
  fireEvent.click(screen.getByRole('button', { name: 'plan.randomFill' }))
  return view
}
const group = (label: string) => screen.getByRole('group', { name: label })
const chip = (label: string, name: string) => within(group(label)).getByRole('button', { name })
const on = (label: string) =>
  within(group(label)).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)
const perMeal = () => group('plan.randomPerMeal').querySelector('[aria-live]')!.textContent
const more = () => screen.getByRole('button', { name: 'plan.randomMore' })
const fewer = () => screen.getByRole('button', { name: 'plan.randomFewer' })
const fillButton = () => screen.getByRole('button', { name: 'plan.randomGo' })
const fill = async () => {
  fireEvent.click(fillButton())
  await waitFor(() => expect(randomFillAction).toHaveBeenCalled())
  await act(async () => {})
}
const asked = () => vi.mocked(randomFillAction).mock.calls[0]

beforeEach(() => {
  // Only the clock: a Saturday the week before, so the whole week is ahead.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 5, 20, 9))
  localStorage.clear()
  vi.clearAllMocks()
  vi.mocked(randomFillAction).mockResolvedValue({ ids: ['n1', 'n2', 'n3'], recipes: 20 })
  vi.mocked(removePlanEntriesAction).mockResolvedValue({})
})
afterEach(() => vi.useRealTimers())

describe('RandomFillDialog', () => {
  it('starts at one dish a meal, every meal, every day of a week still ahead', async () => {
    open()
    expect(perMeal()).toBe('1')
    expect(on('plan.randomMeals')).toEqual(['plan.randomAll', 'plan.breakfast', 'plan.lunch', 'plan.dinner'])
    expect(on('plan.randomDays')).toEqual(['plan.randomAll', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(screen.queryByText('plan.randomPast')).toBeNull()

    await fill()
    expect(asked()).toEqual([WEEK, 'room-1', { perMeal: 1, slots: MEALS, days: DAYS, avoid: [], filter: ANY, homeFirst: false }])
  })

  it('fills what was chosen: how many dishes, which meals, which days', async () => {
    open({ roomId: null })
    fireEvent.click(more())
    fireEvent.click(chip('plan.randomMeals', 'plan.breakfast')) // off
    fireEvent.click(chip('plan.randomDays', 'plan.randomAll')) // every day off
    fireEvent.click(chip('plan.randomDays', 'Sat'))
    fireEvent.click(chip('plan.randomDays', 'Tue'))
    expect(on('plan.randomMeals')).toEqual(['plan.lunch', 'plan.dinner'])

    await fill()
    // In the week's order, whatever order they were ticked in.
    expect(asked()).toEqual([WEEK, null, { perMeal: 2, slots: ['lunch', 'dinner'], days: ['2026-06-30', '2026-07-04'], avoid: [], filter: ANY, homeFirst: false }])
  })

  it('passes on the dishes lately taken off a meal, for another to be picked there', async () => {
    const avoid = [{ planDate: '2026-06-29', slot: 'breakfast' as const, recipeId: 'r1' }]
    open({ avoid })
    await fill()
    expect(asked()[2].avoid).toEqual(avoid)
  })

  it('puts “All” beside the name of the meals, and of the days, apart from the choices themselves', () => {
    open()
    for (const [label, first] of [['plan.randomMeals', 'plan.breakfast'], ['plan.randomDays', 'Mon']]) {
      const name = within(group(label)).getByText(label)
      const all = chip(label, 'plan.randomAll')
      expect(all.parentElement).toBe(name.parentElement)
      expect(chip(label, first).parentElement).not.toBe(name.parentElement)
    }
  })

  it('“All” turns every one on, or every one off when they all are', () => {
    open()
    fireEvent.click(chip('plan.randomMeals', 'plan.randomAll'))
    expect(on('plan.randomMeals')).toEqual([])
    fireEvent.click(chip('plan.randomMeals', 'plan.dinner'))
    expect(on('plan.randomMeals')).toEqual(['plan.dinner'])
    fireEvent.click(chip('plan.randomMeals', 'plan.randomAll'))
    expect(on('plan.randomMeals')).toEqual(['plan.randomAll', 'plan.breakfast', 'plan.lunch', 'plan.dinner'])
  })

  it('has nothing to fill with no meal, or no day, chosen', () => {
    open()
    fireEvent.click(chip('plan.randomMeals', 'plan.randomAll'))
    expect(fillButton()).toBeDisabled()
    fireEvent.click(chip('plan.randomMeals', 'plan.lunch'))
    expect(fillButton()).toBeEnabled()
    fireEvent.click(chip('plan.randomDays', 'plan.randomAll'))
    expect(fillButton()).toBeDisabled()
  })

  it('on the week with today in it, starts from today; a day already past can still be ticked', async () => {
    vi.setSystemTime(new Date(2026, 6, 1, 18)) // Wednesday evening
    open()
    expect(on('plan.randomDays')).toEqual(['Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(screen.getByText('plan.randomPast')).toBeInTheDocument()

    fireEvent.click(chip('plan.randomDays', 'Mon'))
    await fill()
    expect(asked()[2].days).toEqual(['2026-06-29', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05'])
  })

  it('starts with every day of a week gone by, as of one still ahead', () => {
    vi.setSystemTime(new Date(2026, 7, 1))
    open()
    expect(on('plan.randomDays')).toHaveLength(8)
    expect(screen.queryByText('plan.randomPast')).toBeNull()
  })

  it('says how many came, closes, and offers an Undo that takes them back', async () => {
    open()
    await fill()
    expect(screen.queryByText('plan.randomTitle')).toBeNull()
    const [message, options] = vi.mocked(toast.success).mock.calls[0]
    expect(message).toBe('plan.randomAdded')

    act(() => (options as unknown as { action: { onClick: () => void } }).action.onClick())
    await waitFor(() => expect(removePlanEntriesAction).toHaveBeenCalledWith(['n1', 'n2', 'n3']))
  })

  it('stays open and says so when every meal chosen had enough already', async () => {
    vi.mocked(randomFillAction).mockResolvedValue({ ids: [], recipes: 20 })
    open()
    await fill()
    expect(toast.info).toHaveBeenCalledWith('plan.randomNothing')
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByText('plan.randomTitle')).toBeInTheDocument()
  })

  it('says it failed when it did, or there’s no reaching the server, and stays open', async () => {
    vi.mocked(randomFillAction).mockRejectedValue(new TypeError('Failed to fetch'))
    open()
    await fill()
    expect(toast.error).toHaveBeenCalledWith('plan.randomFailed')
    expect(screen.getByText('plan.randomTitle')).toBeInTheDocument()
  })

  it('opens next time as it was left: how many dishes, which meals, which days', async () => {
    const first = open()
    fireEvent.click(more())
    fireEvent.click(more())
    fireEvent.click(chip('plan.randomMeals', 'plan.breakfast')) // off
    fireEvent.click(chip('plan.randomDays', 'Mon')) // off
    fireEvent.click(chip('plan.randomDays', 'Thu')) // off
    await fill()
    first.unmount()

    open()
    expect(perMeal()).toBe('3')
    expect(on('plan.randomMeals')).toEqual(['plan.lunch', 'plan.dinner'])
    expect(on('plan.randomDays')).toEqual(['Tue', 'Wed', 'Fri', 'Sat', 'Sun'])
  })

  it('keeps each choice as it’s made, filled with or not', () => {
    const first = open()
    fireEvent.click(more())
    fireEvent.click(chip('plan.randomMeals', 'plan.randomAll'))
    fireEvent.click(chip('plan.randomMeals', 'plan.dinner'))
    fireEvent.click(chip('plan.randomDays', 'plan.randomAll'))
    fireEvent.click(chip('plan.randomDays', 'Sat'))
    fireEvent.click(chip('plan.randomDays', 'Sun'))
    first.unmount() // closed without filling

    open()
    expect(perMeal()).toBe('2')
    expect(on('plan.randomMeals')).toEqual(['plan.dinner'])
    expect(on('plan.randomDays')).toEqual(['Sat', 'Sun'])
    expect(randomFillAction).not.toHaveBeenCalled()
  })

  it('remembers the days as days of the week, for whichever week is in view', async () => {
    const first = open()
    fireEvent.click(chip('plan.randomDays', 'plan.randomAll'))
    fireEvent.click(chip('plan.randomDays', 'Tue'))
    fireEvent.click(chip('plan.randomDays', 'Sat'))
    first.unmount()

    // Three weeks on, a week that starts on a Sunday.
    open({ weekStartISO: '2026-07-19' })
    expect(on('plan.randomDays')).toEqual(['Tue', 'Sat'])
    await fill()
    expect(asked()[0]).toBe('2026-07-19')
    expect(asked()[2].days).toEqual(['2026-07-21', '2026-07-25'])
  })

  it('keeps a past day ticked once it has been: the days chosen come back as they were', () => {
    vi.setSystemTime(new Date(2026, 6, 1, 18)) // Wednesday evening
    const first = open()
    expect(on('plan.randomDays')).toEqual(['Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    fireEvent.click(chip('plan.randomDays', 'Mon'))
    first.unmount()

    open()
    expect(on('plan.randomDays')).toEqual(['Mon', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    // What's ticked is what was chosen, so there's nothing to explain.
    expect(screen.queryByText('plan.randomPast')).toBeNull()
  })

  it('goes on starting the days from the week itself until they’re first changed', async () => {
    vi.setSystemTime(new Date(2026, 6, 1, 18))
    const first = open()
    fireEvent.click(more()) // the days left as they came
    await fill()
    first.unmount()
    expect(JSON.parse(localStorage.getItem('recipego:random-fill')!)).toEqual({ perMeal: 2, slots: MEALS, filter: ANY, homeFirst: false })

    // The week after: not Wednesday to Sunday, but all of it.
    open({ weekStartISO: '2026-07-06' })
    expect(perMeal()).toBe('2')
    expect(on('plan.randomDays')).toHaveLength(8)
  })

  it('starts the days from the week again when none was left ticked', () => {
    const first = open()
    fireEvent.click(chip('plan.randomDays', 'plan.randomAll')) // every day off
    expect(on('plan.randomDays')).toEqual([])
    first.unmount()

    open()
    expect(on('plan.randomDays')).toHaveLength(8)
  })

  it('keeps how many dishes were wanted when a plan with few recipes can’t offer as many', () => {
    localStorage.setItem('recipego:random-fill', '{"perMeal":5,"slots":["lunch","dinner"]}')
    const few = open({ recipes: recipes(2) })
    expect(perMeal()).toBe('2')
    fireEvent.click(chip('plan.randomMeals', 'plan.lunch')) // off: another choice, not the number
    few.unmount()

    open()
    expect(perMeal()).toBe('5')
    expect(on('plan.randomMeals')).toEqual(['plan.dinner'])
  })

  it('shrugs off a remembered choice it can’t read', () => {
    localStorage.setItem('recipego:random-fill', '{"perMeal":"lots","slots":"dinner","weekdays":"weekends"}')
    open()
    expect(perMeal()).toBe('1')
    expect(on('plan.randomMeals')).toHaveLength(4)
    expect(on('plan.randomDays')).toHaveLength(8)
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    // Days that aren't days of the week are dropped; the rest stand.
    localStorage.setItem('recipego:random-fill', '{"perMeal":2,"slots":["dinner"],"weekdays":[6,9,"1",-1,0,6]}')
    fireEvent.click(screen.getByRole('button', { name: 'plan.randomFill' }))
    expect(on('plan.randomDays')).toEqual(['Sat', 'Sun'])
    localStorage.setItem('recipego:random-fill', 'not json')
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    fireEvent.click(screen.getByRole('button', { name: 'plan.randomFill' }))
    expect(perMeal()).toBe('1')
  })

  describe('with what’s at home first', () => {
    const chipHome = () => screen.getByRole('button', { name: 'plan.randomHome' })
    const said = () => vi.mocked(toast.success).mock.calls.at(-1)![0]

    it('is off until it’s tapped, and then stays on for the next time', async () => {
      const first = open()
      expect(chipHome()).toHaveAttribute('aria-pressed', 'false')
      expect(screen.queryByText('plan.randomHomeHint')).toBeNull()
      fireEvent.click(chipHome())
      expect(screen.getByText('plan.randomHomeHint')).toBeInTheDocument()
      vi.mocked(randomFillAction).mockResolvedValue({ ids: ['n1', 'n2'], recipes: 20, home: 1 })
      await fill()
      expect(asked()[2].homeFirst).toBe(true)
      expect(said()).toBe('plan.randomAddedHome')
      first.unmount()

      open()
      expect(chipHome()).toHaveAttribute('aria-pressed', 'true')
      vi.mocked(randomFillAction).mockResolvedValue({ ids: ['n1'], recipes: 20, home: 0 })
      await fill()
      expect(said()).toBe('plan.randomAddedNone')
    })

    it('says where to note what’s at home when nothing is, and fills all the same', async () => {
      const view = open({ atHome: false })
      fireEvent.click(chipHome())
      expect(screen.queryByText('plan.randomHomeHint')).toBeNull()
      expect(screen.getByRole('link', { name: 'plan.randomHomeAdd' })).toHaveAttribute('href', '/rooms/room-1/cook')
      await fill()
      expect(said()).toBe('plan.randomAdded')
      view.unmount()
      open({ atHome: false, roomId: null })
      expect(screen.getByRole('link', { name: 'plan.randomHomeAdd' })).toHaveAttribute('href', '/cook')
    })
  })

  it('goes from one dish a meal up to eight', () => {
    open()
    expect(fewer()).toBeDisabled()
    for (let i = 0; i < 12; i++) fireEvent.click(more())
    expect(perMeal()).toBe('8')
    expect(more()).toBeDisabled()
    expect(screen.queryByText('plan.randomFew')).toBeNull()
    fireEvent.click(fewer())
    expect(perMeal()).toBe('7')
  })

  it('never offers more dishes a meal than there are recipes, and says why', () => {
    localStorage.setItem('recipego:random-fill', '{"perMeal":5,"slots":["dinner"]}')
    open({ recipes: recipes(2) })
    expect(perMeal()).toBe('2')
    expect(more()).toBeDisabled()
    expect(screen.getByText('plan.randomFew')).toBeInTheDocument()
    fireEvent.click(fewer())
    expect(screen.queryByText('plan.randomFew')).toBeNull()
  })

  describe('from some of the recipes', () => {
    const mixed = [
      aRecipe({ id: 'roast', kind: 'meat', favourite: true }), aRecipe({ id: 'miso', kind: 'soup' }), aRecipe({ id: 'laksa', kind: 'soup' }),
      aRecipe({ id: 'cake', kind: 'dessert', favourite: true }),
    ]
    const from = () => on('plan.randomFrom').map((name) => name!.trim())
    const all = () => screen.getAllByRole('button', { name: 'plan.randomAll' }).at(-1)!

    it('picks from all of them until something is chosen, puddings aside, and says so', async () => {
      open({ recipes: mixed })
      expect(from()).toEqual([])
      expect(all()).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByText('plan.randomSkips')).toBeInTheDocument()
      for (let i = 0; i < 5; i++) fireEvent.click(more())
      expect(perMeal()).toBe('3') // the cake isn't counted
      await fill()
      expect(asked()[2].filter).toEqual(ANY)
    })

    it('picks from what’s chosen, and opens with it the next time', async () => {
      const first = open({ recipes: mixed })
      fireEvent.click(chip('plan.randomFrom', 'filter.favourites'))
      expect(all()).toHaveAttribute('aria-pressed', 'false')
      await fill()
      expect(asked()[2].filter).toEqual({ ...ANY, favourite: true })
      first.unmount()

      open({ recipes: mixed })
      expect(from()).toEqual(['filter.favourites'])
      fireEvent.click(all())
      expect(from()).toEqual([])
      expect(JSON.parse(localStorage.getItem('recipego:random-fill')!).filter).toEqual(ANY)
    })

    it('has puddings to give when they’re asked for', () => {
      open({ recipes: mixed })
      fireEvent.click(chip('plan.randomFrom', 'kind.dessert'))
      expect(screen.queryByText('plan.randomSkips')).toBeNull()
      expect(screen.getByText('plan.randomFew')).toBeInTheDocument()
      expect(fillButton()).toBeEnabled()
    })

    it('has nothing to give where none is like that, and says so', () => {
      localStorage.setItem('recipego:random-fill', '{"perMeal":2,"slots":["dinner"],"filter":{"category":"drink"}}')
      open({ recipes: mixed })
      expect(from()).toEqual(['kind.drink'])
      expect(screen.getByText('filter.none')).toBeInTheDocument()
      expect(fillButton()).toBeDisabled()
      fireEvent.click(all())
      expect(perMeal()).toBe('2')
      expect(fillButton()).toBeEnabled()
    })
  })

  // On a weak signal: closed before the answer came, and opened for another go.
  it('isn’t closed by the answer to the time before', async () => {
    let answer!: (a: { ids: string[]; recipes: number }) => void
    vi.mocked(randomFillAction).mockImplementationOnce(() => new Promise((res) => { answer = res }))
    open()
    fireEvent.click(fillButton())
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'plan.randomFill' }))
    await act(async () => answer({ ids: ['n1'], recipes: 20 }))
    expect(toast.success).toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    // Its own answer does.
    await fill()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('with no recipes yet, says so and has nothing to fill', () => {
    open({ recipes: [] })
    expect(screen.getByText('plan.randomNoRecipes')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'plan.randomGo' })).toBeNull()
  })

  it('rises from the bottom of a phone screen', () => {
    open()
    expect(document.querySelector('[data-slot="dialog-content"]')).toHaveClass('max-sm:bottom-0')
  })
})
