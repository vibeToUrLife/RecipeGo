import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { RecipeForm } from '@/components/recipe-form'
import type { RecipeWithChildren } from '@/lib/db-types'

// Same stubs the step tests use — the server action and the Supabase-backed
// uploader are irrelevant to keyboard flow through the ingredient rows.
vi.mock('@/app/recipes/actions', () => ({ saveRecipe: vi.fn(), saveRecipeImageAction: vi.fn() }))
vi.mock('@/components/image-upload', () => ({ ImageUpload: () => null }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

const recipe = (names: string[]): RecipeWithChildren => ({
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
  ingredients: names.map((name, i) => ({
    id: `i${i}`, recipe_id: 'r1', name, quantity: null, unit: null, category: 'Other' as const, position: i,
  })),
  steps: [],
})

const nameFields = () => screen.getAllByPlaceholderText('form.ingredientName') as HTMLInputElement[]
const qtyFields = () => screen.getAllByPlaceholderText('form.qty') as HTMLInputElement[]

describe('RecipeForm add ingredient button', () => {
  // A phone brings up its keyboard only for a box that gets the cursor within the
  // tap itself, so that's when it's looked at: not once everything has settled.
  it('has the cursor in the new row’s name while the tap is still going on', () => {
    render(<RecipeForm recipe={recipe(['flour', 'butter'])} rooms={[]} />)
    let during: Element | null = null
    document.addEventListener('click', () => { during = document.activeElement }, { once: true })

    fireEvent.click(screen.getByRole('button', { name: 'form.addIngredient' }))

    expect(nameFields().map((f) => f.value)).toEqual(['flour', 'butter', ''])
    expect(during).toBe(nameFields()[2])
  })

  it('goes on to the row after it, leaving what was typed', async () => {
    render(<RecipeForm rooms={[]} />)
    const add = screen.getByRole('button', { name: 'form.addIngredient' })

    await userEvent.type(nameFields()[0], 'flour')
    await userEvent.click(add)
    await userEvent.keyboard('butter')
    await userEvent.click(add)
    await userEvent.keyboard('eggs')

    expect(nameFields().map((f) => f.value)).toEqual(['flour', 'butter', 'eggs'])
  })
})

describe('RecipeForm ingredient Enter key', () => {
  it('adds a row and lands the cursor in it when Enter is pressed on the last one', async () => {
    render(<RecipeForm recipe={recipe(['flour'])} rooms={[]} />)
    expect(nameFields()).toHaveLength(1)

    await userEvent.click(nameFields()[0])
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(nameFields()).toHaveLength(2))
    // Straight into the new row, at its first box (a row reads quantity, unit,
    // name) — no reaching for the mouse.
    expect(qtyFields()[1]).toHaveFocus()
    // The row that was typed keeps its text.
    expect(nameFields()[0]).toHaveValue('flour')
  })

  it('moves to the existing next row, at its quantity, instead of adding one', async () => {
    render(<RecipeForm recipe={recipe(['flour', 'butter'])} rooms={[]} />)

    await userEvent.click(nameFields()[0])
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(qtyFields()[1]).toHaveFocus())
    expect(nameFields()).toHaveLength(2)
  })

  it('types a whole list from the keyboard: quantity, Enter, name, Enter, the next quantity', async () => {
    render(<RecipeForm rooms={[]} />)

    await userEvent.click(qtyFields()[0])
    await userEvent.keyboard('200{Enter}flour{Enter}2{Enter}eggs{Enter}')

    await waitFor(() => expect(nameFields()).toHaveLength(3))
    expect(qtyFields().map((f) => f.value)).toEqual(['200', '2', ''])
    expect(nameFields().map((f) => f.value)).toEqual(['flour', 'eggs', ''])
    expect(qtyFields()[2]).toHaveFocus()
  })

  // Typing Chinese, Enter also finishes the word being spelled.
  it('stays in the row for the Enter that finishes a Chinese word', () => {
    render(<RecipeForm recipe={recipe(['mianfen'])} rooms={[]} />)
    nameFields()[0].focus()
    fireEvent.keyDown(nameFields()[0], { key: 'Enter', isComposing: true })
    fireEvent.keyDown(nameFields()[0], { key: 'Enter', keyCode: 229 }) // Safari
    expect(nameFields()).toHaveLength(1)
    expect(nameFields()[0]).toHaveFocus()
  })

  it('will not stack up blank rows when Enter is held on an empty last row', async () => {
    // A fresh recipe opens with one blank ingredient row.
    render(<RecipeForm rooms={[]} />)
    expect(nameFields()).toHaveLength(1)

    await userEvent.click(nameFields()[0])
    await userEvent.keyboard('{Enter}{Enter}{Enter}')

    expect(nameFields()).toHaveLength(1)
  })

  it('carries on from the quantity box to the name beside it', async () => {
    render(<RecipeForm recipe={recipe(['flour'])} rooms={[]} />)

    await userEvent.click(qtyFields()[0])
    await userEvent.keyboard('{Enter}')

    // Same row's name, not the next ingredient — that row isn't finished yet.
    await waitFor(() => expect(nameFields()[0]).toHaveFocus())
    expect(nameFields()).toHaveLength(1)
  })

  it('does not submit the form on Enter in an ingredient row', async () => {
    const onSubmit = vi.fn((e: Event) => e.preventDefault())
    render(<RecipeForm recipe={recipe(['flour'])} rooms={[]} />)
    nameFields()[0].closest('form')!.addEventListener('submit', onSubmit)

    await userEvent.click(nameFields()[0])
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(nameFields()).toHaveLength(2))
    // Implicit submission is what Enter used to do here — typing an ingredient
    // and hitting Enter would have saved the whole recipe.
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
