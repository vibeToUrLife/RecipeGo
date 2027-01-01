import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { removeRecipe } from '@/app/recipes/actions'
import { RecipeMenu } from '@/components/recipe-menu'

vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/app/recipes/actions', () => ({ removeRecipe: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }))

const button = () => screen.getByRole('button', { name: /^(common\.more|detail\.deleting)$/ })
const choose = async (name: RegExp | string) => {
  await userEvent.click(button())
  await userEvent.click(await screen.findByRole('menuitem', { name }))
}
const clipboard = (writeText: () => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

it('has the recipe’s page to edit it on, and deleting it set apart', async () => {
  render(<RecipeMenu recipeId="r1" />)
  await userEvent.click(button())
  const items = await screen.findAllByRole('menuitem')
  expect(items.map((item) => item.textContent?.trim())).toEqual(['common.edit', 'detail.share', 'print.recipe', 'common.delete'])
  expect(items[0]).toHaveAttribute('href', '/recipes/r1/edit')
  expect(screen.getByRole('separator').nextElementSibling).toBe(items[3])
  expect(button()).toHaveClass('print:hidden')
})

it('copies the link to share, or shows it where that isn’t let', async () => {
  const copied = vi.fn(async () => {})
  render(<RecipeMenu recipeId="r1" />)
  clipboard(copied)
  await choose('detail.share')
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('detail.shareCopied'))
  expect(copied).toHaveBeenCalledWith(`${location.origin}/recipes/r1`)
  clipboard(async () => { throw new Error('not allowed') })
  await choose('detail.share')
  await waitFor(() => expect(toast.message).toHaveBeenCalledWith('detail.shareCopyManual', { description: `${location.origin}/recipes/r1` }))
})

it('asks before it deletes, with the focus on the way out', async () => {
  vi.mocked(removeRecipe).mockResolvedValue(undefined as never)
  render(<RecipeMenu recipeId="r1" />)
  await choose('common.delete')
  expect(await screen.findByRole('dialog')).toHaveTextContent('detail.deleteTitle')
  const cancel = screen.getByRole('button', { name: 'common.cancel' })
  await waitFor(() => expect(cancel).toHaveFocus())
  await userEvent.click(cancel)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(removeRecipe).not.toHaveBeenCalled()

  await choose('common.delete')
  await userEvent.click(await screen.findByRole('button', { name: /detail\.confirmDelete/ }))
  expect(removeRecipe).toHaveBeenCalledExactlyOnceWith('r1')
})

it('can’t be pressed while it deletes, and can again if that failed', async () => {
  let fail!: () => void
  vi.mocked(removeRecipe).mockImplementation(() => new Promise((_, no) => { fail = () => no(new Error('no signal')) }))
  render(<RecipeMenu recipeId="r1" />)
  await choose('common.delete')
  await userEvent.click(await screen.findByRole('button', { name: /detail\.confirmDelete/ }))
  await waitFor(() => expect(button()).toBeDisabled())
  expect(button()).toHaveAccessibleName('detail.deleting')
  fail()
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('detail.deleteFailed'))
  await waitFor(() => expect(button()).toBeEnabled())
})
