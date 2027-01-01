import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { RecipeDetail } from '@/components/recipe-detail'
import type { RecipeWithChildren } from '@/lib/db-types'

// The action buttons all reach for a router and server actions; none of that
// matters to what prints, so stub them.
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k, useLocale: () => 'en' }))
vi.mock('@/components/add-to-list-button', () => ({ AddToListButton: () => <i>to the list</i> }))
vi.mock('@/components/favourite-button', () => ({ FavouriteButton: () => null }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), unstable_rethrow: () => {} }))
vi.mock('@/app/plan/actions', () => ({ addPlanEntryAction: vi.fn() }))
vi.mock('@/app/recipes/actions', () => ({ removeRecipe: vi.fn() }))

const recipe: RecipeWithChildren = {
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
  room_id: null,
  category: null,
  kind: 'other',
  favourite: false,
  ingredients: [
    { id: 'i1', recipe_id: 'r1', name: 'miso paste', quantity: 2, unit: 'tbsp', category: 'Pantry', position: 0 },
  ],
  steps: [{ id: 's1', recipe_id: 'r1', step_number: 1, text: 'Whisk the miso in.', image_path: null }],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('RecipeDetail print/PDF', () => {
  it('prints the recipe on demand', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)

    render(<RecipeDetail recipe={recipe} />)
    await userEvent.click(screen.getByRole('button', { name: 'common.more' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'print.recipe' }))

    // Once the menu has gone, which would be on the page otherwise.
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('swaps the servings stepper for the plain number it settled on', async () => {
    render(<RecipeDetail recipe={recipe} />)
    // Quantities are scaled to the stepper, so the printout has to say which
    // servings count they were scaled to — the stepper itself is screen-only.
    const printed = screen.getByText(/detail\.servings:/)
    expect(printed).toHaveClass('print:block')
    expect(printed).toHaveTextContent('detail.servings: 2')

    await userEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    expect(printed).toHaveTextContent('detail.servings: 3')
  })
})

describe('RecipeDetail text', () => {
  it('names the difficulty in the reader’s language', () => {
    render(<RecipeDetail recipe={recipe} />)
    expect(screen.getByText(/form\.diffEasy/)).toBeVisible()
  })

  it('says what kind of dish it is, unless that’s none of them', () => {
    const { rerender } = render(<RecipeDetail recipe={{ ...recipe, kind: 'soup' }} />)
    expect(screen.getByText('form.diffEasy')).toBeVisible()
    expect(screen.getByText('kind.soup')).toBeVisible()
    rerender(<RecipeDetail recipe={{ ...recipe, kind: 'other' }} />)
    expect(screen.queryByText(/kind\./)).toBeNull()
  })

  it('keeps the lines a description and a step were typed in', () => {
    render(<RecipeDetail recipe={{ ...recipe, description: 'One\nTwo', steps: [{ ...recipe.steps[0], text: 'First\nThen' }] }} />)
    expect(screen.getByText(/One/)).toHaveClass('whitespace-pre-line')
    expect(screen.getByText(/First/)).toHaveClass('whitespace-pre-line')
  })
})

describe('RecipeDetail, what’s done with it', () => {
  const row = (name: string) => screen.getByText(name).closest('li')!
  const cook = () => screen.queryByRole('link', { name: 'detail.startCooking' })

  it('has what goes in on the left, and how much of it on the right', async () => {
    const ingredients = [recipe.ingredients[0], { ...recipe.ingredients[0], id: 'i2', name: 'tofu (block)', quantity: 1, unit: '' as never }, { ...recipe.ingredients[0], id: 'i3', name: 'salt', quantity: null, unit: 'to taste' as const }]
    render(<RecipeDetail recipe={{ ...recipe, ingredients }} />)
    expect(row('miso paste')).toHaveTextContent(/^miso paste2 unit\.tbsp$/)
    expect(row('tofu')).toHaveTextContent(/^tofu1 block$/)
    expect(row('salt')).toHaveTextContent(/^saltunit\.to taste$/)
    await userEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    expect(row('miso paste')).toHaveTextContent(/^miso paste3 unit\.tbsp$/)
  })

  it('is cooked for as many as it’s set to', async () => {
    render(<RecipeDetail recipe={recipe} />)
    expect(cook()).toHaveAttribute('href', '/recipes/r1/cook?servings=2')
    await userEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    expect(cook()).toHaveAttribute('href', '/recipes/r1/cook?servings=3')
  })

  it('without ingredients, has nothing to put on the list', () => {
    const { rerender } = render(<RecipeDetail recipe={recipe} />)
    expect(screen.getByText('to the list')).toBeVisible()
    rerender(<RecipeDetail recipe={{ ...recipe, ingredients: [] }} />)
    expect(screen.queryByText('to the list')).toBeNull()
  })

  it('without steps, has no method to show nor to cook by', () => {
    render(<RecipeDetail recipe={{ ...recipe, steps: [] }} />)
    expect(cook()).toBeNull()
    expect(screen.queryByText('detail.method')).toBeNull()
    expect(screen.getByRole('button', { name: 'plan.addRecipe' })).toBeVisible()
  })
})

describe('RecipeDetail, what’s at home', () => {
  const of = (name: string) => screen.getByText(new RegExp(name)).closest('li')!
  const ingredients = ['Miso paste', 'eggs', 'spring onion, sliced', 'dashi'].map((name, i) => ({ ...recipe.ingredients[0], id: `i${i}`, name }))
  const atHome = new Map([
    ['Miso paste', [{ name: 'Miso', amount: 'half a tub', foods: ['miso'], keys: ['miso'], names: ['miso paste'], said: true as const }]],
    ['eggs', [{ name: 'Eggs', amount: '', foods: ['egg'], keys: ['egg'], names: ['eggs'], said: true as const }]],
    ['spring onion, sliced', [{ name: 'Chives', amount: '', foods: ['spring onion'], keys: ['spring onion'], names: ['chives'] }, { name: 'Leeks', amount: '2', foods: ['leek'], keys: ['leek'], names: ['leeks'] }]],
  ])

  // Its text, with what goes into it (the test's t() leaves that out).
  it('marks the ingredients there are, with how much and which where that’s to be said', () => {
    render(<RecipeDetail recipe={{ ...recipe, ingredients }} atHome={atHome} />)
    expect(of('Miso paste')).toHaveTextContent('Miso paste shop.atHomeAmount2 unit.tbsp')
    expect(of('eggs')).toHaveTextContent('eggs shop.atHome2 unit.tbsp')
    expect(of('spring onion')).toHaveTextContent('spring onion, sliced shop.atHomeAmount2 unit.tbsp')
    expect(of('dashi')).not.toHaveTextContent('shop.atHome')
    // Of no use on paper.
    for (const mark of screen.getAllByText(/shop\.atHome/)) expect(mark).toHaveClass('print:hidden')
  })
})
