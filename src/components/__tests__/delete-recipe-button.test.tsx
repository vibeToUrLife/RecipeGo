import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { toast } from 'sonner'
import { DeleteRecipeButton } from '@/components/delete-recipe-button'
import { removeRecipe } from '@/app/recipes/actions'

vi.mock('@/app/recipes/actions', () => ({ removeRecipe: vi.fn() }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

beforeEach(() => {
  vi.mocked(removeRecipe).mockReset()
  vi.mocked(toast.error).mockClear()
})

// The only button on the page itself; the ones that decide are in the pop-up.
const ask = () => userEvent.click(screen.getByRole('button', { name: 'common.delete' }))

describe('DeleteRecipeButton', () => {
  it('asks in a pop-up first, and Cancel leaves the recipe alone', async () => {
    render(<DeleteRecipeButton recipeId="r1" />)
    await ask()
    expect(await screen.findByRole('dialog')).toHaveTextContent('detail.deleteTitle')
    expect(removeRecipe).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'common.cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(removeRecipe).not.toHaveBeenCalled()
  })

  it('deletes it once that’s confirmed', async () => {
    vi.mocked(removeRecipe).mockResolvedValue(undefined as never)
    render(<DeleteRecipeButton recipeId="r1" />)
    await ask()
    await userEvent.click(await screen.findByRole('button', { name: /detail\.confirmDelete/ }))
    expect(removeRecipe).toHaveBeenCalledWith('r1')
  })

  // With no signal it used to put the error page in the recipe's place.
  it('says so when it can’t be deleted, leaving the page up', async () => {
    vi.mocked(removeRecipe).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<DeleteRecipeButton recipeId="r1" />)
    await ask()
    await userEvent.click(await screen.findByRole('button', { name: /detail\.confirmDelete/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('detail.deleteFailed'))
    expect(screen.getByRole('button', { name: 'common.delete' })).toBeEnabled()
  })
})
