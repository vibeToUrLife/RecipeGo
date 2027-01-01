import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { toast } from 'sonner'
import { setPlanEntryEatenAction } from '@/app/plan/actions'
import { CookMode, type MealToCook } from '@/components/cook-mode'
import { askUsedUp, mealTicked } from '@/components/used-up'
import { reloadCookingPlace, startedCooking } from '@/lib/cooking-place'
import type { RecipeWithChildren } from '@/lib/db-types'

const replace = vi.fn(), back = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, back }), unstable_rethrow: () => {} }))
vi.mock('@/app/plan/actions', () => ({ setPlanEntryEatenAction: vi.fn() }))
vi.mock('@/components/used-up', () => ({ askUsedUp: vi.fn(), mealTicked: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// Keep translations out of the assertions, but keep the {n}/{total} vars — the
// step counter is the one string whose interpolation matters here.
vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string, vars?: Record<string, string | number>) =>
    vars ? `${k}:${Object.values(vars).join(',')}` : k,
}))

// jsdom has no Wake Lock API; the hook feature-detects and stays inert.

const recipe: RecipeWithChildren = {
  id: 'r1',
  user_id: 'u1',
  title: 'Roast Chicken',
  description: null,
  image_path: null,
  servings: 2,
  prep_minutes: 10,
  cook_minutes: 50,
  difficulty: 'easy',
  source_url: null,
  created_at: '2026-07-01T00:00:00Z',
  updated_at: '2026-07-01T00:00:00Z',
  room_id: null,
  category: null,
  kind: 'other',
  favourite: false,
  ingredients: [
    { id: 'i1', recipe_id: 'r1', name: 'chicken', quantity: 1, unit: 'piece', category: 'Meat & Seafood', position: 0 },
    { id: 'i2', recipe_id: 'r1', name: 'salt', quantity: 1, unit: 'tsp', category: 'Pantry', position: 1 },
  ],
  steps: [
    { id: 's1', recipe_id: 'r1', step_number: 1, text: 'Heat the oven', image_path: null },
    { id: 's2', recipe_id: 'r1', step_number: 2, text: 'Season the bird', image_path: null },
    { id: 's3', recipe_id: 'r1', step_number: 3, text: 'Roast until done', image_path: null },
  ],
}

const next = () => fireEvent.click(screen.getByRole('button', { name: /cookMode\.next/ }))
const finish = () => fireEvent.click(screen.getByRole('button', { name: /cookMode\.finish/ }))

// Long enough for a press to be one of its own, rather than the second of a
// double tap.
const clock = performance.now.bind(performance)
let ahead = 0
const settle = () => { ahead += 1000 }
const show = (change: Partial<RecipeWithChildren> = {}, servings = 2, meals?: MealToCook[]) => {
  const page = render(<CookMode recipe={{ ...recipe, ...change }} servings={servings} meals={meals} />)
  settle()
  return page
}
beforeEach(() => {
  ahead = 0
  vi.spyOn(performance, 'now').mockImplementation(() => clock() + ahead)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

describe('CookMode', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    reloadCookingPlace()
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows one step at a time, starting at the first', () => {
    show()
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
    expect(screen.queryByText('Season the bird')).toBeNull()
    expect(screen.getByText(/cookMode\.stepOf:1,3/)).toBeInTheDocument()
  })

  it('walks forward and back through the steps', () => {
    show()
    next()
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.prev/ }))
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  it('cannot go back past the first step', () => {
    show()
    expect(screen.getByRole('button', { name: /cookMode\.prev/ })).toBeDisabled()
  })

  it('offers to finish on the last step, and finishing returns to the recipe', () => {
    show()
    next()
    next()
    expect(screen.getByText('Roast until done')).toBeInTheDocument()

    settle()
    finish()
    expect(replace).toHaveBeenCalledWith('/recipes/r1')
  })

  // Done takes Next's place, so tapping Next twice used to end the cooking
  // without the last step ever being read.
  it('takes a double tap on Next for one, at the last step', () => {
    show()
    next()
    next()
    finish()
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByText('Roast until done')).toBeInTheDocument()
  })

  // Start cooking, tapped again as the page took a moment: that went on to the
  // second step, or had a dish of one step ticked as eaten.
  it('takes no tap for its own as it comes up', () => {
    const { unmount } = render(<CookMode recipe={recipe} servings={2} />)
    next()
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
    settle()
    next()
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    unmount()
    render(<CookMode recipe={{ ...recipe, id: 'r2', steps: recipe.steps.slice(0, 1) }} servings={2} />)
    finish()
    expect(replace).not.toHaveBeenCalled()
    settle()
    finish()
    expect(replace).toHaveBeenCalledWith('/recipes/r2')
  })

  // One longer than the screen, read to its end.
  it('shows the next step from its beginning', () => {
    show()
    next()
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'instant' })
  })

  // A phone drops a page left for another app for a while, and loads it afresh.
  it('carries on where it was, step and ticks, when the page is loaded again', () => {
    const { unmount } = show()
    next()
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    unmount()
    reloadCookingPlace()

    show()
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'true'])
  })

  it('starts another recipe, or one cooked to the end, from the beginning', () => {
    const first = show()
    next()
    first.unmount()
    const other = show({ id: 'r2' })
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
    other.unmount()

    const again = show()
    next() // from the second step, where it was left
    settle()
    finish()
    again.unmount()
    show()
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  // The soup is on while the chicken is in the oven.
  it('keeps the place in each of several recipes, and forgets only the one that’s done', () => {
    const at = (id: string) => show({ id })
    const chicken = at('r1')
    next()
    next()
    chicken.unmount()
    const soup = at('r2')
    next()
    soup.unmount()

    const again = at('r1')
    expect(screen.getByText('Roast until done')).toBeInTheDocument()
    settle()
    finish()
    again.unmount()
    at('r2')
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
  })

  // An app left open for days is on the same page all along: how old a place is
  // counted from when that was loaded, so last week's was carried on from.
  it('starts from the beginning the next day, the app never having been closed', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(2026, 5, 20, 18))
      const evening = show()
      next()
      // Past the twelve hours, in cook mode all the while: still where it was.
      vi.setSystemTime(new Date(2026, 5, 21, 7))
      evening.rerender(<CookMode recipe={recipe} servings={3} />)
      expect(screen.getByText('Season the bird')).toBeInTheDocument()
      evening.unmount()
      const morning = show()
      expect(screen.getByText('Heat the oven')).toBeInTheDocument()
      morning.unmount()
      // And nothing of it is kept once there's something else to keep.
      show({ id: 'r2' })
      next()
      expect(JSON.parse(sessionStorage.getItem('recipego:cooking-places')!)).toEqual({ r2: { step: 1, ticked: [], at: Date.now() } })
    } finally {
      vi.useRealTimers()
    }
  })

  it('starts from the beginning if what’s kept can’t be read', () => {
    for (const nonsense of ['{', 'null', '7', '[]', '{"r1":null}']) {
      sessionStorage.setItem('recipego:cooking-places', nonsense)
      reloadCookingPlace()
      const { unmount } = show()
      expect(screen.getByText('Heat the oven'), nonsense).toBeInTheDocument()
      next()
      expect(screen.getByText('Season the bird'), nonsense).toBeInTheDocument()
      unmount()
      sessionStorage.clear()
    }
  })

  it('makes do with a recipe that has lost steps since', () => {
    const { unmount } = show()
    next()
    next()
    unmount()
    show({ steps: recipe.steps.slice(0, 1) })
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  it('opens the ingredients as a dialog, which a keyboard and a screen reader go into and come back from', async () => {
    show()
    const button = screen.getByRole('button', { name: /cookMode\.ingredients/ })
    fireEvent.click(button)
    const sheet = screen.getByRole('dialog', { name: 'detail.ingredients' })
    expect(sheet).toHaveFocus()

    // Ticking something off in it leaves the focus on that.
    const box = within(sheet).getAllByRole('checkbox')[0]
    box.focus()
    fireEvent.click(box)
    expect(box).toBeChecked()
    expect(box).toHaveFocus()

    fireEvent.click(within(sheet).getByRole('button', { name: 'common.close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(button).toHaveFocus()
  })

  it('closes the ingredients with Back, which used to leave the cooking', async () => {
    show()
    next()
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.ingredients/ }))
    expect(screen.getAllByRole('button', { name: 'common.close' })).toHaveLength(2)
    await act(async () => window.history.back())
    await waitFor(() => expect(screen.queryAllByRole('button', { name: 'common.close' })).toHaveLength(0))
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    // Closed by its own ✕, Back is left as it was.
    const before = window.history.length
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.ingredients/ }))
    fireEvent.click(screen.getAllByRole('button', { name: 'common.close' })[1])
    await waitFor(() => expect(screen.queryAllByRole('button', { name: 'common.close' })).toHaveLength(0))
    expect(window.history.length).toBe(before)
  })

  // Unlike a tap (above), which may be the second of the two that opened it.
  it('moves between steps with the arrow keys, as soon as it’s there', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  it('leaves cook mode on Escape', () => {
    show()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(replace).toHaveBeenCalledWith('/recipes/r1')
  })

  it('scales the ingredients to the servings it was opened with, as fractions', () => {
    show({}, 3)
    // 1 tsp salt for 2 servings → 1½ tsp for 3.
    expect(screen.getAllByText(/1½/).length).toBeGreaterThan(0)
  })

  it('ticks an ingredient off without touching the others', () => {
    show()
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes[0]).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(boxes[0])
    expect(boxes[0]).toHaveAttribute('aria-checked', 'true')
    expect(boxes[1]).toHaveAttribute('aria-checked', 'false')
  })

  it('has an amount typed in the name’s brackets before the name', () => {
    const tofu = { ...recipe.ingredients[0], name: '豆腐（盒）', quantity: 1, unit: '' as never }
    show({ ingredients: [tofu, { ...recipe.ingredients[1], quantity: null, unit: 'to taste' }] }, 4)
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('li')!.textContent)).toEqual(['2 盒 豆腐', 'unit.to taste salt'])
  })

  it('falls back to a way out when the recipe has no steps', () => {
    show({ steps: [] })
    expect(screen.getByText('cookMode.noSteps')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'cookMode.exit' }))
    expect(replace).toHaveBeenCalledWith('/recipes/r1')
  })
})

describe('CookMode, once it’s done', () => {
  const meal = (id: string, meal_slot: MealToCook['meal_slot'], room_id: string | null = null) => ({ id, meal_slot, room_id })
  const cook = (meals?: MealToCook[]) => {
    const page = show({}, 2, meals)
    next()
    next()
    settle()
    return page
  }
  const done = () => act(async () => { finish() })
  const eggs = { name: 'eggs', amount: '', rows: [{ name: 'eggs', amount: null }] }

  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    reloadCookingPlace()
    vi.mocked(setPlanEntryEatenAction).mockReset().mockResolvedValue({ used: [eggs] })
    if (window.history.length < 2) window.history.pushState(null, '') // the page before
  })
  afterEach(() => vi.restoreAllMocks())

  it('goes back to where it was started, the plan say, rather than on to the recipe', async () => {
    startedCooking('r1')
    cook()
    await done()
    expect(back).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it('goes back there too when the page was loaded again meanwhile', async () => {
    startedCooking('r1')
    reloadCookingPlace()
    cook()
    fireEvent.click(screen.getByRole('button', { name: 'cookMode.exit' }))
    expect(back).toHaveBeenCalledTimes(1)
  })

  // The ingredients' sheet has a page of its own for Back to close it with. The
  // phone loads the page anew with the sheet up, and ✕ and Done went back to the
  // same page, and did nothing from then on.
  it('leaves past the page the sheet has left behind', () => {
    const before = window.location.href, goBack = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    window.history.replaceState(null, '', '/recipes/r1/cook?servings=2')
    startedCooking('r1')
    show()
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(goBack).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'cookMode.exit' }))
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(goBack).toHaveBeenCalledTimes(1)
    window.history.replaceState(null, '', before)
    window.dispatchEvent(new PopStateEvent('popstate')) // there
    expect(goBack).toHaveBeenCalledTimes(1)
  })

  // Opened by its address, some other recipe having been cooked before.
  it('goes on to the recipe when it was another that was started', async () => {
    startedCooking('r2')
    cook()
    await done()
    expect(replace).toHaveBeenCalledExactlyOnceWith('/recipes/r1')
    expect(back).not.toHaveBeenCalled()
  })

  it('goes back once, however many times it’s tapped', async () => {
    startedCooking('r1')
    cook([meal('m1', 'dinner')])
    await done()
    await done()
    fireEvent.click(screen.getByRole('button', { name: 'cookMode.exit' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(back).toHaveBeenCalledTimes(1)
    expect(setPlanEntryEatenAction).toHaveBeenCalledTimes(1)
    // And isn't back at the first step while the next page is a while in coming.
    expect(screen.getByText('Roast until done')).toBeInTheDocument()
  })

  it('has the meal ticked on the plan, says so, and then asks what’s used up', async () => {
    cook([meal('m1', 'dinner', 'room-1')])
    expect(setPlanEntryEatenAction).not.toHaveBeenCalled()
    await done()
    expect(setPlanEntryEatenAction).toHaveBeenCalledExactlyOnceWith('m1', true)
    expect(toast.success).toHaveBeenCalledExactlyOnceWith('cookMode.ticked:plan.dinner', expect.objectContaining({ duration: 5000 }))
    expect(mealTicked).toHaveBeenLastCalledWith('room-1', 'm1', true, 5000)
    expect(askUsedUp).toHaveBeenCalledExactlyOnceWith('room-1', 'm1', [eggs])
  })

  it('takes the ✓ back off with Undo, and asks nothing more', async () => {
    cook([meal('m1', 'dinner')])
    await done()
    const { action } = vi.mocked(toast.success).mock.calls[0][1] as unknown as { action: { label: string; onClick: () => void } }
    expect(action.label).toBe('common.undo')
    await act(async () => action.onClick())
    expect(setPlanEntryEatenAction).toHaveBeenLastCalledWith('m1', false)
    expect(mealTicked).toHaveBeenLastCalledWith(null, 'm1', false, 5000)
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(askUsedUp).toHaveBeenCalledTimes(1)
  })

  it('says it isn’t ticked when that couldn’t be saved, and leaves all the same', async () => {
    vi.mocked(setPlanEntryEatenAction).mockRejectedValue(new Error('no signal'))
    cook([meal('m1', 'dinner')])
    await done()
    expect(replace).toHaveBeenCalledWith('/recipes/r1')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('cookMode.tickFailed'))
    expect(toast.success).not.toHaveBeenCalled()
    expect(askUsedUp).not.toHaveBeenCalled()
  })

  // It was left for a page that couldn't be shown either, and nothing was said.
  it('stays, and says so, when there’s no signal to tick the meal with', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const { unmount } = cook([meal('m1', 'dinner')])
    await done()
    expect(toast.error).toHaveBeenCalledExactlyOnceWith('cookMode.tickOffline')
    expect(setPlanEntryEatenAction).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
    online.mockReturnValue(true)
    await done()
    expect(setPlanEntryEatenAction).toHaveBeenCalledExactlyOnceWith('m1', true)
    expect(replace).toHaveBeenCalledTimes(1)
    unmount()
    // Not on the plan, there's nothing to wait for.
    online.mockReturnValue(false)
    cook()
    await done()
    expect(replace).toHaveBeenCalledTimes(2)
  })

  it('ticks nothing when it isn’t on the plan, or is left before it’s done', async () => {
    const { unmount } = cook()
    await done()
    unmount()
    cook([meal('m1', 'dinner')])
    fireEvent.click(screen.getByRole('button', { name: 'cookMode.exit' }))
    expect(setPlanEntryEatenAction).not.toHaveBeenCalled()
  })

  // Soup for lunch and for dinner, cooked from its own page.
  it('takes the meal it’s time for of several, or else the first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const both = [meal('m1', 'lunch'), meal('m2', 'dinner')]
      // Begun at twenty past one, it's lunch, though it's done after two.
      for (const [begun, over, ticked] of [[12, 13, 'm1'], [18, 19, 'm2'], [8, 9, 'm1'], [13.33, 14.1, 'm1']] as const) {
        reloadCookingPlace()
        sessionStorage.clear()
        vi.setSystemTime(new Date(2026, 5, 20, 0, begun * 60))
        const { unmount } = cook(both)
        vi.setSystemTime(new Date(2026, 5, 20, 0, over * 60))
        await done()
        expect(setPlanEntryEatenAction, `${begun}`).toHaveBeenLastCalledWith(ticked, true)
        unmount()
      }
    } finally {
      vi.useRealTimers()
    }
  })
})
