import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PlannedMeal } from '@/components/planned-meal'
import { toast } from 'sonner'
import { removePlanEntryAction, updatePlanEntryAction } from '@/app/plan/actions'
import { DWELL_MS, DWELL_OVER_TARGET_MS, GLIDING_MS, HOLD_MS, MOUSE_SLOP_PX, SLOP_PX } from '@/lib/use-carry'
import { pinnedFoot, pinnedHeight } from '@/lib/pinned-height'
import type { MealPlanEntryView } from '@/lib/db-types'

// The chip pulls in plan server actions, and the recipe-view modal —
// none needed to test which control opens what, so stub them out. The view modal
// is replaced by a sentinel we can assert on without fetching a recipe.
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/app/plan/actions', () => ({
  updatePlanEntryAction: vi.fn(),
  removePlanEntryAction: vi.fn(),
}))
vi.mock('@/components/recipe-view-dialog', () => ({
  RecipeViewDialog: ({ recipeId }: { recipeId: string }) => (
    <div data-testid="recipe-view">viewing {recipeId}</div>
  ),
}))
// How much of the screen what's pinned to its top and its foot takes: nothing, as
// jsdom lays nothing out, unless a test says otherwise.
vi.mock('@/lib/pinned-height', () => ({ pinnedHeight: vi.fn(() => 0), pinnedFoot: vi.fn(() => 0) }))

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
    fireEvent.click(screen.getByTitle('plan.viewRecipe'))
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

describe('PlannedMeal editing', () => {
  beforeEach(() => {
    vi.mocked(updatePlanEntryAction).mockReset()
    vi.mocked(updatePlanEntryAction).mockResolvedValue({})
    vi.mocked(removePlanEntryAction).mockReset()
    vi.mocked(removePlanEntryAction).mockResolvedValue({})
    vi.mocked(toast.error).mockClear()
  })
  const edit = (over: Partial<MealPlanEntryView> = {}) => {
    const view = render(<PlannedMeal entry={{ ...entry, ...over }} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    return view
  }
  const day = () => screen.getByLabelText('plan.day')
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'common.save' }))

  it('saves everything changed in one go', async () => {
    edit()
    fireEvent.change(day(), { target: { value: '2026-07-22' } })
    fireEvent.click(screen.getByRole('button', { name: 'plan.lunch' }))
    fireEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: ' for Ana ' } })
    save()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(vi.mocked(updatePlanEntryAction).mock.calls).toEqual([
      ['e1', { planDate: '2026-07-22', slot: 'lunch', servings: 4, note: 'for Ana' }],
    ])
  })

  it('closes without asking the server when nothing changed', () => {
    edit()
    save()
    expect(updatePlanEntryAction).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // Another member moves it, and it's shown there, while its note is being typed.
  it('leaves alone what someone else changed while the dialog was open', async () => {
    const { rerender } = edit()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'for Ana' } })
    rerender(<PlannedMeal entry={{ ...entry, plan_date: '2026-07-23', servings: 6 }} onToggleEaten={vi.fn()} />)
    save()
    await waitFor(() => expect(updatePlanEntryAction).toHaveBeenCalledWith('e1', { note: 'for Ana' }))
  })

  it('has nowhere to move it to with the date box cleared', () => {
    edit()
    fireEvent.change(day(), { target: { value: '' } })
    expect(screen.getByRole('button', { name: 'common.save' })).toBeDisabled()
  })

  it('stays open and says so when there’s no signal to save or remove it with', async () => {
    vi.mocked(updatePlanEntryAction).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(removePlanEntryAction).mockRejectedValue(new TypeError('Failed to fetch'))
    edit()
    fireEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    save()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'plan.remove' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'plan.remove' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  // Moved to someone's own recipes since: it used to be a blank card.
  it('says when the recipe is no longer there, with only taking it off left to do', async () => {
    edit({ recipe_title: null })
    expect(screen.getByTitle('plan.viewRecipe')).toHaveTextContent('plan.recipeMissing')
    expect(screen.getByTitle('plan.viewRecipe')).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'plan.remove' }))
    await waitFor(() => expect(removePlanEntryAction).toHaveBeenCalledWith('e1'))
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
    const meal = screen.getByTitle('plan.viewRecipe')
    expect(meal).toHaveClass('opacity-30')
    expect(meal.parentElement).toHaveClass('bg-background/40')
    // The chip itself isn't faded, so its ✓ and ✎ keep full strength.
    expect(meal.parentElement!.className).not.toMatch(/\bopacity-/)

    fireEvent.click(screen.getByRole('button', { name: 'plan.markNotEaten' }))
    expect(onToggleEaten).toHaveBeenCalledTimes(1)
  })

  it('leaves a meal still to eat as it was', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    const meal = screen.getByTitle('plan.viewRecipe')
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
    vi.mocked(updatePlanEntryAction).mockReset()
    vi.mocked(updatePlanEntryAction).mockResolvedValue({})
  })

  it('shows an existing note on the chip, marked as one, without opening anything', () => {
    render(<PlannedMeal entry={{ ...entry, note: 'double the chilli' }} onToggleEaten={vi.fn()} />)
    expect(screen.getByText(/double the chilli/).querySelector('svg')).not.toBeNull()
  })

  it('shows nothing where the note would be when there is none', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    expect(screen.getByTitle('plan.viewRecipe').querySelector('svg')).toBeNull()
  })

  it('saves a note typed into the edit dialog', async () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    await userEvent.type(screen.getByLabelText('plan.note'), 'Ana is coming')
    await userEvent.click(screen.getByText('common.save'))

    await waitFor(() => expect(updatePlanEntryAction).toHaveBeenCalledWith('e1', { note: 'Ana is coming' }))
  })

  it('clears the note to null when the field is emptied', async () => {
    render(<PlannedMeal entry={{ ...entry, note: 'double the chilli' }} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    await userEvent.clear(screen.getByLabelText('plan.note'))
    await userEvent.click(screen.getByText('common.save'))

    // Null, not '' — "no note" is one value.
    await waitFor(() => expect(updatePlanEntryAction).toHaveBeenCalledWith('e1', { note: null }))
  })

  it('does not write an unchanged note', async () => {
    render(<PlannedMeal entry={{ ...entry, note: 'double the chilli' }} onToggleEaten={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('plan.editMeal'))
    await userEvent.click(screen.getByText('common.save'))

    await waitFor(() => expect(screen.queryByText('plan.moveTo')).toBeNull())
    expect(updatePlanEntryAction).not.toHaveBeenCalled()
  })
})

describe('PlannedMeal dragging', () => {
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
  const chip = () => screen.getAllByTitle('plan.viewRecipe')[0].parentElement!
  // A finger on the chip, as the browser reports it; false when the page was
  // kept from scrolling under it, or a tap kept from happening. A browser set
  // on scrolling the page with it says it can't be kept from that.
  const finger = (type: 'touchstart' | 'touchmove' | 'touchend', x: number, y: number, cancelable = true) => {
    const point = { identifier: 7, clientX: x, clientY: y }
    const e = new Event(type, { bubbles: true, cancelable })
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
  // The mouse, as the browser reports it: its button pressed on the chip (the
  // left, unless a test says otherwise), then moved and let go wherever it is,
  // which the window hears of; false when that was kept from doing anything
  // of its own.
  const mouse = (type: 'pointerdown' | 'pointermove' | 'pointerup', x: number, y: number, init: PointerEventInit = {}) => {
    const e = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, clientX: x, clientY: y,
      button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, ...init,
    })
    let done = true
    act(() => { done = (type === 'pointerdown' ? chip() : document.body).dispatchEvent(e) })
    return done
  }
  // The mouse picks it up at y, moving it a little, then carries it to `to`.
  const drag = (y: number, to: number) => {
    mouse('pointerdown', 20, y)
    mouse('pointermove', 20, y + MOUSE_SLOP_PX + 1)
    mouse('pointermove', 20, to)
  }
  // A second finger, elsewhere on the page, at `at` ms.
  const second = (type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', y: number, at: number) => {
    const point = { identifier: 8, clientX: 200, clientY: y }
    const e = new Event(type, { bubbles: true, cancelable: true })
    const gone = type === 'touchend' || type === 'touchcancel'
    Object.assign(e, { touches: gone ? [] : [point], changedTouches: [point] })
    Object.defineProperty(e, 'timeStamp', { value: at })
    let done = true
    act(() => { done = document.body.dispatchEvent(e) })
    return done
  }

  beforeEach(() => {
    vi.useFakeTimers()
    frames.length = 0
    scrolled = []
    vi.spyOn(window, 'scrollBy').mockImplementation(((_x: number, by: number) => { scrolled.push(by) }) as typeof window.scrollBy)
    vi.mocked(pinnedHeight).mockReturnValue(0)
    vi.mocked(pinnedFoot).mockReturnValue(0)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => under })
    slotAt('2026-07-20 dinner')
  })
  afterEach(() => {
    act(() => { vi.runOnlyPendingTimers() }) // nothing left waiting for the next test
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

  it('scrolls it down while it’s held near the bottom, counting from above a phone’s bar of pages', () => {
    render(<PlannedMeal {...props()} />)
    const held = window.innerHeight - 130 // well inside the screen
    carry(300, held)
    frames60(0, UP_TO_SPEED)
    expect(scrolled).toEqual([])
    finger('touchend', 20, held)
    // With a bar 91px tall, that's a little way above it.
    vi.mocked(pinnedFoot).mockReturnValue(91)
    carry(300, held)
    frames60(0, UP_TO_SPEED)
    expect(scrolled.length).toBeGreaterThan(0)
    expect(scrolled.every((by) => by > 0)).toBe(true)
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

  it('puts it back on Esc too, from a keyboard by the tablet, say', () => {
    const p = props()
    render(<PlannedMeal {...p} />)
    carry(300, 400)
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
    expect(copies()).toBe(0)
    expect(p.onDragOver).toHaveBeenLastCalledWith(null)
    act(() => { finger('touchend', 20, 400) })
    expect(p.onDrop).not.toHaveBeenCalled()
  })

  it('gives up the drag if the meal goes meanwhile (taken off on another device, say)', () => {
    const p = props()
    const { unmount } = render(<PlannedMeal {...p} />)
    carry(300, 400)
    act(() => unmount())
    expect(screen.queryAllByText('Roast Chicken')).toEqual([]) // no copy left behind
    expect(p.onDrop).not.toHaveBeenCalled()
    expect(p.onDragOver).toHaveBeenLastCalledWith(null) // its slot doesn't stay lit
    expect(document.documentElement).not.toHaveAttribute('data-carrying')
    expect(second('touchmove', 400, 0)).toBe(true) // and the page is the browser's again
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

  // The browser scrolls the page with a finger that stopped it gliding, unless
  // there's nothing for it to scroll (globals.css hides what's beyond the
  // screen, from the browser alone).
  describe('with the page still gliding from a swipe as the finger comes down', () => {
    const carrying = () => document.documentElement.getAttribute('data-carrying')
    let pageY = 0
    beforeEach(() => {
      pageY = 0
      vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => pageY)
      act(() => { vi.advanceTimersByTime(GLIDING_MS * 2) }) // it's been still, so far
    })

    it('leaves a page that was still alone', () => {
      render(<PlannedMeal {...props()} />)
      finger('touchstart', 20, 20)
      act(() => { vi.advanceTimersByTime(HOLD_MS) })
      expect(carrying()).toBe('')
      act(() => { finger('touchend', 20, 20) })
      expect(carrying()).toBeNull()
    })

    it.each([
      ['the browser says it can’t be stopped', () => { finger('touchstart', 20, 20, false) }],
      ['it has only just scrolled', () => {
        window.dispatchEvent(new Event('scroll'))
        act(() => { vi.advanceTimersByTime(GLIDING_MS - 10) })
        finger('touchstart', 20, 20)
      }],
      ['it’s heard of late, on an iPhone', () => {
        finger('touchstart', 20, 20)
        window.dispatchEvent(new Event('scroll'))
      }],
    ])('holds it for as long as the meal is carried, when %s', (_how, press) => {
      const p = props()
      render(<PlannedMeal {...p} />)
      press()
      expect(carrying()).toBeNull() // only once it's picked up
      act(() => { vi.advanceTimersByTime(HOLD_MS) })
      expect(carrying()).toBe('held')

      // The page stays, so the finger gets it somewhere, asked or not.
      slotAt('2026-07-22 lunch')
      finger('touchmove', 20, 200, false)
      finger('touchmove', 20, 300, false)
      expect(p.onDragOver).toHaveBeenLastCalledWith('2026-07-22 lunch')
      act(() => { finger('touchend', 20, 300) })
      expect(p.onDrop).toHaveBeenCalledWith('2026-07-22 lunch')
      expect(carrying()).toBeNull()
    })

    it('stops carrying should the page go along with the finger all the same', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      finger('touchstart', 20, 400, false)
      act(() => { vi.advanceTimersByTime(HOLD_MS) })
      finger('touchmove', 20, 390, false)
      expect(copies()).toBe(1)
      pageY = 60
      act(() => { finger('touchmove', 20, 330, false) })
      expect(copies()).toBe(0)
      expect(chip()).not.toHaveClass('opacity-50')
      expect(carrying()).toBeNull()

      // It's a swipe, then, wherever it ends.
      finger('touchmove', 20, 200, false)
      finger('touchend', 20, 200)
      expect(p.onDrop).not.toHaveBeenCalled()
    })

    it('doesn’t take its own scrolling near an edge for that', () => {
      vi.mocked(window.scrollBy).mockImplementation(((_x: number, by: number) => { pageY += by }) as typeof window.scrollBy)
      const p = props()
      render(<PlannedMeal {...p} />)
      finger('touchstart', 20, 400, false)
      act(() => { vi.advanceTimersByTime(HOLD_MS) })
      const foot = window.innerHeight - 5
      finger('touchmove', 20, foot, false)
      frames60(0, UP_TO_SPEED + 200)
      expect(pageY).toBeGreaterThan(100)
      finger('touchmove', 20, foot - 2, false)
      expect(copies()).toBe(1)
      act(() => { finger('touchend', 20, foot - 2) })
      expect(p.onDrop).toHaveBeenCalledWith('2026-07-20 dinner')
    })
  })

  it('picks nothing up with nowhere to drop it, nor shows that it could', () => {
    render(<PlannedMeal entry={entry} onToggleEaten={vi.fn()} />)
    finger('touchstart', 20, 20)
    act(() => { vi.advanceTimersByTime(HOLD_MS) })
    expect(chip()).not.toHaveClass('opacity-50')
    finger('touchend', 20, 20)
    drag(20, 300)
    expect(chip()).not.toHaveClass('opacity-50')
    expect(copies()).toBe(0)
    expect(screen.queryByTitle('plan.dragToMove')).toBeNull()
  })

  describe('with the mouse', () => {
    it('picks it up once the mouse has moved it a little, and carries it to the slot it’s let go on', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      expect(screen.getByTitle('plan.dragToMove')).toBeInTheDocument()
      mouse('pointerdown', 20, 20)
      mouse('pointermove', 20, 20 + MOUSE_SLOP_PX) // a click's wobble
      expect(chip()).not.toHaveClass('opacity-50')
      expect(copies()).toBe(0)

      mouse('pointermove', 20, 20 + MOUSE_SLOP_PX + 1)
      // Picked up: faded where it was, a copy under the pointer, its own slot
      // lit, and a closed hand all over the page.
      expect(chip()).toHaveClass('opacity-50')
      expect(copies()).toBe(1)
      expect(p.onDragOver).toHaveBeenLastCalledWith('2026-07-20 dinner')
      expect(document.documentElement).toHaveAttribute('data-carrying')

      slotAt('2026-07-22 lunch')
      mouse('pointermove', 20, 300)
      expect(p.onDragOver).toHaveBeenLastCalledWith('2026-07-22 lunch')
      mouse('pointerup', 20, 300)
      expect(p.onDrop).toHaveBeenCalledWith('2026-07-22 lunch')
      expect(chip()).not.toHaveClass('opacity-50')
      expect(copies()).toBe(0)
      expect(p.onDragOver).toHaveBeenLastCalledWith(null)
      expect(document.documentElement).not.toHaveAttribute('data-carrying')

      // Done with: the mouse dragging something else about later is no
      // business of its.
      mouse('pointermove', 20, 500)
      expect(copies()).toBe(0)
    })

    it('keeps the copy where the meal was taken hold of, under the pointer', () => {
      render(<PlannedMeal {...props()} />)
      vi.spyOn(chip(), 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 10, y: 15, width: 200, height: 30 }))
      // Taken hold of 10px across and 5px down it, and picked up a little way
      // off from there.
      mouse('pointerdown', 20, 20)
      mouse('pointermove', 24, 23)
      mouse('pointermove', 40, 300)
      const copy = screen.getAllByText('Roast Chicken')[1].closest<HTMLElement>('[aria-hidden]')!
      expect(copy.style.transform).toBe('translate(30px, 295px) scale(1.03)')
      expect(copy.style.width).toBe('200px')
    })

    it('leaves a click a click', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      mouse('pointerdown', 20, 20)
      mouse('pointermove', 22, 21)
      mouse('pointerup', 22, 21)
      fireEvent.click(screen.getByTitle('plan.viewRecipe'))
      expect(screen.getByTestId('recipe-view')).toBeInTheDocument()
      expect(p.onDragOver).not.toHaveBeenCalled()
    })

    it('makes no click of letting go, and only of that', () => {
      render(<PlannedMeal {...props()} />)
      drag(20, 300)
      mouse('pointerup', 20, 300)
      // The click that comes of it, on the meal the press began on.
      expect(fireEvent.click(screen.getAllByTitle('plan.viewRecipe')[0])).toBe(false)
      expect(screen.queryByTestId('recipe-view')).toBeNull()

      act(() => { vi.advanceTimersByTime(0) })
      fireEvent.click(screen.getByTitle('plan.viewRecipe'))
      expect(screen.getByTestId('recipe-view')).toBeInTheDocument()
    })

    it('lets the wheel scroll the page meanwhile, and finds the slot that brings under the pointer', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      drag(20, 300)
      expect(fireEvent.wheel(document.body, { deltaY: 120 })).toBe(true)
      slotAt('2026-07-23 breakfast')
      fireEvent.scroll(window)
      expect(p.onDragOver).toHaveBeenLastCalledWith('2026-07-23 breakfast')
      mouse('pointerup', 20, 300)
      expect(p.onDrop).toHaveBeenCalledWith('2026-07-23 breakfast')

      // Put down, the page scrolling is no business of its.
      p.onDragOver.mockClear()
      slotAt('2026-07-24 lunch')
      fireEvent.scroll(window)
      expect(p.onDragOver).not.toHaveBeenCalled()
    })

    it('scrolls the page near the bottom of the window, and off it', () => {
      render(<PlannedMeal {...props()} />)
      drag(400, window.innerHeight - 5)
      frames60(0, UP_TO_SPEED)
      expect(total()).toBeGreaterThan(0)
      expect(scrolled.every((by) => by > 0)).toBe(true)

      // Off the window there's nothing to drop it on, and no waiting.
      under = null
      mouse('pointermove', 20, window.innerHeight + 40)
      scrolled = []
      frames60(UP_TO_SPEED + 16, UP_TO_SPEED + 200)
      expect(scrolled.length).toBeGreaterThan(0)
      expect(scrolled.every((by) => by > 0)).toBe(true)
    })

    it('puts it back on Esc; letting go then drops nothing, and makes no click', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      drag(20, 300)
      act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
      expect(chip()).not.toHaveClass('opacity-50')
      expect(copies()).toBe(0)
      expect(p.onDragOver).toHaveBeenLastCalledWith(null)
      expect(document.documentElement).not.toHaveAttribute('data-carrying')

      // Moved on with the button still down, it isn't picked up again…
      mouse('pointermove', 20, 400)
      expect(copies()).toBe(0)
      // …nor dropped when the button's let go, which is no click.
      mouse('pointerup', 20, 400)
      expect(p.onDrop).not.toHaveBeenCalled()
      expect(fireEvent.click(screen.getByTitle('plan.viewRecipe'))).toBe(false)
      expect(screen.queryByTestId('recipe-view')).toBeNull()
    })

    it('leaves other keys alone', () => {
      render(<PlannedMeal {...props()} />)
      drag(20, 300)
      act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })) })
      expect(copies()).toBe(1)
    })

    it('leaves the other buttons, and fingers, to themselves', () => {
      render(<PlannedMeal {...props()} />)
      mouse('pointerdown', 20, 20, { button: 2, buttons: 2 })
      expect(fireEvent.contextMenu(chip())).toBe(true) // the right button's menu, as ever
      mouse('pointermove', 20, 300, { buttons: 2 })
      expect(copies()).toBe(0)
      mouse('pointerup', 20, 300)

      mouse('pointerdown', 20, 20, { pointerType: 'touch' })
      mouse('pointermove', 20, 300, { pointerType: 'touch' })
      expect(copies()).toBe(0)
    })

    it('keeps a right click from opening a menu mid-carry, and only then', () => {
      render(<PlannedMeal {...props()} />)
      expect(fireEvent.contextMenu(chip())).toBe(true)
      drag(20, 300)
      expect(fireEvent.contextMenu(chip())).toBe(false)
    })

    it('gives up the drag once the button is let go of unseen, or the window is left', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      drag(20, 300)
      // Back over the page with the button up: let go of outside the window.
      mouse('pointermove', 20, 310, { buttons: 0 })
      expect(copies()).toBe(0)
      expect(p.onDragOver).toHaveBeenLastCalledWith(null)

      drag(20, 300)
      expect(copies()).toBe(1)
      act(() => { window.dispatchEvent(new Event('blur')) })
      expect(copies()).toBe(0)
      mouse('pointerup', 20, 300)

      drag(20, 300)
      act(() => { window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })) })
      expect(copies()).toBe(0)
      mouse('pointerup', 20, 300)
      expect(p.onDrop).not.toHaveBeenCalled()
    })

    it('keeps the browser’s own drag from starting', () => {
      render(<PlannedMeal {...props()} />)
      expect(fireEvent.dragStart(chip())).toBe(false)
    })

    it('takes no mouse while a finger has it', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      carry(300, 300)
      mouse('pointerdown', 20, 300)
      mouse('pointermove', 20, 400)
      mouse('pointerup', 20, 400)
      expect(copies()).toBe(1)
      expect(p.onDrop).not.toHaveBeenCalled()
    })

    it('takes no finger while the mouse has it', () => {
      render(<PlannedMeal {...props()} />)
      mouse('pointerdown', 20, 20)
      finger('touchstart', 20, 20)
      act(() => { vi.advanceTimersByTime(HOLD_MS) })
      expect(copies()).toBe(0)
    })
  })

  describe('with a second finger', () => {
    it('swipes the page along while the first carries it, and finds the slot that brings under the first', () => {
      const p = props()
      render(<PlannedMeal {...p} />)
      carry(300, 300)
      expect(second('touchstart', 500, 0)).toBe(false) // no tap, and no zoom
      slotAt('2026-07-23 lunch')
      expect(second('touchmove', 450, 16)).toBe(false) // the page doesn't move of itself…
      expect(scrolled).toEqual([50]) // …but with the finger
      expect(p.onDragOver).toHaveBeenLastCalledWith('2026-07-23 lunch')
      second('touchmove', 470, 32)
      expect(scrolled).toEqual([50, -20])

      act(() => { finger('touchend', 20, 300) })
      expect(p.onDrop).toHaveBeenCalledWith('2026-07-23 lunch')
    })

    it('leaves a second finger to the browser before the meal is picked up, and once it’s let go', () => {
      render(<PlannedMeal {...props()} />)
      finger('touchstart', 20, 300)
      expect(second('touchstart', 500, 0)).toBe(true)
      second('touchend', 500, 10)
      act(() => { vi.advanceTimersByTime(HOLD_MS) })
      act(() => { finger('touchend', 20, 300) })
      expect(second('touchstart', 500, 20)).toBe(true)
      expect(second('touchmove', 400, 36)).toBe(true)
      expect(scrolled).toEqual([])
    })

    it('holds the page still while it’s on it, the edge waiting again once it’s gone', () => {
      render(<PlannedMeal {...props()} />)
      carry(400, window.innerHeight - 20)
      frames60(0, UP_TO_SPEED)
      expect(total()).toBeGreaterThan(0)
      second('touchstart', 300, UP_TO_SPEED)
      scrolled = []
      frames60(UP_TO_SPEED + 16, UP_TO_SPEED + 1000)
      expect(scrolled).toEqual([])

      second('touchend', 300, UP_TO_SPEED + 1000) // a tap: nothing to glide on
      const t = UP_TO_SPEED + 1016
      frames60(t, t + WAIT - 16)
      expect(scrolled).toEqual([])
      frames60(t + WAIT, t + WAIT + 300)
      expect(total()).toBeGreaterThan(0)
    })

    // A quick swipe up, 100px in 56ms, let go of while still going.
    const flick = () => {
      second('touchstart', 600, 0)
      second('touchmove', 570, 16)
      second('touchmove', 540, 32)
      second('touchmove', 510, 48)
      second('touchend', 500, 56)
      scrolled = []
    }

    it('sends the page gliding on after a quick swipe, slower and slower till it stops', () => {
      render(<PlannedMeal {...props()} />)
      carry(300, 300)
      flick()
      const t = frames60(100, 3100)
      expect(scrolled[0]).toBeGreaterThan(20) // on down, the way the finger sent it
      scrolled.slice(1).forEach((by, i) => expect(by).toBeLessThan(scrolled[i]))
      expect(total()).toBeGreaterThan(300)
      expect(total()).toBeLessThan(900)
      scrolled = []
      frames60(t + 16, t + 500)
      expect(scrolled).toEqual([])
    })

    it('stops the gliding page for a finger put on it', () => {
      render(<PlannedMeal {...props()} />)
      carry(300, 300)
      flick()
      frames60(100, 300)
      expect(total()).toBeGreaterThan(0)
      second('touchstart', 400, 310)
      scrolled = []
      frames60(316, 1000)
      expect(scrolled).toEqual([])
    })

    it('sends it nowhere after a swipe that stopped before letting go, or that the phone took away', () => {
      render(<PlannedMeal {...props()} />)
      carry(300, 300)
      second('touchstart', 600, 0)
      second('touchmove', 500, 50)
      second('touchend', 500, 400)
      second('touchstart', 600, 500)
      second('touchmove', 550, 516)
      second('touchcancel', 500, 532)
      scrolled = []
      frames60(600, 1600)
      expect(scrolled).toEqual([])
    })
  })
})
