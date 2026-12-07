import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PlannedMeal } from '@/components/planned-meal'
import { updatePlanNoteAction } from '@/app/plan/actions'
import { PLAN_ENTRY_DRAG_TYPE } from '@/lib/plan/drag'
import { DWELL_MS, DWELL_OVER_TARGET_MS, HOLD_MS, SLOP_PX } from '@/lib/use-touch-drag'
import { pinnedHeight } from '@/lib/pinned-height'
import type { MealPlanEntryView } from '@/lib/db-types'

// The chip pulls in a router, plan server actions, and the recipe-view modal —
// none needed to test which control opens what, so stub them out. The view modal
// is replaced by a sentinel we can assert on without fetching a recipe.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/app/plan/actions', () => ({
  updatePlanServingsAction: vi.fn(),
  updatePlanNoteAction: vi.fn(),
  movePlanEntryAction: vi.fn(),
  removePlanEntryAction: vi.fn(),
}))
vi.mock('@/components/recipe-view-dialog', () => ({
  RecipeViewDialog: ({ recipeId }: { recipeId: string }) => (
    <div data-testid="recipe-view">viewing {recipeId}</div>
  ),
}))
// How far down what's pinned to the top of the screen reaches: nothing, as
// jsdom lays nothing out, unless a test says otherwise.
vi.mock('@/lib/pinned-height', () => ({ pinnedHeight: vi.fn(() => 0) }))

const entry: MealPlanEntryView = {
  id: 'e1',
  user_id: 'u1',
  room_id: null,
  recipe_id: 'r1',
  plan_date: '2026-07-20',
  meal_slot: 'dinner',
  servings: 3,
  note: null,
  eaten_at: null,
  created_at: '2026-07-18T00:00:00Z',
  recipe_title: 'Roast Chicken',
}

describe('PlannedMeal', () => {
  it('opens the read-only recipe view (no navigation) when the meal is clicked', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    // The view modal is not mounted until the meal title is clicked.
    expect(screen.queryByTestId('recipe-view')).toBeNull()
    fireEvent.click(screen.getByLabelText('plan.viewRecipe'))
    expect(screen.getByTestId('recipe-view')).toHaveTextContent('viewing r1')
  })

  it('opens the edit dialog (servings / move / remove) from the pencil, not the recipe view', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    // Edit dialog is up…
    expect(screen.getByText('plan.remove')).toBeInTheDocument()
    expect(screen.getByText('plan.moveTo')).toBeInTheDocument()
    // …and it did not open the recipe view.
    expect(screen.queryByTestId('recipe-view')).toBeNull()
  })
})

describe('PlannedMeal eaten', () => {
  it('ticks the meal as eaten from the ✓ on the chip, without opening anything', () => {
    const onToggleEaten = vi.fn()
    render(<PlannedMeal entry={entry} onToggleEaten={onToggleEaten} />)
    fireEvent.click(screen.getByRole('button', { name: 'plan.markEaten' }))

    expect(onToggleEaten).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('recipe-view')).toBeNull()
    expect(screen.queryByText('plan.moveTo')).toBeNull()
  })

  it('keeps an eaten meal on the chip, faded, with a ✓ that unticks it', () => {
    const onToggleEaten = vi.fn()
    render(<PlannedMeal entry={{ ...entry, eaten_at: '2026-07-20T19:30:00Z' }} onToggleEaten={onToggleEaten} />)
    const meal = screen.getByLabelText('plan.viewRecipe')
    expect(meal).toHaveClass('opacity-30')
    expect(meal.parentElement).toHaveClass('bg-background/40')
    // The chip itself isn't faded, so its ✓ and ✎ keep full strength.
    expect(meal.parentElement!.className).not.toMatch(/\bopacity-/)

    fireEvent.click(screen.getByRole('button', { name: 'plan.markNotEaten' }))
    expect(onToggleEaten).toHaveBeenCalledTimes(1)
  })

  it('leaves a meal still to eat as it was', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    const meal = screen.getByLabelText('plan.viewRecipe')
    expect(meal.className).not.toMatch(/\bopacity-/)
    expect(meal.parentElement).toHaveClass('bg-background')
    expect(screen.queryByRole('button', { name: 'plan.markNotEaten' })).toBeNull()
  })

  it('leaves the ✓ off the printed plan', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'plan.markEaten' })).toHaveClass('print:hidden')
  })
})

describe('PlannedMeal note', () => {
  beforeEach(() => {
    vi.mocked(updatePlanNoteAction).mockReset()
    vi.mocked(updatePlanNoteAction).mockResolvedValue({ ok: true })
  })

  it('shows an existing note on the chip, marked as one, without opening anything', () => {
    render(<PlannedMeal entry={{ ...entry, note: 'double the chilli' }} onToggleEaten={vi.fn()} />)
    expect(screen.getByText(/double the chilli/).querySelector('svg')).not.toBeNull()
  })

  it('shows nothing where the note would be when there is none', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    expect(screen.getByLabelText('plan.viewRecipe').querySelector('svg')).toBeNull()
  })

  it('saves a note typed into the edit dialog', async () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    await userEvent.type(screen.getByLabelText('plan.note'), 'Ana is coming')
    await userEvent.click(screen.getByText('common.save'))

    await waitFor(() => expect(updatePlanNoteAction).toHaveBeenCalledWith('e1', 'Ana is coming'))
  })

  it('clears the note to null when the field is emptied', async () => {
    render(<PlannedMeal entry={{ ...entry, note: 'double the chilli' }} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    await userEvent.clear(screen.getByLabelText('plan.note'))
    await userEvent.click(screen.getByText('common.save'))

    // Null, not '' — "no note" is one value.
    await waitFor(() => expect(updatePlanNoteAction).toHaveBeenCalledWith('e1', null))
  })

  it('does not write an unchanged note', async () => {
    render(<PlannedMeal entry={{ ...entry, note: 'double the chilli' }} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    await userEvent.click(screen.getByText('common.save'))

    await waitFor(() => expect(screen.queryByText('plan.moveTo')).toBeNull())
    expect(updatePlanNoteAction).not.toHaveBeenCalled()
  })
})

describe('PlannedMeal dragging', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  // jsdom has no matchMedia; this answers the hook's "is there a mouse?" query.
  const mouse = (present: boolean) =>
    vi.stubGlobal('matchMedia', () => ({
      matches: present,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  const chip = () => screen.getByLabelText('plan.viewRecipe').parentElement!

  it('drags on a computer, carrying the meal and fading while it goes', async () => {
    mouse(true)
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    expect(chip()).toHaveAttribute('draggable', 'true')

    const data: Record<string, string> = {}
    const dataTransfer = {
      setData: (type: string, value: string) => { data[type] = value },
      effectAllowed: 'all',
    }
    fireEvent.dragStart(chip(), { dataTransfer })

    expect(data).toEqual({ [PLAN_ENTRY_DRAG_TYPE]: 'e1' })
    expect(dataTransfer.effectAllowed).toBe('move')
    await waitFor(() => expect(chip()).toHaveClass('opacity-50'))

    fireEvent.dragEnd(chip())
    expect(chip()).not.toHaveClass('opacity-50')
  })

  it("doesn't drag on a phone or tablet", () => {
    mouse(false)
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    expect(chip()).toHaveAttribute('draggable', 'false')
  })
})

describe('PlannedMeal dragging with a finger', () => {
  const frames: FrameRequestCallback[] = []
  // What the screen has under the finger: the slot the test puts there.
  let under: Element | null = null
  const slotAt = (cell: string) => {
    const el = document.createElement('div')
    el.setAttribute('data-plan-cell', cell)
    document.body.append(el)
    under = el
  }
  // The chip itself, not the copy of it a finger carries.
  const chip = () => screen.getAllByLabelText('plan.viewRecipe')[0].parentElement!
  // A finger on the chip, as the browser reports it; false when the page was
  // kept from scrolling under it, or a tap kept from happening.
  const finger = (type: 'touchstart' | 'touchmove' | 'touchend', x: number, y: number) => {
    const point = { identifier: 7, clientX: x, clientY: y }
    const e = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(e, { touches: type === 'touchend' ? [] : [point], changedTouches: [point] })
    return chip().dispatchEvent(e)
  }
  const copies = () => screen.queryAllByText('Roast Chicken').length - 1
  const props = () => ({ entry, onToggleEaten: vi.fn(), onDragOver: vi.fn(), onDrop: vi.fn() })

  // The frame the page is waiting on, run at `at` ms; and how far each frame
  // has scrolled it.
  const frame = (at: number) => act(() => { frames.splice(0).forEach((run) => run(at)) })
  let scrolled: number[] = []
  // A finger that picks it up at y, then carries it to `to`.
  const carry = (y: number, to: number) => {
    finger('touchstart', 20, y)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    finger('touchmove', 20, to)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    frames.length = 0
    scrolled = []
    vi.spyOn(window, 'scrollBy').mockImplementation(((_x: number, by: number) => { scrolled.push(by) }) as typeof window.scrollBy)
    vi.mocked(pinnedHeight).mockReturnValue(0)
    // A phone: no mouse.
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => under })
    slotAt('2026-07-20 dinner')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.querySelectorAll('[data-plan-cell]').forEach((el) => el.remove())
    under = null
  })

  it('a long press picks it up, and the finger carries it to the slot it lets go on', () => {
    const p = props()
    render(<PlannedMeal {...p} />)
    expect(finger('touchstart', 20, 20)).toBe(true)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })

    // Picked up: faded where it was, a copy under the finger, its own slot lit.
    expect(chip()).toHaveClass('opacity-50')
    expect(copies()).toBe(1)
    expect(p.onDragOver).toHaveBeenLastCalledWith('2026-07-20 dinner')

    slotAt('2026-07-22 lunch')
    expect(finger('touchmove', 20, 300)).toBe(false) // the page stays put under it
    expect(p.onDragOver).toHaveBeenLastCalledWith('2026-07-22 lunch')

    let tapped = true
    act(() => { tapped = finger('touchend', 20, 300) })
    expect(tapped).toBe(false) // and isn't a tap on the meal
    expect(p.onDrop).toHaveBeenCalledWith('2026-07-22 lunch')
    expect(chip()).not.toHaveClass('opacity-50')
    expect(copies()).toBe(0)
    expect(p.onDragOver).toHaveBeenLastCalledWith(null)
  })

  it('leaves a finger that moves first to scroll the page, picking nothing up', () => {
    const p = props()
    render(<PlannedMeal {...p} />)
    finger('touchstart', 20, 20)
    expect(finger('touchmove', 20, 20 + SLOP_PX + 4)).toBe(true)
    act(() => { vi.advanceTimersByTime(HOLD_MS * 2) })
    expect(chip()).not.toHaveClass('opacity-50')
    expect(finger('touchend', 20, 40)).toBe(true)
    expect(p.onDrop).not.toHaveBeenCalled()
  })

  it('leaves a quick tap a tap', () => {
    const p = props()
    render(<PlannedMeal {...p} />)
    finger('touchstart', 20, 20)
    act(() => { vi.advanceTimersByTime(HOLD_MS / 3) })
    expect(finger('touchend', 20, 20)).toBe(true)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    expect(chip()).not.toHaveClass('opacity-50')
    expect(p.onDragOver).not.toHaveBeenCalled()
  })

  it('stays where it was when let go over nothing that takes it', () => {
    const p = props()
    render(<PlannedMeal {...p} />)
    finger('touchstart', 20, 20)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    under = null
    finger('touchmove', 20, 300)
    finger('touchend', 20, 300)
    expect(p.onDrop).not.toHaveBeenCalled()
    expect(p.onDragOver).toHaveBeenLastCalledWith(null)
    expect(copies()).toBe(0)
  })

  // Frames every 16ms (as at 60 a second), from `from` up to `to` ms; the time
  // of the last.
  const frames60 = (from: number, to: number) => {
    let at = from
    for (; at + 16 <= to; at += 16) frame(at)
    frame(at)
    return at
  }
  const total = () => scrolled.reduce((sum, by) => sum + by, 0)
  // How long a finger over a slot (as these are, unless a test says not) waits
  // at the edge before the page goes, and when it's up to speed.
  const WAIT = DWELL_OVER_TARGET_MS
  const UP_TO_SPEED = WAIT + 500

  it('scrolls the page while it’s held near the bottom of the screen', () => {
    render(<PlannedMeal {...props()} />)
    finger('touchstart', 20, 20)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    finger('touchmove', 20, window.innerHeight - 5)
    frames60(0, UP_TO_SPEED + 200)
    expect(window.scrollBy).toHaveBeenCalledWith(0, expect.any(Number))
    expect(scrolled.every((by) => by > 0)).toBe(true)
    expect(total()).toBeGreaterThan(100)
  })

  it('scrolls it up while it’s held near the top, counting from below what’s pinned there', () => {
    // A header 200px tall: 270px down is a little way below it.
    vi.mocked(pinnedHeight).mockReturnValue(200)
    render(<PlannedMeal {...props()} />)
    carry(500, 270)
    frames60(0, UP_TO_SPEED)
    expect(scrolled.length).toBeGreaterThan(0)
    expect(scrolled.every((by) => by < 0)).toBe(true)
  })

  it('waits a moment over a slot near the edge, which the finger may be there to drop on, then gets going gently', () => {
    render(<PlannedMeal {...props()} />)
    carry(400, window.innerHeight - 60)
    frames60(0, WAIT - 16)
    expect(scrolled).toEqual([])
    frames60(WAIT, WAIT + 300)
    expect(total()).toBeGreaterThan(0)
    expect(total()).toBeLessThan(30)
    // Held there, it's off.
    frames60(WAIT + 316, WAIT + 1200)
    expect(total()).toBeGreaterThan(300)
  })

  it('gets going sooner over the header, where there’s nothing to drop it on', () => {
    vi.mocked(pinnedHeight).mockReturnValue(100)
    // Just below the header, over a slot: still waiting a while on.
    const { unmount } = render(<PlannedMeal {...props()} />)
    carry(500, 150)
    frames60(0, DWELL_MS + 150)
    expect(scrolled).toEqual([])
    unmount()
    frames.length = 0

    // Over the header itself: going already.
    render(<PlannedMeal {...props()} />)
    under = null
    carry(500, 60)
    frames60(1000, 1000 + DWELL_MS + 150)
    expect(scrolled.length).toBeGreaterThan(0)
    expect(scrolled.every((by) => by < 0)).toBe(true)
  })

  it('keeps going once it has, over slots or not', () => {
    vi.mocked(pinnedHeight).mockReturnValue(100)
    render(<PlannedMeal {...props()} />)
    under = null
    carry(500, 60)
    const going = frames60(0, DWELL_MS + 200)
    const before = scrolled.at(-1)!
    expect(before).toBeLessThan(0)
    // The page scrolling brings a slot under the finger: every frame still
    // scrolls it, faster and faster, no wait and no starting over.
    slotAt('2026-07-19 dinner')
    scrolled = []
    const first = going + 16
    const lastFrame = frames60(first, first + 200)
    expect(scrolled).toHaveLength((lastFrame - first) / 16 + 1)
    expect(scrolled[0]).toBeLessThan(before)
    scrolled.slice(1).forEach((by, i) => expect(by).toBeLessThan(scrolled[i]))
  })

  it('doesn’t scroll the page away from under what was picked up near an edge, until the finger heads for it', () => {
    render(<PlannedMeal {...props()} />)
    carry(window.innerHeight - 30, window.innerHeight - 28) // a finger's wobble isn't moving
    frames60(0, 1000)
    expect(scrolled).toEqual([])
    finger('touchmove', 20, window.innerHeight - 10)
    frames60(1016, 1016 + UP_TO_SPEED)
    expect(scrolled.length).toBeGreaterThan(0)
    expect(scrolled.every((by) => by > 0)).toBe(true)
  })

  it('starts each pick-up afresh, whichever way the finger went the time before', () => {
    render(<PlannedMeal {...props()} />)
    carry(400, window.innerHeight - 20)
    frames60(0, UP_TO_SPEED)
    expect(total()).toBeGreaterThan(0)
    finger('touchend', 20, window.innerHeight - 20)
    frames.length = 0 // that drag's frames are over
    scrolled = []
    // Picked up again near the bottom, and held there.
    carry(window.innerHeight - 30, window.innerHeight - 28)
    frames60(2000, 2000 + UP_TO_SPEED)
    expect(scrolled).toEqual([])
  })

  it('doesn’t set the page off upward under a meal picked up near the top and carried down', () => {
    render(<PlannedMeal {...props()} />)
    // Picked up 40px down, and on its way down, still near the top.
    carry(40, 80)
    frames60(0, 1500)
    expect(scrolled).toEqual([])
    // Heading back up there, it does.
    finger('touchmove', 20, 50)
    frames60(1516, 1516 + UP_TO_SPEED)
    expect(scrolled.length).toBeGreaterThan(0)
    expect(scrolled.every((by) => by < 0)).toBe(true)
  })

  it('stops the page as soon as the finger turns back, even still near the edge, but not for a wobble', () => {
    render(<PlannedMeal {...props()} />)
    carry(400, window.innerHeight - 20)
    frames60(0, UP_TO_SPEED)
    expect(total()).toBeGreaterThan(0)
    // 10px back: a wobble, it carries on.
    finger('touchmove', 20, window.innerHeight - 30)
    scrolled = []
    frames60(UP_TO_SPEED + 16, UP_TO_SPEED + 100)
    expect(total()).toBeGreaterThan(0)
    // 30px back from the furthest it went: turned round, it stops.
    finger('touchmove', 20, window.innerHeight - 50)
    scrolled = []
    frames60(UP_TO_SPEED + 116, UP_TO_SPEED + 1000)
    expect(scrolled).toEqual([])
  })

  it('goes faster the longer it’s held there, and waits and starts from standing again once it’s been away', () => {
    render(<PlannedMeal {...props()} />)
    carry(400, window.innerHeight - 60)
    // Up to speed, and then twice that 1.5s on.
    frames60(1000, 1000 + UP_TO_SPEED + 16)
    const settled = scrolled.at(-1)!
    frames60(1000 + UP_TO_SPEED + 32, 1000 + UP_TO_SPEED + 1532)
    expect(scrolled.at(-1)! / settled).toBeCloseTo(2, 1)

    const t = 1000 + UP_TO_SPEED + 1548
    finger('touchmove', 20, 400)
    scrolled = []
    frame(t)
    expect(scrolled).toEqual([])
    // Back there, it waits again, and starts slowly.
    finger('touchmove', 20, window.innerHeight - 60)
    frames60(t + 16, t + WAIT)
    expect(scrolled).toEqual([])
    frames60(t + WAIT + 16, t + WAIT + 48)
    expect(scrolled.at(-1)!).toBeGreaterThan(0)
    expect(scrolled.at(-1)!).toBeLessThan(settled * 0.05)
  })

  it('scrolls by the time each frame took, as far a second at 120 frames as at 60, and not miles after a stall', () => {
    render(<PlannedMeal {...props()} />)
    carry(400, window.innerHeight - 60)
    // At full speed, twice over: a frame 16ms after the one before, then one 8ms after.
    const t = frames60(1000, 1000 + UP_TO_SPEED + 1600)
    const sixtieth = scrolled.at(-1)!
    frame(t + 8)
    expect(scrolled.at(-1)! / sixtieth).toBeCloseTo(0.5, 5)
    // Two seconds without a frame: no more than three frames' worth.
    frame(t + 2008)
    expect(scrolled.at(-1)! / sixtieth).toBeCloseTo(3, 5)
  })

  it('gives up the drag if the phone takes the touch away', () => {
    const p = props()
    render(<PlannedMeal {...p} />)
    finger('touchstart', 20, 20)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    act(() => { chip().dispatchEvent(new Event('touchcancel')) })
    expect(chip()).not.toHaveClass('opacity-50')
    expect(copies()).toBe(0)
    expect(p.onDrop).not.toHaveBeenCalled()
  })

  it('picks nothing up with a mouse (that drags it), nor with nowhere to drop it', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
    const { unmount } = render(<PlannedMeal {...props()} />)
    finger('touchstart', 20, 20)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    expect(chip()).not.toHaveClass('opacity-50')
    unmount()

    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    finger('touchstart', 20, 20)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    expect(chip()).not.toHaveClass('opacity-50')
  })
})
