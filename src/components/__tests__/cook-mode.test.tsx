import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CookMode } from '@/components/cook-mode'
import { reloadCookingPlace } from '@/lib/cooking-place'
import type { RecipeWithChildren } from '@/lib/db-types'

const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))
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
// Long enough for a press on Done to be one of its own.
const settle = () => vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)

describe('CookMode', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    reloadCookingPlace()
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows one step at a time, starting at the first', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
    expect(screen.queryByText('Season the bird')).toBeNull()
    expect(screen.getByText(/cookMode\.stepOf:1,3/)).toBeInTheDocument()
  })

  it('walks forward and back through the steps', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.next/ }))
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.prev/ }))
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  it('cannot go back past the first step', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    expect(screen.getByRole('button', { name: /cookMode\.prev/ })).toBeDisabled()
  })

  it('offers to finish on the last step, and finishing returns to the recipe', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.next/ }))
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.next/ }))
    expect(screen.getByText('Roast until done')).toBeInTheDocument()

    settle()
    const finish = screen.getByRole('button', { name: /cookMode\.finish/ })
    fireEvent.click(finish)
    expect(replace).toHaveBeenCalledWith('/recipes/r1')
  })

  // Done takes Next's place, so tapping Next twice used to end the cooking
  // without the last step ever being read.
  it('takes a double tap on Next for one, at the last step', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    next()
    next()
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.finish/ }))
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByText('Roast until done')).toBeInTheDocument()
  })

  // A phone drops a page left for another app for a while, and loads it afresh.
  it('carries on where it was, step and ticks, when the page is loaded again', () => {
    const { unmount } = render(<CookMode recipe={recipe} servings={2} />)
    next()
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    unmount()
    reloadCookingPlace()

    render(<CookMode recipe={recipe} servings={2} />)
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'true'])
  })

  it('starts another recipe, or one cooked to the end, from the beginning', () => {
    const first = render(<CookMode recipe={recipe} servings={2} />)
    next()
    first.unmount()
    const other = render(<CookMode recipe={{ ...recipe, id: 'r2' }} servings={2} />)
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
    other.unmount()

    const again = render(<CookMode recipe={recipe} servings={2} />)
    next() // from the second step, where it was left
    settle()
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.finish/ }))
    again.unmount()
    render(<CookMode recipe={recipe} servings={2} />)
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  // The soup is on while the chicken is in the oven.
  it('keeps the place in each of several recipes, and forgets only the one that’s done', () => {
    const at = (id: string) => render(<CookMode recipe={{ ...recipe, id }} servings={2} />)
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
    fireEvent.click(screen.getByRole('button', { name: /cookMode\.finish/ }))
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
      const evening = render(<CookMode recipe={recipe} servings={2} />)
      next()
      // Past the twelve hours, in cook mode all the while: still where it was.
      vi.setSystemTime(new Date(2026, 5, 21, 7))
      evening.rerender(<CookMode recipe={recipe} servings={3} />)
      expect(screen.getByText('Season the bird')).toBeInTheDocument()
      evening.unmount()
      const morning = render(<CookMode recipe={recipe} servings={2} />)
      expect(screen.getByText('Heat the oven')).toBeInTheDocument()
      morning.unmount()
      // And nothing of it is kept once there's something else to keep.
      render(<CookMode recipe={{ ...recipe, id: 'r2' }} servings={2} />)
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
      const { unmount } = render(<CookMode recipe={recipe} servings={2} />)
      expect(screen.getByText('Heat the oven'), nonsense).toBeInTheDocument()
      next()
      expect(screen.getByText('Season the bird'), nonsense).toBeInTheDocument()
      unmount()
      sessionStorage.clear()
    }
  })

  it('makes do with a recipe that has lost steps since', () => {
    const { unmount } = render(<CookMode recipe={recipe} servings={2} />)
    next()
    next()
    unmount()
    render(<CookMode recipe={{ ...recipe, steps: recipe.steps.slice(0, 1) }} servings={2} />)
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  it('opens the ingredients as a dialog, which a keyboard and a screen reader go into and come back from', async () => {
    render(<CookMode recipe={recipe} servings={2} />)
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
    render(<CookMode recipe={recipe} servings={2} />)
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

  it('moves between steps with the arrow keys', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('Season the bird')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('Heat the oven')).toBeInTheDocument()
  })

  it('leaves cook mode on Escape', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(replace).toHaveBeenCalledWith('/recipes/r1')
  })

  it('scales the ingredients to the servings it was opened with, as fractions', () => {
    render(<CookMode recipe={recipe} servings={3} />)
    // 1 tsp salt for 2 servings → 1½ tsp for 3.
    expect(screen.getAllByText(/1½/).length).toBeGreaterThan(0)
  })

  it('ticks an ingredient off without touching the others', () => {
    render(<CookMode recipe={recipe} servings={2} />)
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes[0]).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(boxes[0])
    expect(boxes[0]).toHaveAttribute('aria-checked', 'true')
    expect(boxes[1]).toHaveAttribute('aria-checked', 'false')
  })

  it('falls back to a way out when the recipe has no steps', () => {
    render(<CookMode recipe={{ ...recipe, steps: [] }} servings={2} />)
    expect(screen.getByText('cookMode.noSteps')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'cookMode.exit' }))
    expect(replace).toHaveBeenCalledWith('/recipes/r1')
  })
})
