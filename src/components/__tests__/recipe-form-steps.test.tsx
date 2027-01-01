import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RecipeForm } from '@/components/recipe-form'
import type { RecipeWithChildren } from '@/lib/db-types'

// The form pulls in a server action and the Supabase-backed image uploader —
// neither matters for step reordering, so stub them out.
vi.mock('@/app/recipes/actions', () => ({ saveRecipe: vi.fn(), saveRecipeImageAction: vi.fn() }))
const pick = vi.hoisted(() => vi.fn())
vi.mock('@/components/image-upload', () => ({ ImageUpload: () => null, usePhoto: () => ({ busy: false, pick, image: null, inputs: null }) }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

const recipe: RecipeWithChildren = {
  id: 'r1',
  user_id: 'u1',
  title: 'Roast Chicken',
  description: null,
  image_path: null,
  servings: 2,
  prep_minutes: null,
  cook_minutes: null,
  difficulty: null,
  source_url: null,
  created_at: '2026-07-18T00:00:00Z',
  updated_at: '2026-07-18T00:00:00Z',
  room_id: null,
  category: null,
  kind: 'other',
  favourite: false,
  ingredients: [],
  steps: [
    { id: 's1', recipe_id: 'r1', step_number: 1, text: 'Step A', image_path: null },
    { id: 's2', recipe_id: 'r1', step_number: 2, text: 'Step B', image_path: null },
    { id: 's3', recipe_id: 'r1', step_number: 3, text: 'Step C', image_path: null },
  ],
}

beforeEach(() => localStorage.clear())

const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn() }

function stepTexts() {
  return screen.getAllByPlaceholderText('form.describeStep')
    .map((el) => (el as HTMLTextAreaElement).value)
}

// An iPhone before iOS 26.2 can't do it by itself.
it('has boxes as tall as what’s in them, also once the phone is turned', () => {
  let tall = 90
  const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => tall)
  render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
  const box = screen.getAllByPlaceholderText('form.describeStep')[0]
  expect(box).toHaveStyle({ height: '90px' })
  tall = 50
  fireEvent(window, new Event('resize'))
  expect(box).toHaveStyle({ height: '50px' })
  height.mockRestore()
})

describe('RecipeForm add step button', () => {
  // As with an ingredient: within the tap, or a phone’s keyboard stays down.
  it('has the cursor in the new step while the tap is still going on', () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    let during: Element | null = null
    document.addEventListener('click', () => { during = document.activeElement }, { once: true })

    fireEvent.click(screen.getByRole('button', { name: 'form.addStep' }))

    expect(stepTexts()).toEqual(['Step A', 'Step B', 'Step C', ''])
    expect(during).toBe(screen.getAllByPlaceholderText('form.describeStep')[3])
  })
})

describe('RecipeForm step drag-and-drop', () => {
  it('arms a row for dragging only while its grip is pressed', () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    const handles = screen.getAllByLabelText('form.dragToReorder')
    const row = handles[0].closest('[draggable]')!
    expect(row).toHaveAttribute('draggable', 'false')
    fireEvent.pointerDown(handles[0])
    expect(row).toHaveAttribute('draggable', 'true')
    fireEvent.pointerUp(handles[0])
    expect(row).toHaveAttribute('draggable', 'false')
  })

  it('reorders steps (and renumbers) when a row is dragged over another', () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    const handles = screen.getAllByLabelText('form.dragToReorder')
    const rows = handles.map((h) => h.closest('[draggable]')!)

    // Drag "Step A" down over "Step C" → live reorder to B, C, A.
    fireEvent.pointerDown(handles[0])
    fireEvent.dragStart(rows[0], { dataTransfer })
    fireEvent.dragEnter(rows[2], { dataTransfer })
    expect(stepTexts()).toEqual(['Step B', 'Step C', 'Step A'])

    // Numbers follow position, so a save renumbers 1..n in the new order.
    const numbers = screen.getAllByText(/^\d$/).map((el) => el.textContent)
    expect(numbers).toEqual(['1', '2', '3'])

    // Drop cleanup disarms the row again.
    fireEvent.dragEnd(rows[0], { dataTransfer })
    expect(rows[0]).toHaveAttribute('draggable', 'false')
  })

  it('moves a step from its menu, which stays open for more, but not past the ends', async () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'form.stepMenu' })[0])
    await screen.findByRole('menu')
    const item = (name: string) => screen.getByRole('menuitem', { name })
    expect(item('form.moveStepUp')).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(item('form.moveStepDown'))
    expect(stepTexts()).toEqual(['Step B', 'Step A', 'Step C'])
    await userEvent.click(item('form.moveStepDown'))
    expect(stepTexts()).toEqual(['Step B', 'Step C', 'Step A'])
    expect(item('form.moveStepDown')).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(item('form.moveStepUp'))
    expect(stepTexts()).toEqual(['Step B', 'Step A', 'Step C'])
  })

  it('takes a step away, or a photo for it, from its menu', async () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'form.stepMenu' })[1])
    await userEvent.click(await screen.findByRole('menuitem', { name: 'form.photo' }))
    expect(pick).toHaveBeenCalledOnce()
    await userEvent.click(screen.getAllByRole('button', { name: 'form.stepMenu' })[1])
    await userEvent.click(await screen.findByRole('menuitem', { name: 'form.removeStep' }))
    expect(stepTexts()).toEqual(['Step A', 'Step C'])
  })

  it('does not reorder when no step drag is in flight (e.g. dragging a file over the form)', () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    const handles = screen.getAllByLabelText('form.dragToReorder')
    const rows = handles.map((h) => h.closest('[draggable]')!)
    fireEvent.dragEnter(rows[2], { dataTransfer })
    expect(stepTexts()).toEqual(['Step A', 'Step B', 'Step C'])
  })
})
