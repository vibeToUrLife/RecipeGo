import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { FavouriteButton } from '@/components/favourite-button'
import { RecipeCard } from '@/components/recipe-card'
import { setFavouriteAction } from '@/app/recipes/actions'
import { aRecipe } from '@/lib/__tests__/a-recipe'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string, v?: { name?: string }) => (v?.name ? `${k}:${v.name}` : k) }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }))
vi.mock('@/app/recipes/actions', () => ({ setFavouriteAction: vi.fn() }))

const heart = () => screen.getByRole('button', { name: 'fav.mark:Miso Soup' })
const soup = aRecipe({ id: 'soup', title: 'Miso Soup' })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(setFavouriteAction).mockResolvedValue({})
})

describe('FavouriteButton', () => {
  it('fills at once, before the server has answered', async () => {
    let answer = (_: object) => {}
    vi.mocked(setFavouriteAction).mockReturnValue(new Promise((resolve) => { answer = resolve }))
    render(<FavouriteButton recipe={soup} />)
    expect(heart()).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(heart())
    await waitFor(() => expect(heart()).toHaveAttribute('aria-pressed', 'true'))
    expect(setFavouriteAction).toHaveBeenCalledWith('soup', true)
    await act(async () => answer({}))
    expect(toast).not.toHaveBeenCalled()
  })

  it('goes back to how it was, saying so, when it couldn’t be saved', async () => {
    vi.mocked(setFavouriteAction).mockResolvedValue({ error: 'gone' })
    render(<FavouriteButton recipe={soup} />)
    fireEvent.click(heart())
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    await waitFor(() => expect(heart()).toHaveAttribute('aria-pressed', 'false'))
  })

  it('takes the mark off, without a word where the recipe stays in view', async () => {
    render(<FavouriteButton recipe={{ ...soup, favourite: true }} />)
    expect(heart()).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(heart())
    await waitFor(() => expect(setFavouriteAction).toHaveBeenCalledWith('soup', false))
    await act(async () => {})
    expect(toast).not.toHaveBeenCalled()
  })

  it('offers to put it back where the recipe goes from the list', async () => {
    render(<FavouriteButton recipe={{ ...soup, favourite: true }} undo />)
    fireEvent.click(heart())
    await waitFor(() => expect(toast).toHaveBeenCalled())
    const [said, { action }] = vi.mocked(toast).mock.calls[0] as unknown as [string, { action: { label: string; onClick: () => void } }]
    expect([said, action.label]).toEqual(['fav.removed:Miso Soup', 'common.undo'])
    await act(async () => action.onClick())
    expect(setFavouriteAction).toHaveBeenLastCalledWith('soup', true)
    // Put back: nothing more to undo.
    expect(toast).toHaveBeenCalledTimes(1)
  })
})

describe('on a card', () => {
  it('isn’t part of the link that opens the recipe', () => {
    render(<RecipeCard recipe={soup} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/recipes/soup')
    expect(screen.getByRole('link')).not.toContainElement(heart())
  })
})
