import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RecipeViewDialog } from '@/components/recipe-view-dialog'
import { addToListAction } from '@/app/shopping-list/actions'
import { toast } from 'sonner'
import type { MealPlanEntryView } from '@/lib/db-types'
import { getPlannedRecipe, type PlannedRecipe } from '@/lib/plan/planned-recipe'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => {
  const t = (k: string) => k
  return { useT: () => t, useLocale: () => 'en' }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/plan/planned-recipe', () => ({ getPlannedRecipe: vi.fn() }))
vi.mock('@/app/shopping-list/actions', () => ({ addToListAction: vi.fn() }))
const keepForOffline = vi.hoisted(() => vi.fn())
vi.mock('@/lib/offline-list', () => ({ keepForOffline }))

const recipe = (roomId: string | null = null): PlannedRecipe => ({
  id: 'r1',
  user_id: 'u1',
  title: 'Miso Soup',
  description: null,
  image_path: null,
  servings: 2,
  prep_minutes: 5,
  cook_minutes: 10,
  difficulty: 'easy',
  source_url: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  room_id: roomId,
  category: null,
  kind: 'other',
  favourite: false,
  ingredients: [
    { id: 'i1', recipe_id: 'r1', name: 'miso paste', quantity: 2, unit: 'tbsp', category: 'Pantry', position: 0 },
  ],
  steps: [{ id: 's1', recipe_id: 'r1', step_number: 1, text: 'Whisk the miso in.', image_path: null }],
  atHome: new Map(),
})

const onClose = vi.fn(), onToggleEaten = vi.fn(), onEdit = vi.fn(), onAddAnother = vi.fn(), onRemove = vi.fn()

beforeEach(() => {
  onToggleEaten.mockClear()
  onEdit.mockClear()
  onAddAnother.mockClear()
  onRemove.mockClear()
  vi.mocked(getPlannedRecipe).mockReset().mockResolvedValue(recipe())
  vi.mocked(addToListAction).mockResolvedValue({})
  push.mockClear()
  onClose.mockClear()
  vi.mocked(addToListAction).mockClear()
})

const planned = (change: Partial<MealPlanEntryView> = {}): MealPlanEntryView => ({
  id: 'm1', user_id: 'u1', room_id: null, recipe_id: 'r1', plan_date: '2026-12-29', meal_slot: 'dinner', servings: 4, note: null,
  eaten_at: null, created_at: '2026-12-01T00:00:00Z', recipe_title: 'Miso Soup', ...change,
})
const dialog = (meal: MealPlanEntryView) =>
  <RecipeViewDialog meal={meal} onToggleEaten={onToggleEaten} onEdit={onEdit} onAddAnother={onAddAnother} onRemove={onRemove} onClose={onClose} />
const open = (servings = 4) => render(dialog(planned({ servings })))

describe('RecipeViewDialog, what’s done with the meal', () => {
  const cook = () => screen.queryByRole('link', { name: 'detail.startCooking' })

  // On a weak signal the recipe is a while in coming.
  it('is there before the recipe is', async () => {
    let answer!: (r: null) => void
    vi.mocked(getPlannedRecipe).mockImplementation(() => new Promise((done) => { answer = done }))
    render(dialog(planned({ note: 'No spring onion' })))
    expect(screen.getByRole('dialog', { name: 'Miso Soup' })).toHaveTextContent('Tue 29 Dec · plan.dinner · 4 form.people')
    expect(screen.getByText('No spring onion')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'plan.markEaten' }))
    expect(onToggleEaten).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'plan.editMeal' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'plan.addAnother' }))
    expect(onAddAnother).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'plan.remove' }))
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(cook()).toHaveAttribute('href', '/recipes/r1/cook?servings=4&meal=m1')
    await act(async () => answer(null)) // it's gone: nothing to cook
    expect(screen.getByText('plan.recipeLoadFailed')).toBeVisible()
    expect(cook()).toBeNull()
  })

  // Moved out of the room since it was planned. On a phone this is where a meal
  // is ticked, where it gets another dish, and where it's taken off.
  it('is all there is of one whose recipe has gone', async () => {
    render(dialog(planned({ recipe_title: null })))
    expect(screen.getByRole('dialog', { name: 'plan.recipeMissing' })).toHaveTextContent('plan.dinner')
    expect(screen.queryByText(/common\.loading|plan\.recipeLoadFailed/)).toBeNull()
    expect(getPlannedRecipe).not.toHaveBeenCalled()
    expect(cook()).toBeNull()
    for (const [name, done] of [['plan.markEaten', onToggleEaten], ['plan.editMeal', onEdit], ['plan.addAnother', onAddAnother], ['plan.remove', onRemove]] as const) {
      await userEvent.click(screen.getByRole('button', { name }))
      expect(done, name).toHaveBeenCalledTimes(1)
    }
  })

  it('is cooked for as many as it’s set to, unless it has no steps', async () => {
    const { unmount } = open(4)
    await screen.findByText('miso paste')
    await userEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    expect(cook()).toHaveAttribute('href', '/recipes/r1/cook?servings=5&meal=m1')
    unmount()
    vi.mocked(getPlannedRecipe).mockResolvedValue({ ...recipe(), steps: [] })
    open()
    await screen.findByText('miso paste')
    expect(cook()).toBeNull()
    expect(screen.queryByText('detail.method')).toBeNull()
  })

  it('shows whether it has been eaten, as that changes', async () => {
    const { rerender } = open()
    await screen.findByText('miso paste')
    expect(screen.getByRole('button', { name: 'plan.markEaten' })).toHaveAttribute('aria-pressed', 'false')
    rerender(dialog(planned({ eaten_at: '2026-12-29T12:00:00Z' })))
    expect(screen.getByRole('button', { name: 'plan.markNotEaten' })).toHaveAttribute('aria-pressed', 'true')
    expect(getPlannedRecipe).toHaveBeenCalledTimes(1)
  })
})

describe('RecipeViewDialog shopping-list button', () => {
  it('isn’t there with nothing to put on the list', async () => {
    vi.mocked(getPlannedRecipe).mockResolvedValue({ ...recipe(), ingredients: [] })
    open()
    await screen.findByText('Whisk the miso in.')
    expect(screen.queryByRole('button', { name: 'detail.addToList' })).toBeNull()
  })

  it('shops for this one planned meal at the servings it was planned for', async () => {
    open(4)
    await userEvent.click(await screen.findByRole('button', { name: 'detail.addToList' }))

    // The plan grid stores 4 servings for this meal; the recipe's own base is 2.
    await waitFor(() => expect(addToListAction).toHaveBeenCalledWith('r1', 4))
    // Dismisses itself rather than hanging over the list it navigates to.
    expect(onClose).toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith('/shopping-list')
  })

  it('follows the stepper when you shop for a different number of people', async () => {
    open(4)
    await screen.findByRole('button', { name: 'detail.addToList' })
    await userEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    await userEvent.click(screen.getByRole('button', { name: 'detail.addToList' }))

    await waitFor(() => expect(addToListAction).toHaveBeenCalledWith('r1', 5))
  })

  it("adds to the room's list when the planned recipe belongs to a room", async () => {
    vi.mocked(getPlannedRecipe).mockResolvedValue(recipe('room-1'))
    open(2)
    await userEvent.click(await screen.findByRole('button', { name: 'detail.addToList' }))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/rooms/room-1/shopping-list'))
    expect(keepForOffline).not.toHaveBeenCalled() // which the list sees to
  })

  // On a weak signal they've closed it, or gone to another page, by the time it's
  // on the list: said, but they aren't taken off to it from there.
  it('leaves them where they are once they’ve gone elsewhere', async () => {
    let answer!: (a: object) => void
    vi.mocked(addToListAction).mockImplementation(() => new Promise((res) => { answer = res }))
    const { unmount } = open()
    await userEvent.click(await screen.findByRole('button', { name: 'detail.addToList' }))
    unmount()
    await act(async () => answer({}))
    expect(toast.success).toHaveBeenCalledWith('detail.addedToList')
    expect(push).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    // The copy kept of the list for the shop has to have it, though.
    expect(keepForOffline.mock.calls).toEqual([['/shopping-list']])
  })
})

it('marks the ingredients there are at home', async () => {
  const its = recipe()
  its.ingredients.push({ ...its.ingredients[0], id: 'i2', name: 'spring onion' })
  its.atHome = new Map([['miso paste', [{ name: 'Miso', amount: 'half a tub', foods: ['miso'], keys: ['miso'], names: ['miso'] }]]])
  vi.mocked(getPlannedRecipe).mockResolvedValue(its)
  open()
  expect((await screen.findByText(/miso paste/)).closest('li')).toHaveTextContent('shop.atHomeAmount')
  expect(screen.getByText(/spring onion/).closest('li')).not.toHaveTextContent('shop.atHome')
})

