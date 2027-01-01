import { Component, type ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { act, cleanup, render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { toast } from 'sonner'
import { RecipeForm } from '@/components/recipe-form'
import { saveRecipe, saveRecipeImageAction } from '@/app/recipes/actions'
import { forgetAllDrafts } from '@/lib/recipe/drafts'
import type { RecipeWithChildren } from '@/lib/db-types'
import type { ImportedRecipe } from '@/lib/recipe/types'

vi.mock('@/app/recipes/actions', () => ({ saveRecipe: vi.fn(), saveRecipeImageAction: vi.fn() }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
// The uploader's hidden box, and buttons for a photo starting or ending its way up.
vi.mock('@/components/image-upload', async () => {
  const { useState } = await import('react')
  type Photo = { name: string; defaultPath?: string; onBusy?: (busy: boolean) => void; onUploaded?: (path: string) => Promise<boolean> }
  function Inputs({ name, defaultPath, onBusy, onUploaded }: Photo) {
    const [path, setPath] = useState(defaultPath ?? '')
    const end = async () => {
      const key = `u1/new-${name}.jpg`
      setPath(key)
      await onUploaded?.(key)
      onBusy?.(false)
    }
    return (
      <>
        <input type="hidden" name={name} value={path} />
        <button type="button" onClick={() => onBusy?.(true)}>{name} starts</button>
        <button type="button" onClick={end}>{name} ends</button>
      </>
    )
  }
  return {
    ImageUpload: (photo: Omit<Photo, 'name'>) => <Inputs name="image_path" {...photo} />,
    usePhoto: (photo: Photo) => ({ busy: false, pick: () => {}, image: null, inputs: <Inputs {...photo} /> }),
  }
})
// Hands over whatever `imported` holds, as an import that has arrived.
const holder = vi.hoisted(() => ({ imported: null as unknown }))
vi.mock('@/components/import-bar', () => ({
  ImportBar: ({ onImported }: { onImported: (r: unknown) => void }) => (
    <button type="button" onClick={() => onImported(holder.imported)}>import</button>
  ),
}))

const recipe: RecipeWithChildren = {
  id: 'r1', user_id: 'u1', room_id: null, title: 'Roast Chicken', description: 'Sunday', image_path: 'u1/old.jpg',
  servings: 4, prep_minutes: 10, cook_minutes: 60, difficulty: 'easy', source_url: null,
  category: null, kind: 'meat', favourite: false,
  created_at: '2026-07-18T00:00:00Z', updated_at: '2026-07-18T00:00:00.123456+00:00',
  ingredients: [{ id: 'i1', recipe_id: 'r1', name: 'chicken', quantity: 1, unit: null, category: 'Meat & Seafood', position: 0 }],
  steps: [{ id: 's1', recipe_id: 'r1', step_number: 1, text: 'Roast it', image_path: null }],
}
const imported: ImportedRecipe = {
  name: 'Pancakes', servings: 4, prepMinutes: 5, ingredients: ['200 g flour'], instructions: ['Whisk', 'Fry'],
  sourceUrl: 'https://example.com/pancakes',
}

const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const nameBoxes = () => screen.getAllByRole('textbox', { name: /^form\.ingredientName \d+$/ }) as HTMLInputElement[]
const names = () => nameBoxes().map((i) => i.value)
const stepTexts = () => (screen.getAllByPlaceholderText('form.describeStep') as HTMLTextAreaElement[]).map((i) => i.value)
const saveButton = () => document.querySelector('button[type=submit]') as HTMLButtonElement
const sent = (nth = -1) => vi.mocked(saveRecipe).mock.calls.at(nth)![1]

// Once the phone's drafts have been looked for.
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 10)))

async function type(label: string, text: string) {
  await userEvent.clear(box(label))
  await userEvent.type(box(label), text)
}

beforeEach(() => {
  vi.mocked(saveRecipe).mockReset()
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.info).mockClear()
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('a new recipe', () => {
  // It used to be asked only once the recipe was saved, as if for one.
  it('is asked how many it’s for', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" rooms={[]} />)
    expect(box('form.servings')).toHaveValue(null)
    expect(box('form.servings')).toHaveAttribute('placeholder', '1') // what it's saved as, left empty
    expect(box('form.servings')).toHaveAttribute('min', '1')
    await type('form.title', 'Soup')
    await type('form.servings', '4')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    expect(sent().get('servings')).toBe('4')
    expect(box('form.servings')).toHaveValue(4)
  })
})

describe('Enter in a box of one line', () => {
  // On a phone it's the key next to the last letter typed. The recipe was saved
  // there and then, with nothing but its name.
  it('goes on to the next box rather than saving', async () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await userEvent.click(box('form.title'))
    await userEvent.keyboard('{Enter}')
    // Past what’s beside the way, how many it’s for.
    expect(nameBoxes()[0]).toHaveFocus()
    await userEvent.click(box('form.servings'))
    await userEvent.keyboard('{Enter}')
    expect(nameBoxes()[0]).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: /^form\.more/ }))
    await userEvent.click(box('form.prep'))
    for (const label of ['form.cook', 'form.category']) {
      await userEvent.keyboard('{Enter}')
      expect(box(label), label).toHaveFocus()
    }
    // A new line there, as it says on the key.
    await userEvent.click(box('form.description'))
    await userEvent.keyboard('{Enter}')
    expect(box('form.description')).toHaveFocus()
    expect(box('form.description').value).toContain('\n')
    expect(saveRecipe).not.toHaveBeenCalled()
  })

  it('doesn’t go to what’s folded away', async () => {
    render(<RecipeForm owner="u1" recipe={{ ...recipe, steps: [], ingredients: [] }} rooms={[]} />)
    await userEvent.click(box('form.title'))
    await userEvent.keyboard('{Enter}')
    expect(box('form.title')).toHaveFocus()
  })

  it('leaves the one that finishes a Chinese word alone', () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    box('form.title').focus()
    fireEvent.keyDown(box('form.title'), { key: 'Enter', isComposing: true })
    fireEvent.keyDown(box('form.title'), { key: 'Enter', keyCode: 229 }) // Safari
    expect(box('form.title')).toHaveFocus()
  })
})

describe('the kind of dish', () => {
  const chosen = () => box('form.category') as unknown as HTMLSelectElement
  const label = () => chosen().selectedOptions[0].textContent

  it('is told from the recipe unless one is picked, and says what it’s told to be', () => {
    const { unmount } = render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    expect([chosen().value, label()]).toEqual(['', 'form.categoryTold'])
    unmount()
    // Nothing to tell it from yet.
    render(<RecipeForm owner="u1" rooms={[]} />)
    expect([chosen().value, label()]).toEqual(['', 'form.categoryAuto'])
  })

  it('stays as it was picked through a save that’s refused', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" recipe={{ ...recipe, category: 'soup', kind: 'soup' }} rooms={[]} />)
    expect([chosen().value, label()]).toEqual(['soup', 'kind.soup'])
    // What it would be told to be isn't known here.
    expect(chosen().options[0]).toHaveTextContent('form.categoryAuto')
    await userEvent.selectOptions(chosen(), 'staple')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    expect(sent().get('category')).toBe('staple')
    expect(chosen().value).toBe('staple')
  })

  it('is kept when a recipe is read into the form', async () => {
    holder.imported = imported
    render(<RecipeForm owner="u1" rooms={[]} />)
    await userEvent.selectOptions(chosen(), 'dessert')
    await userEvent.click(screen.getByRole('button', { name: 'import' }))
    await waitFor(() => expect(box('form.title')).toHaveValue('Pancakes'))
    expect(chosen().value).toBe('dessert')
  })
})

describe('a save that’s refused', () => {
  // React empties a form when its action is done: a name that's taken used to
  // put every box back to how it was when the page was opened.
  it('keeps everything typed on a new recipe', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" rooms={[{ id: 'room-1', name: 'Kitchen', owner_id: 'u1', created_at: '' }]} />)
    await type('form.title', 'Soup')
    await type('form.description', 'Warm')
    await userEvent.type(nameBoxes()[0], 'leek')
    await userEvent.type(screen.getByPlaceholderText('form.describeStep'), 'Boil')
    await userEvent.selectOptions(box('form.collection'), 'room-1')
    await userEvent.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken')
    expect(box('form.title')).toHaveValue('Soup')
    expect(box('form.description')).toHaveValue('Warm')
    expect(box('form.collection')).toHaveValue('room-1')
    expect(names()).toEqual(['leek'])
    expect(stepTexts()).toEqual(['Boil'])
  })

  it('keeps everything changed on a recipe that exists', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await type('form.title', 'Soup')
    await type('form.servings', '9')
    await userEvent.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken')
    expect(box('form.title')).toHaveValue('Soup')
    expect(box('form.servings')).toHaveValue(9)
  })

  it('sends how the recipe was when opened, and, told of someone else’s changes, how it is now', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'Someone changed it', seen: '2026-08-01T00:00:00+00:00' })
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    expect(sent().get('seen')).toBe(recipe.updated_at)
    expect(sent().get('over')).toBeNull()
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect(sent().get('seen')).toBe(recipe.updated_at)
    expect(sent().get('over')).toBe('2026-08-01T00:00:00+00:00')
    expect(sent().get('id')).toBe('r1')
  })

  // They go and look at what the other has made of it. Gone back to, one press
  // of Save went over that, and nothing had been said.
  it('told of someone else’s changes, tells of them again once it was left', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'Someone changed it', seen: 'later' })
    const { unmount } = render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    unmount()
    render(<RecipeForm owner="u1" recipe={{ ...recipe, title: 'Theirs', updated_at: 'later' }} rooms={[]} />)
    await userEvent.click(await screen.findByRole('button', { name: 'form.openDraft' }))
    expect(box('form.title')).toHaveValue('Soup')
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect([sent().get('seen'), sent().get('over')]).toEqual([recipe.updated_at, null])
  })

  // It went back to how the recipe was before that, and the next Save put that
  // in place of theirs.
  it('told of someone else’s changes, has those once their own are given up', async () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await type('form.title', 'Soup')
    await screen.findByText('form.draftKept')
    cleanup()
    const { rerender } = render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await screen.findByText('form.restoredChanges')
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'Someone changed it', seen: 'later' })
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    // The answer brings the page up to date.
    rerender(<RecipeForm owner="u1" recipe={{ ...recipe, title: 'Theirs', updated_at: 'later' }} rooms={[]} />)
    expect(box('form.title')).toHaveValue('Soup')
    await userEvent.click(screen.getByRole('button', { name: 'form.discardChanges' }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'form.discardChanges' })).at(-1)!)
    await waitFor(() => expect(box('form.title')).toHaveValue('Theirs'))
    expect(screen.queryByRole('alert')).toBeNull()
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect([sent().get('seen'), sent().get('over')]).toEqual(['later', null])
    expect(vi.mocked(saveRecipe).mock.calls.at(-1)![0]?.seen).toBeUndefined()
  })

  it('offers a recipe that’s been deleted to be kept as a new one', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'It’s gone', gone: true })
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    expect(saveButton()).toHaveTextContent('common.save')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    expect(saveButton()).toHaveTextContent('form.create')
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect(sent().get('id')).toBeNull()
    expect(sent().get('title')).toBe('Roast Chicken')
  })
})

describe('what’s typed', () => {
  const again = (form = <RecipeForm owner="u1" rooms={[]} />) => render(form)
  const begin = async (title: string, form = <RecipeForm owner="u1" rooms={[]} />) => {
    const { unmount } = render(form)
    await type('form.title', title)
    unmount()
  }

  // Gone back from half way through, it was all lost, and nothing had been said.
  it('is there again after leaving without saving, and says what it is', async () => {
    const { unmount } = render(<RecipeForm owner="u1" rooms={[{ id: 'room-1', name: 'Kitchen', owner_id: 'u1', created_at: '' }]} />)
    await type('form.title', 'Soup')
    await userEvent.type(nameBoxes()[0], 'leek 200g')
    await userEvent.type(screen.getByPlaceholderText('form.describeStep'), 'Boil')
    await userEvent.selectOptions(box('form.category'), 'soup')
    await userEvent.selectOptions(box('form.collection'), 'room-1')
    await userEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    expect(screen.queryByText('form.restored')).toBeNull()
    unmount()

    render(<RecipeForm owner="u1" rooms={[{ id: 'room-1', name: 'Kitchen', owner_id: 'u1', created_at: '' }]} />)
    expect(await screen.findByText('form.restored')).toBeVisible()
    expect(screen.getByText('form.draftKept')).toBeVisible()
    expect(box('form.title')).toHaveValue('Soup')
    expect(names()).toEqual(['leek'])
    expect(stepTexts()).toEqual(['Boil'])
    expect(box('form.category')).toHaveValue('soup')
    expect(box('form.collection')).toHaveValue('room-1')
    expect(box('form.servings')).toHaveValue(2)
    expect(saveRecipe).not.toHaveBeenCalled()
  })

  it('is kept soon after the last letter, which it says, in case the app is closed', async () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Soup')
    expect(await screen.findByText('form.draftKept')).toBeVisible()
    expect(JSON.stringify(localStorage)).toContain('Soup')
  })

  it('is nobody else’s on the same phone', async () => {
    await begin('Soup')
    const other = render(<RecipeForm owner="u2" rooms={[]} />)
    expect(box('form.title')).toHaveValue('')
    other.unmount()
    again()
    await waitFor(() => expect(box('form.title')).toHaveValue('Soup'))
  })

  it('isn’t a draft if nothing is, or once it’s all taken out again', async () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />).unmount()
    expect(localStorage).toHaveLength(0)
    const { unmount } = render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    await userEvent.type(box('form.title'), 's')
    await screen.findByText('form.draftKept')
    await userEvent.type(box('form.title'), '{Backspace}')
    await waitFor(() => expect(screen.queryByText('form.draftKept')).toBeNull())
    unmount()
    expect(localStorage).toHaveLength(0)
  })

  it('belongs to the recipe it was typed on', async () => {
    await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    const other = render(<RecipeForm owner="u1" recipe={{ ...recipe, id: 'r2', title: 'Toast' }} rooms={[]} />)
    expect(box('form.title')).toHaveValue('Toast')
    other.unmount()
    const fresh = again()
    expect(box('form.title')).toHaveValue('')
    fresh.unmount()
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    expect(await screen.findByText('form.restoredChanges')).toBeVisible()
    expect(box('form.title')).toHaveValue('Soup')
  })

  // An older one, never saved, took the place of the recipe being copied.
  it('stays out of a copy of a shared recipe, which keeps its own', async () => {
    await begin('Soup')
    const copy = render(<RecipeForm owner="u1" imported={imported} shared="s1" rooms={[]} />)
    expect(box('form.title')).toHaveValue('Pancakes')
    expect(screen.queryByText('form.restored')).toBeNull()
    await type('form.title', 'Thin pancakes')
    copy.unmount()

    render(<RecipeForm owner="u1" imported={imported} shared="s1" rooms={[]} />).unmount()
    render(<RecipeForm owner="u1" imported={imported} shared="s2" rooms={[]} />).unmount()
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" imported={imported} shared="s1" rooms={[]} />)
    await waitFor(() => expect(box('form.title')).toHaveValue('Thin pancakes'))
    // It's a new recipe all the same.
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledOnce())
    expect(sent().get('id')).toBeNull()
  })

  it('can be thrown away for a clean form, once they’ve said so', async () => {
    await begin('Soup')
    render(<RecipeForm owner="u1" rooms={[]} />).unmount() // looked at once more, and left
    render(<RecipeForm owner="u1" rooms={[]} />)
    await userEvent.click(await screen.findByRole('button', { name: 'form.startOver' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('form.dropBody')
    await userEvent.click(screen.getByRole('button', { name: 'form.replaceKeep' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(box('form.title')).toHaveValue('Soup')

    await userEvent.click(screen.getByRole('button', { name: 'form.startOver' }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'form.startOver' })).at(-1)!)
    await waitFor(() => expect(box('form.title')).toHaveValue(''))
    expect(screen.queryByText('form.restored')).toBeNull()
    expect(localStorage).toHaveLength(0)
  })

  it('sends along that photos put in back then may be gone', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    const { unmount } = render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Soup')
    fireEvent.click(screen.getByRole('button', { name: 'image_path starts' }))
    await userEvent.click(screen.getByRole('button', { name: 'image_path ends' }))
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledOnce())
    expect(sent().get('check_photos')).toBeNull()
    unmount()
    render(<RecipeForm owner="u1" rooms={[]} />)
    await screen.findByText('form.restored')
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect(sent().get('image_path')).toBe('u1/new-image_path.jpg')
    expect(sent().get('check_photos')).toBe('1')
    // Also with an import in place of the rest: that leaves the photo alone.
    holder.imported = imported
    await userEvent.click(screen.getByText('import'))
    await userEvent.click(await screen.findByRole('button', { name: 'form.replaceConfirm' }))
    await waitFor(() => expect(box('form.title')).toHaveValue('Pancakes'))
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(3))
    expect([sent().get('image_path'), sent().get('check_photos')]).toEqual(['u1/new-image_path.jpg', '1'])
  })

  // That's in the recipe already.
  it('is nothing if it’s only a photo saved there and then', async () => {
    vi.mocked(saveRecipeImageAction).mockResolvedValue({ ok: true })
    const { unmount } = render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'image_path starts' }))
    await userEvent.click(screen.getByRole('button', { name: 'image_path ends' }))
    unmount()
    expect(localStorage).toHaveLength(0)
  })

  // The recipe was saved with the one it had before, whose file was gone by
  // then, and ended up with no photo at all.
  it('has the photo the recipe has now, unless another was picked', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    vi.mocked(saveRecipeImageAction).mockResolvedValue({ ok: true })
    await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    render(<RecipeForm owner="u1" recipe={{ ...recipe, image_path: 'u2/theirs.jpg' }} rooms={[]} />)
    await screen.findByText('form.restoredChanges')
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledOnce())
    expect([sent().get('image_path'), sent().get('image_path_was')]).toEqual(['u2/theirs.jpg', 'u2/theirs.jpg'])
    // One that's saved to it there and then counts as what it has, too: somebody
    // may give it yet another before Save.
    fireEvent.click(screen.getByRole('button', { name: 'image_path starts' }))
    await userEvent.click(screen.getByRole('button', { name: 'image_path ends' }))
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect([sent().get('image_path'), sent().get('image_path_was')]).toEqual(['u1/new-image_path.jpg', 'u1/new-image_path.jpg'])
  })

  // The answer to Save had got lost.
  it('is forgotten once the recipe is like that', async () => {
    await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    render(<RecipeForm owner="u1" recipe={{ ...recipe, title: 'Soup', updated_at: 'later' }} rooms={[]} />)
    await waitFor(() => expect(localStorage).toHaveLength(0))
    expect(screen.queryByText('form.olderDraft')).toBeNull()
  })

  it('doesn’t come back from a form that was still open as they signed out', async () => {
    const { unmount } = render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Soup')
    await screen.findByText('form.draftKept')
    forgetAllDrafts()
    await userEvent.type(box('form.title'), 's')
    unmount()
    expect(localStorage).toHaveLength(0)
  })

  it('that the phone has no room for, it says so, and the browser asks before it’s lost', async () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    render(<RecipeForm owner="u1" rooms={[]} />)
    expect(leaving()).toBe(false)
    await type('form.title', 'Soup')
    expect(await screen.findByText('form.draftNotKept')).toBeVisible()
    expect(leaving()).toBe(true)
    full.mockRestore()
    await userEvent.type(box('form.title'), 's')
    expect(await screen.findByText('form.draftKept')).toBeVisible()
    expect(leaving()).toBe(false)
  })

  describe('with a new recipe open in two windows', () => {
    // Side by side on one page, a label would lead to the title of the first.
    const titleIn = (container: HTMLElement) => container.querySelector<HTMLInputElement>('[name=title]')!
    const two = async () => {
      const [one, other] = [render(<RecipeForm owner="u1" rooms={[]} />), render(<RecipeForm owner="u1" rooms={[]} />)]
      await settled()
      await userEvent.type(titleIn(one.container), 'Soup')
      await within(one.container).findByText('form.draftKept')
      return other.container
    }

    it('isn’t lost by pressing into a box in the other, and out again', async () => {
      const other = await two()
      await userEvent.click(within(other).getByRole('textbox', { name: 'form.ingredientName 1' }))
      await userEvent.click(titleIn(other))
      await new Promise((resolve) => setTimeout(resolve, 500)) // when it would be kept
      expect(JSON.stringify(localStorage)).toContain('Soup')
    })

    it('stays beside what’s typed in the other, and is next once that’s gone', async () => {
      const other = await two()
      await userEvent.type(titleIn(other), 'Stew')
      await within(other).findByText('form.draftKept')
      cleanup()
      render(<RecipeForm owner="u1" rooms={[]} />)
      await waitFor(() => expect(box('form.title')).toHaveValue('Stew'))
      expect(screen.queryByText('form.anotherDraft')).toBeNull()
      await userEvent.click(screen.getByRole('button', { name: 'form.startOver' }))
      await userEvent.click((await screen.findAllByRole('button', { name: 'form.startOver' })).at(-1)!)
      await waitFor(() => expect(box('form.title')).toHaveValue(''))
      cleanup()
      render(<RecipeForm owner="u1" rooms={[]} />)
      await waitFor(() => expect(box('form.title')).toHaveValue('Soup'))
    })
  })

  // On a slow connection the boxes are there before the code that looks after them.
  describe('before the page has come to life', () => {
    const early = (title: string, form = <RecipeForm owner="u1" rooms={[]} />) => {
      const container = document.body.appendChild(document.createElement('div'))
      container.innerHTML = renderToString(form)
      expect(container.querySelector('button[type=submit]')).toBeDisabled()
      container.querySelector<HTMLInputElement>('#title')!.value = title
      container.querySelector<HTMLInputElement>('input[aria-label="form.ingredientName 1"]')!.value = 'leek 200g'
      return render(form, { container, hydrate: true })
    }

    it('is kept too, and can only be saved from then on', async () => {
      vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
      early('Soup')
      expect(await screen.findByText('form.draftKept')).toBeVisible()
      await userEvent.click(saveButton())
      await waitFor(() => expect(saveRecipe).toHaveBeenCalledOnce())
      expect([sent().get('title'), sent().get('ing_name'), sent().get('ing_qty')]).toEqual(['Soup', 'leek', '200'])
    })

    it('stays, and what was typed another day is offered', async () => {
      await begin('Stew')
      early('Soup')
      expect(await screen.findByText('form.anotherDraft')).toBeVisible()
      expect(box('form.title')).toHaveValue('Soup')
      await userEvent.click(screen.getByRole('button', { name: 'form.openDraft' }))
      expect(await screen.findByRole('dialog')).toHaveTextContent('form.openBody')
      await userEvent.click(screen.getByRole('button', { name: 'form.replaceKeep' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(box('form.title')).toHaveValue('Soup')
      await userEvent.click(screen.getByRole('button', { name: 'form.openDraft' }))
      await userEvent.click((await screen.findAllByRole('button', { name: 'form.openDraft' })).at(-1)!)
      await waitFor(() => expect(box('form.title')).toHaveValue('Stew'))
      expect(JSON.stringify(localStorage)).not.toContain('Soup')
    })

    // Loaded again, the browser puts back some of the boxes by itself.
    it('is nothing new if it’s only what was kept', async () => {
      const { unmount } = render(<RecipeForm owner="u1" rooms={[]} />)
      await type('form.title', 'Soup')
      await userEvent.type(nameBoxes()[0], 'leek 200g{Enter}salt{Enter}')
      unmount()
      early('Soup')
      expect(await screen.findByText('form.restored')).toBeVisible()
      await waitFor(() => expect(names()).toEqual(['leek', 'salt', '']))
    })
  })

  describe('before someone else changed the recipe', () => {
    const changed = { ...recipe, title: 'Their chicken', updated_at: 'later', image_path: 'u2/theirs.jpg' }

    it('isn’t put in its place unasked, and is there when asked for', async () => {
      await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
      const { unmount } = render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      expect(await screen.findByText('form.olderDraft')).toBeVisible()
      expect(box('form.title')).toHaveValue('Their chicken')
      unmount() // to think about it
      render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      await userEvent.click(await screen.findByRole('button', { name: 'form.openDraft' }))
      expect(box('form.title')).toHaveValue('Soup')
      expect(screen.queryByText('form.olderDraft')).toBeNull()

      // That it was made to an earlier one is still noticed when it's saved.
      vi.mocked(saveRecipe).mockResolvedValue({ error: 'Someone changed it', seen: 'later' })
      await userEvent.click(saveButton())
      await waitFor(() => expect(saveRecipe).toHaveBeenCalledOnce())
      expect(sent().get('seen')).toBe(recipe.updated_at)
      // And the photo, untouched here, still counts as untouched.
      expect(sent().get('image_path')).toBe('u2/theirs.jpg')
      expect(sent().get('image_path_was')).toBe('u2/theirs.jpg')
    })

    // Anything typed while it waited took its place, and a save threw it away.
    it('waits beside what’s typed since, and asks before it takes the place of that', async () => {
      await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
      const { unmount } = render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      await screen.findByText('form.olderDraft')
      await type('form.title', 'Our chicken')
      unmount()

      // What was typed last is gone on with first.
      render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      expect(await screen.findByText('form.restoredChanges')).toBeVisible()
      expect(screen.queryByText('form.olderDraft')).toBeNull()
      expect(box('form.title')).toHaveValue('Our chicken')
      await userEvent.click(screen.getByRole('button', { name: 'form.discardChanges' }))
      await userEvent.click((await screen.findAllByRole('button', { name: 'form.discardChanges' })).at(-1)!)
      expect(await screen.findByText('form.olderDraft')).toBeVisible()
      expect(box('form.title')).toHaveValue('Their chicken')

      await userEvent.type(box('form.title'), 's')
      await userEvent.click(screen.getByRole('button', { name: 'form.openDraft' }))
      expect(await screen.findByRole('dialog')).toHaveTextContent('form.openBody')
      await userEvent.click((await screen.findAllByRole('button', { name: 'form.openDraft' })).at(-1)!)
      await waitFor(() => expect(box('form.title')).toHaveValue('Soup'))
    })

    it('is still there once what’s typed since is saved', async () => {
      await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
      const moved = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/recipes/r1;307;' })
      vi.mocked(saveRecipe).mockRejectedValue(moved)
      class Next extends Component<{ children: ReactNode }, { moved: boolean }> {
        state = { moved: false }
        static getDerivedStateFromError() { return { moved: true } }
        render() { return this.state.moved ? 'the recipe’s page' : this.props.children }
      }
      render(<Next><RecipeForm owner="u1" recipe={changed} rooms={[]} /></Next>)
      await screen.findByText('form.olderDraft')
      await type('form.title', 'Our chicken')
      await userEvent.click(saveButton())
      await screen.findByText('the recipe’s page')
      const kept = JSON.stringify(localStorage)
      expect([kept.includes('Soup'), kept.includes('Our chicken')]).toEqual([true, false])
    })

    it('stays till it’s decided on, whatever’s tried out meanwhile', async () => {
      await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
      const { unmount } = render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      await screen.findByText('form.olderDraft')
      await userEvent.type(box('form.title'), 's{Backspace}')
      unmount()
      render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      await userEvent.click(await screen.findByRole('button', { name: 'form.discardChanges' }))
      await userEvent.click((await screen.findAllByRole('button', { name: 'form.discardChanges' })).at(-1)!)
      await waitFor(() => expect(screen.queryByText('form.olderDraft')).toBeNull())
      expect(box('form.title')).toHaveValue('Their chicken')
      expect(localStorage).toHaveLength(0)
    })

    it('can be thrown away without what’s been typed since', async () => {
      await begin('Soup', <RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
      const { unmount } = render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      await screen.findByText('form.olderDraft')
      await type('form.title', 'Our chicken')
      await screen.findByText('form.draftKept')
      await userEvent.click(screen.getByRole('button', { name: 'form.discardChanges' }))
      await userEvent.click((await screen.findAllByRole('button', { name: 'form.discardChanges' })).at(-1)!)
      await waitFor(() => expect(screen.queryByText('form.olderDraft')).toBeNull())
      expect(box('form.title')).toHaveValue('Our chicken')
      unmount()
      render(<RecipeForm owner="u1" recipe={changed} rooms={[]} />)
      await waitFor(() => expect(box('form.title')).toHaveValue('Our chicken'))
    })
  })
})

describe('what becomes of a save', () => {
  // No signal, a new version of the app out since the page was opened, signed
  // out meanwhile: these used to end on the error page.
  it('without an answer, it says so, and keeps the text, also when the page is loaded again', async () => {
    vi.mocked(saveRecipe).mockRejectedValue(new TypeError('Failed to fetch'))
    const { unmount } = render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.type(nameBoxes()[0], 'leek')
    await userEvent.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('form.saveFailed')
    expect(box('form.title')).toHaveValue('Soup')

    unmount()
    render(<RecipeForm owner="u1" rooms={[]} />)
    expect(await screen.findByText('form.restored')).toBeVisible()
    expect(box('form.title')).toHaveValue('Soup')
    expect(names()).toEqual(['leek'])
  })

  it('refused, the text is kept too: they may look up the name that’s taken', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    const { unmount } = render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    unmount()
    render(<RecipeForm owner="u1" rooms={[]} />)
    await waitFor(() => expect(box('form.title')).toHaveValue('Soup'))
  })

  it('refused for something that’s folded away, that’s unfolded', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'Not in that room', folded: true })
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    const more = screen.getByRole('button', { name: /^form\.more/ })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(box('form.prep')).not.toBeVisible()
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(box('form.prep')).toBeVisible()
  })

  it('stopped by the browser at a box that’s folded away, that’s unfolded for it to point at', () => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    fireEvent.change(box('form.cook'), { target: { value: '999999999' } })
    fireEvent.click(saveButton())
    expect(box('form.cook')).toBeVisible()
    expect(saveRecipe).not.toHaveBeenCalled()
  })

  // A save that works answers by moving on to the recipe's page, which reaches
  // the form as an error for Next to deal with.
  it('isn’t brought back once it’s saved, and lets the page move on', async () => {
    const moved = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/recipes/r9;307;' })
    vi.mocked(saveRecipe).mockRejectedValue(moved)
    const caught = vi.fn()
    class Next extends Component<{ children: ReactNode }, { moved: boolean }> {
      state = { moved: false }
      static getDerivedStateFromError() { return { moved: true } }
      componentDidCatch(e: Error) { caught(e) }
      render() { return this.state.moved ? 'the recipe’s page' : this.props.children }
    }
    render(<Next><RecipeForm owner="u1" rooms={[]} /></Next>)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    expect(await screen.findByText('the recipe’s page')).toBeVisible()
    expect(caught).toHaveBeenCalledWith(moved)
    expect(localStorage).toHaveLength(0)
  })
})

describe('an import', () => {
  const arrive = (r: ImportedRecipe) => {
    holder.imported = r
    fireEvent.click(screen.getByRole('button', { name: 'import' }))
  }

  it('fills a form nobody has typed in, with how many it serves', () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    expect(box('form.servings')).toHaveValue(null)
    arrive(imported)
    expect(box('form.title')).toHaveValue('Pancakes')
    expect(box('form.servings')).toHaveValue(4)
    expect(names()).toEqual(['flour'])
    expect(stepTexts()).toEqual(['Whisk', 'Fry'])
    expect(toast.success).toHaveBeenCalledWith('form.importedOk')
  })

  it('says so when it was read from the page’s text, for as long as it’s in the form', () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    arrive({ ...imported, fromText: true })
    expect(screen.getByText(/form\.importedText/)).toHaveRole('status')
    expect(screen.getByRole('link', { name: 'form.openPage' })).toHaveAttribute('href', imported.sourceUrl)
    expect(names()).toEqual(['flour'])
    arrive({ ...imported, name: 'Waffles' })
    expect(screen.queryByText(/form\.importedText/)).toBeNull()
  })

  it('says so when it was read from a text, with no page to open', () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    arrive({ ...imported, pasted: true, sourceUrl: '' })
    expect(screen.getByText('form.importedPasted')).toHaveRole('status')
    expect(screen.queryByRole('link', { name: 'form.openPage' })).toBeNull()
    expect(names()).toEqual(['flour'])
  })

  it('from a text without a name keeps the one that’s been typed', async () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Mum’s pancakes')
    arrive({ ...imported, name: '', pasted: true, sourceUrl: '' })
    expect(await screen.findByRole('dialog')).toHaveTextContent('form.replaceBodyUnnamed')
    await userEvent.click(screen.getByRole('button', { name: 'form.replaceConfirm' }))
    await waitFor(() => expect(names()).toEqual(['flour']))
    expect(box('form.title')).toHaveValue('Mum’s pancakes')
  })

  // The link was tried first, and the message said to paste the page's text.
  it('from the text of a page that couldn’t be read keeps that page’s link', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" rooms={[]} />)
    const text = { ...imported, pasted: true, sourceUrl: '' }
    arrive({ name: '', servings: null, ingredients: [], instructions: [], needsManualEntry: true, problem: 'refused', sourceUrl: 'https://example.com/x' })
    arrive(text)
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledOnce())
    expect(sent().get('source_url')).toBe('https://example.com/x')
    // The next text is of something else.
    arrive({ ...text, name: 'Waffles' })
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect(sent().get('source_url')).toBe('')
  })

  it('can be what the form opens with, as for a recipe someone shared', async () => {
    vi.mocked(saveRecipe).mockResolvedValue(null)
    render(<RecipeForm owner="u1" rooms={[]} imported={imported} />)
    expect(box('form.title').value).toBe('Pancakes')
    expect(box('form.servings').value).toBe('4')
    expect(names()).toEqual(['flour'])
    expect(screen.getByText('form.importedOk')).toHaveRole('status')
    expect(screen.queryByText('import')).toBeNull() // no box for another
    await userEvent.click(saveButton())
    expect(sent().get('title')).toBe('Pancakes')
    expect(sent().get('source_url')).toBe(imported.sourceUrl)
  })

  it('takes the place of the import before it without asking, also of the same link', () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    arrive(imported)
    arrive({ ...imported, name: 'Waffles', ingredients: ['2 eggs', '1 cup milk'], prepMinutes: undefined })
    expect(box('form.title')).toHaveValue('Waffles')
    expect(box('form.prep')).toHaveValue(null)
    expect(names()).toEqual(['eggs', 'milk'])
  })

  it('asks before it takes the place of something typed', async () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Grandma’s soup')
    arrive(imported)
    expect(await screen.findByRole('dialog')).toHaveTextContent('form.replaceTitle')
    await userEvent.click(screen.getByRole('button', { name: 'form.replaceKeep' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(box('form.title')).toHaveValue('Grandma’s soup')
    expect(toast.success).not.toHaveBeenCalled()

    arrive(imported)
    await userEvent.click(await screen.findByRole('button', { name: 'form.replaceConfirm' }))
    await waitFor(() => expect(box('form.title')).toHaveValue('Pancakes'))
    expect(toast.success).toHaveBeenCalledOnce()
  })

  it('leaves the collection as chosen, asking nothing about it', async () => {
    render(<RecipeForm owner="u1" rooms={[{ id: 'room-1', name: 'Kitchen', owner_id: 'u1', created_at: '' }]} />)
    await userEvent.selectOptions(box('form.collection'), 'room-1')
    arrive(imported)
    expect(box('form.title')).toHaveValue('Pancakes')
    expect(box('form.collection')).toHaveValue('room-1')
  })

  // It used to empty the form.
  it('of a page that couldn’t be read touches nothing typed', async () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.type(nameBoxes()[0], 'leek')
    arrive({ name: 'Some site', servings: null, ingredients: [], instructions: [], needsManualEntry: true, sourceUrl: 'https://example.com/x' })
    expect(toast.info).toHaveBeenCalledWith('form.importManual')
    expect(box('form.title')).toHaveValue('Soup')
    expect(names()).toEqual(['leek'])
  })

  // Nor a photo that's on its way up, which ended up in no step at all.
  it('of a page that couldn’t be read leaves a step’s photo on its way, and any other asks', async () => {
    const nothing = { name: 'Some site', servings: null, ingredients: [], instructions: [], needsManualEntry: true, sourceUrl: 'https://example.com/x' }
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" rooms={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'step_image starts' }))
    arrive(nothing)
    expect(box('form.title')).toHaveValue('Some site')
    arrive(imported)
    expect(await screen.findByRole('dialog')).toHaveTextContent('form.replaceTitle')
    await userEvent.click(screen.getByRole('button', { name: 'form.replaceKeep' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'step_image ends' }))
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledOnce())
    expect([sent().get('step_image'), sent().get('source_url')]).toEqual(['u1/new-step_image.jpg', 'https://example.com/x'])
  })

  // The one before it had only said what the page is called.
  it('doesn’t ask about the title a page that couldn’t be read had given', () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    arrive({ name: 'Some site', servings: null, ingredients: [], instructions: [], needsManualEntry: true, sourceUrl: 'https://example.com/x' })
    arrive({ ...imported, pasted: true, sourceUrl: '' })
    expect(box('form.title')).toHaveValue('Pancakes')
  })
  it('but about what they’d typed before it', async () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    await userEvent.type(nameBoxes()[0], 'leek')
    arrive({ name: 'Some site', servings: null, ingredients: [], instructions: [], needsManualEntry: true, sourceUrl: 'https://example.com/x' })
    arrive({ ...imported, pasted: true, sourceUrl: '' })
    expect(await screen.findByRole('dialog')).toHaveTextContent('form.replaceTitle')
  })

  it('says why a page gave nothing', () => {
    render(<RecipeForm owner="u1" rooms={[]} />)
    arrive({ name: '', servings: null, ingredients: [], instructions: [], needsManualEntry: true, problem: 'refused', sourceUrl: 'https://example.com/x' })
    expect(toast.info).toHaveBeenCalledWith('form.problem.refused')
  })

  it('still asks when the text is what was brought back after a reload', async () => {
    const { unmount } = render(<RecipeForm owner="u1" rooms={[]} />)
    await type('form.title', 'Soup')
    unmount()
    render(<RecipeForm owner="u1" rooms={[]} />)
    await screen.findByText('form.restored')
    arrive(imported)
    expect(await screen.findByRole('dialog')).toHaveTextContent('form.replaceTitle')
  })

  it('takes away an error about what it replaced', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm owner="u1" rooms={[]} />)
    arrive(imported)
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    arrive({ ...imported, name: 'Waffles' })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('a photo on its way up', () => {
  it.each(['image_path', 'step_image'])('holds Save back (%s), as it would be left out', async (name) => {
    render(<RecipeForm owner="u1" recipe={recipe} rooms={[]} />)
    fireEvent.click(screen.getByRole('button', { name: `${name} starts` }))
    expect(saveButton()).toBeDisabled()
    expect(saveButton()).toHaveTextContent('form.photoUploading')
    fireEvent.click(screen.getByRole('button', { name: `${name} ends` }))
    await waitFor(() => expect(saveButton()).toBeEnabled())
  })
})
