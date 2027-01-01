import { useState } from 'react'
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { toast } from 'sonner'
import { AddMealDialog, type MealSpot } from '@/components/add-meal-dialog'
import { addPlanEntryAction } from '@/app/plan/actions'
import { aRecipe } from '@/lib/__tests__/a-recipe'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string, v?: { name?: string }) => (v?.name ? `${k}:${v.name}` : k),
  useLocale: () => 'en',
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/app/plan/actions', () => ({ addPlanEntryAction: vi.fn() }))
// Just which photo it would show.
vi.mock('next/image', () => ({ default: ({ src }: { src: string }) => <span data-testid="photo" data-src={src} /> }))

const recipes = [
  aRecipe({ id: 'r1', title: 'Roast Chicken', image_path: 'u1/chicken.jpg', kind: 'meat', ingredient_names: ['chicken', 'lemon'] }),
  aRecipe({ id: 'r2', title: 'Lemon Soup', servings: 2, kind: 'soup', ingredient_names: ['lemon', 'Chicken stock'] }),
]

// The plan around it: which meal it's open for.
function Plan() {
  const [to, setTo] = useState<MealSpot | null>(null)
  return (
    <>
      <button type="button" onClick={() => setTo({ planDate: '2026-11-02', slot: 'dinner' })}>open it</button>
      <button type="button" onClick={() => setTo({ planDate: '2026-11-03', slot: 'lunch' })}>open it for lunch</button>
      <AddMealDialog to={to} recipes={recipes} roomId={null} onClose={() => setTo(null)} />
    </>
  )
}
const open = (name = 'open it') => fireEvent.click(screen.getByRole('button', { name, hidden: true }))
function openPicker() {
  render(<Plan />)
  open()
}
const row = (title: string) => screen.getByText(title).closest('button')!

describe('AddMealDialog', () => {
  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://demo.supabase.co'))
  afterEach(() => vi.unstubAllEnvs())

  it('shows each recipe with its photo, or a picture of its kind of dish when it has none', () => {
    openPicker()
    expect(within(row('Roast Chicken')).getByTestId('photo')).toHaveAttribute(
      'data-src', 'https://demo.supabase.co/storage/v1/object/public/recipe-images/u1/chicken.jpg')
    expect(within(row('Lemon Soup')).queryByTestId('photo')).toBeNull()
    expect(row('Lemon Soup').querySelector('svg')).not.toBeNull()
  })

  // In a timetable the button it's opened by is one of 21 alike.
  it('says which meal it’s for, and adds to that one', async () => {
    vi.mocked(addPlanEntryAction).mockResolvedValue({})
    openPicker()
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Mon 2 Nov · plan.dinner')
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    open('open it for lunch')
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Tue 3 Nov · plan.lunch')
    fireEvent.click(row('Roast Chicken'))
    fireEvent.click(screen.getByRole('button', { name: 'common.add' }))
    await waitFor(() => expect(addPlanEntryAction).toHaveBeenLastCalledWith(expect.objectContaining({ recipeId: 'r1', planDate: '2026-11-03', slot: 'lunch' })))
  })

  it('rises from the bottom of a phone screen, with a list of one height', () => {
    openPicker()
    expect(document.querySelector('[data-slot="dialog-content"]')).toHaveClass('max-sm:bottom-0')
    expect(row('Roast Chicken').parentElement).toHaveClass('max-sm:h-[65dvh]')
  })

  it('narrows the list as you search, and takes a pick on to its servings', () => {
    openPicker()
    fireEvent.change(screen.getByPlaceholderText('home.searchPlaceholder'), { target: { value: 'soup' } })
    expect(screen.queryByText('Roast Chicken')).toBeNull()
    fireEvent.click(row('Lemon Soup'))
    expect(screen.getByText('plan.forPeople')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('finds a recipe by one of its ingredients, saying which', () => {
    openPicker()
    fireEvent.change(screen.getByPlaceholderText('home.searchPlaceholder'), { target: { value: 'chicken' } })
    expect(row('Lemon Soup')).toHaveTextContent('home.usesIngredient:Chicken stock')
    expect(row('Roast Chicken')).toHaveTextContent(/^Roast Chicken$/) // by its name
  })

  it('narrows the list to a kind of dish, and starts afresh the next time', () => {
    openPicker()
    fireEvent.click(screen.getByRole('button', { name: 'kind.soup' }))
    expect(screen.queryByText('Roast Chicken')).toBeNull()
    // Nothing found, though there is one: it's what's chosen that hides it.
    const search = screen.getByPlaceholderText('home.searchPlaceholder')
    fireEvent.change(search, { target: { value: 'roast' } })
    expect(screen.getByText('filter.none')).toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'beef' } })
    expect(screen.getByText('home.noMatch')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    open()
    expect(row('Roast Chicken')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('home.searchPlaceholder')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'kind.soup' })).toHaveAttribute('aria-pressed', 'false')
  })

  const plan = () => {
    openPicker()
    fireEvent.click(row('Lemon Soup'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'extra lemon' } })
    fireEvent.click(screen.getByRole('button', { name: 'common.add' }))
  }

  it('plans it, for as many as the recipe serves, and closes', async () => {
    vi.mocked(addPlanEntryAction).mockResolvedValue({})
    plan()
    expect(addPlanEntryAction).toHaveBeenCalledWith({
      recipeId: 'r2', planDate: '2026-11-02', slot: 'dinner', servings: 2, roomId: null, note: 'extra lemon',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('stays open with what was typed when there’s no signal, and says so', async () => {
    vi.mocked(addPlanEntryAction).mockRejectedValue(new TypeError('Failed to fetch'))
    plan()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    expect(screen.getByRole('textbox')).toHaveValue('extra lemon')
  })

  // On a weak signal: closed before the answer came, and opened again for the
  // next dish. The first one's answer closed it, and what was typed went.
  it('isn’t closed by the answer to the dish added before', async () => {
    let answer!: (a: object) => void
    vi.mocked(addPlanEntryAction).mockImplementationOnce(() => new Promise((res) => { answer = res }))
    plan()
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    open()
    fireEvent.click(row('Roast Chicken'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'for Ana' } })
    await act(async () => answer({}))
    expect(screen.getByRole('textbox')).toHaveValue('for Ana')
    // Its own answer does.
    vi.mocked(addPlanEntryAction).mockResolvedValue({})
    fireEvent.click(screen.getByRole('button', { name: 'common.add' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
