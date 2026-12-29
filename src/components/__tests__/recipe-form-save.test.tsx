import { Component, type ReactNode } from 'react'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { toast } from 'sonner'
import { RecipeForm } from '@/components/recipe-form'
import { saveRecipe } from '@/app/recipes/actions'
import type { RecipeWithChildren } from '@/lib/db-types'
import type { ImportedRecipe } from '@/lib/recipe/types'

vi.mock('@/app/recipes/actions', () => ({ saveRecipe: vi.fn(), saveRecipeImageAction: vi.fn() }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
// The uploader's hidden box, and a button for a photo starting or ending its way up.
vi.mock('@/components/image-upload', () => ({
  ImageUpload: ({ name, defaultPath, onBusy }: { name: string; defaultPath?: string; onBusy?: (b: boolean) => void }) => (
    <>
      <input type="hidden" name={name} defaultValue={defaultPath ?? ''} />
      <button type="button" onClick={() => onBusy?.(true)}>{name} starts</button>
      <button type="button" onClick={() => onBusy?.(false)}>{name} ends</button>
    </>
  ),
}))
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
const names = () => (screen.getAllByPlaceholderText('form.ingredientName') as HTMLInputElement[]).map((i) => i.value)
const stepTexts = () => (screen.getAllByPlaceholderText('form.describeStep') as HTMLTextAreaElement[]).map((i) => i.value)
const saveButton = () => screen.getAllByRole('button').at(-1) as HTMLButtonElement
const sent = (nth = -1) => vi.mocked(saveRecipe).mock.calls.at(nth)![1]

async function type(label: string, text: string) {
  await userEvent.clear(box(label))
  await userEvent.type(box(label), text)
}

beforeEach(() => {
  vi.mocked(saveRecipe).mockReset()
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.info).mockClear()
  sessionStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('a new recipe', () => {
  // It used to be asked only once the recipe was saved, as if for one.
  it('is asked how many it’s for', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm rooms={[]} />)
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
    render(<RecipeForm recipe={recipe} rooms={[]} />)
    await userEvent.click(box('form.title'))
    await userEvent.keyboard('{Enter}')
    expect(box('form.description')).toHaveFocus()
    // A new line there, as it says on the key.
    await userEvent.keyboard('{Enter}')
    expect(box('form.description')).toHaveFocus()
    expect(box('form.description').value).toContain('\n')
    await userEvent.click(box('form.servings'))
    for (const label of ['form.prep', 'form.cook', 'form.collection']) {
      await userEvent.keyboard('{Enter}')
      expect(box(label), label).toHaveFocus()
    }
    expect(saveRecipe).not.toHaveBeenCalled()
  })

  it('leaves the one that finishes a Chinese word alone', () => {
    render(<RecipeForm rooms={[]} />)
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
    const { unmount } = render(<RecipeForm recipe={recipe} rooms={[]} />)
    expect([chosen().value, label()]).toEqual(['', 'form.categoryTold'])
    unmount()
    // Nothing to tell it from yet.
    render(<RecipeForm rooms={[]} />)
    expect([chosen().value, label()]).toEqual(['', 'form.categoryAuto'])
  })

  it('stays as it was picked through a save that’s refused', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm recipe={{ ...recipe, category: 'soup', kind: 'soup' }} rooms={[]} />)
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
    render(<RecipeForm rooms={[]} />)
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
    render(<RecipeForm rooms={[{ id: 'room-1', name: 'Kitchen', owner_id: 'u1', created_at: '' }]} />)
    await type('form.title', 'Soup')
    await type('form.description', 'Warm')
    await userEvent.type(screen.getByPlaceholderText('form.ingredientName'), 'leek')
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
    render(<RecipeForm recipe={recipe} rooms={[]} />)
    await type('form.title', 'Soup')
    await type('form.servings', '9')
    await userEvent.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken')
    expect(box('form.title')).toHaveValue('Soup')
    expect(box('form.servings')).toHaveValue(9)
  })

  it('sends how the recipe was when opened, and, told of someone else’s changes, how it is now', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'Someone changed it', seen: '2026-08-01T00:00:00+00:00' })
    render(<RecipeForm recipe={recipe} rooms={[]} />)
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    expect(sent().get('seen')).toBe(recipe.updated_at)
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect(sent().get('seen')).toBe('2026-08-01T00:00:00+00:00')
    expect(sent().get('id')).toBe('r1')
  })

  it('offers a recipe that’s been deleted to be kept as a new one', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'It’s gone', gone: true })
    render(<RecipeForm recipe={recipe} rooms={[]} />)
    expect(saveButton()).toHaveTextContent('form.saveChanges')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    expect(saveButton()).toHaveTextContent('form.create')
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect(sent().get('id')).toBeNull()
    expect(sent().get('title')).toBe('Roast Chicken')
  })
})

describe('a save that gets no answer', () => {
  // No signal, a new version of the app out since the page was opened, signed
  // out meanwhile: these used to end on the error page.
  it('says so, and keeps the text, also when the page is loaded again', async () => {
    vi.mocked(saveRecipe).mockRejectedValue(new TypeError('Failed to fetch'))
    const { unmount } = render(<RecipeForm rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.type(screen.getByPlaceholderText('form.ingredientName'), 'leek')
    await userEvent.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('form.saveFailed')
    expect(box('form.title')).toHaveValue('Soup')

    unmount()
    render(<RecipeForm rooms={[]} />)
    expect(await screen.findByText('form.restored')).toBeVisible()
    expect(box('form.title')).toHaveValue('Soup')
    expect(names()).toEqual(['leek'])
  })

  it('brings back the changes to a recipe with what they were made to, only on that recipe', async () => {
    vi.mocked(saveRecipe).mockRejectedValue(new TypeError('Failed to fetch'))
    const { unmount } = render(<RecipeForm recipe={recipe} rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    unmount()

    const other = render(<RecipeForm recipe={{ ...recipe, id: 'r2', title: 'Toast' }} rooms={[]} />)
    expect(box('form.title')).toHaveValue('Toast')
    other.unmount()

    // Someone else has saved it since: that's still noticed.
    render(<RecipeForm recipe={{ ...recipe, updated_at: 'later', image_path: 'u2/theirs.jpg' }} rooms={[]} />)
    await waitFor(() => expect(box('form.title')).toHaveValue('Soup'))
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(2))
    expect(sent().get('seen')).toBe(recipe.updated_at)
    // And the photo, untouched here, still counts as untouched.
    expect(sent().get('image_path')).toBe('u1/old.jpg')
    expect(sent().get('image_path_was')).toBe('u1/old.jpg')
  })

  // An older one, never saved, took the place of the recipe being copied.
  it('stays out of a copy of a shared recipe, which keeps its own', async () => {
    vi.mocked(saveRecipe).mockRejectedValue(new TypeError('Failed to fetch'))
    const mine = render(<RecipeForm rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    mine.unmount()

    const copy = render(<RecipeForm imported={imported} shared="s1" rooms={[]} />)
    expect(box('form.title')).toHaveValue('Pancakes')
    expect(screen.queryByText('form.restored')).toBeNull()
    await type('form.title', 'Thin pancakes')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    copy.unmount()

    render(<RecipeForm imported={imported} shared="s1" rooms={[]} />).unmount()
    render(<RecipeForm imported={imported} shared="s2" rooms={[]} />).unmount()
    render(<RecipeForm imported={imported} shared="s1" rooms={[]} />)
    await waitFor(() => expect(box('form.title')).toHaveValue('Thin pancakes'))
    // It's a new recipe all the same.
    await userEvent.click(saveButton())
    await waitFor(() => expect(saveRecipe).toHaveBeenCalledTimes(3))
    expect(sent().get('id')).toBeNull()
  })

  it('can be thrown away for a clean form', async () => {
    vi.mocked(saveRecipe).mockRejectedValue(new TypeError('Failed to fetch'))
    const { unmount } = render(<RecipeForm rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    unmount()
    render(<RecipeForm rooms={[]} />).unmount()
    render(<RecipeForm rooms={[]} />)
    await userEvent.click(await screen.findByRole('button', { name: 'form.startOver' }))
    expect(box('form.title')).toHaveValue('')
    expect(sessionStorage).toHaveLength(0)
  })

  it('isn’t brought back once there was an answer', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    const { unmount } = render(<RecipeForm rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    unmount()
    render(<RecipeForm rooms={[]} />)
    expect(box('form.title')).toHaveValue('')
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
    render(<Next><RecipeForm rooms={[]} /></Next>)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    expect(await screen.findByText('the recipe’s page')).toBeVisible()
    expect(caught).toHaveBeenCalledWith(moved)
    expect(sessionStorage).toHaveLength(0)
  })
})

describe('an import', () => {
  const arrive = (r: ImportedRecipe) => {
    holder.imported = r
    fireEvent.click(screen.getByRole('button', { name: 'import' }))
  }

  it('fills a form nobody has typed in, with how many it serves', () => {
    render(<RecipeForm rooms={[]} />)
    expect(box('form.servings')).toHaveValue(null)
    arrive(imported)
    expect(box('form.title')).toHaveValue('Pancakes')
    expect(box('form.servings')).toHaveValue(4)
    expect(names()).toEqual(['flour'])
    expect(stepTexts()).toEqual(['Whisk', 'Fry'])
    expect(toast.success).toHaveBeenCalledWith('form.importedOk')
  })

  it('says so when it was read from the page’s text, for as long as it’s in the form', () => {
    render(<RecipeForm rooms={[]} />)
    arrive({ ...imported, fromText: true })
    expect(screen.getByRole('status')).toHaveTextContent('form.importedText')
    expect(screen.getByRole('link', { name: 'form.openPage' })).toHaveAttribute('href', imported.sourceUrl)
    expect(names()).toEqual(['flour'])
    arrive({ ...imported, name: 'Waffles' })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says so when it was read from a text, with no page to open', () => {
    render(<RecipeForm rooms={[]} />)
    arrive({ ...imported, pasted: true, sourceUrl: '' })
    expect(screen.getByRole('status')).toHaveTextContent('form.importedPasted')
    expect(screen.queryByRole('link', { name: 'form.openPage' })).toBeNull()
    expect(names()).toEqual(['flour'])
  })

  it('from a text without a name keeps the one that’s been typed', async () => {
    render(<RecipeForm rooms={[]} />)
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
    render(<RecipeForm rooms={[]} />)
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
    render(<RecipeForm rooms={[]} imported={imported} />)
    expect(box('form.title').value).toBe('Pancakes')
    expect(box('form.servings').value).toBe('4')
    expect(names()).toEqual(['flour'])
    expect(screen.getByRole('status')).toHaveTextContent('form.importedOk')
    expect(screen.queryByText('import')).toBeNull() // no box for another
    await userEvent.click(saveButton())
    expect(sent().get('title')).toBe('Pancakes')
    expect(sent().get('source_url')).toBe(imported.sourceUrl)
  })

  it('takes the place of the import before it without asking, also of the same link', () => {
    render(<RecipeForm rooms={[]} />)
    arrive(imported)
    arrive({ ...imported, name: 'Waffles', ingredients: ['2 eggs', '1 cup milk'], prepMinutes: undefined })
    expect(box('form.title')).toHaveValue('Waffles')
    expect(box('form.prep')).toHaveValue(null)
    expect(names()).toEqual(['eggs', 'milk'])
  })

  it('asks before it takes the place of something typed', async () => {
    render(<RecipeForm rooms={[]} />)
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
    render(<RecipeForm rooms={[{ id: 'room-1', name: 'Kitchen', owner_id: 'u1', created_at: '' }]} />)
    await userEvent.selectOptions(box('form.collection'), 'room-1')
    arrive(imported)
    expect(box('form.title')).toHaveValue('Pancakes')
    expect(box('form.collection')).toHaveValue('room-1')
  })

  // It used to empty the form.
  it('of a page that couldn’t be read touches nothing typed', async () => {
    render(<RecipeForm rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.type(screen.getByPlaceholderText('form.ingredientName'), 'leek')
    arrive({ name: 'Some site', servings: null, ingredients: [], instructions: [], needsManualEntry: true, sourceUrl: 'https://example.com/x' })
    expect(toast.info).toHaveBeenCalledWith('form.importManual')
    expect(box('form.title')).toHaveValue('Soup')
    expect(names()).toEqual(['leek'])
  })

  it('says why a page gave nothing', () => {
    render(<RecipeForm rooms={[]} />)
    arrive({ name: '', servings: null, ingredients: [], instructions: [], needsManualEntry: true, problem: 'refused', sourceUrl: 'https://example.com/x' })
    expect(toast.info).toHaveBeenCalledWith('form.problem.refused')
  })

  it('still asks when the text is what was brought back after a reload', async () => {
    vi.mocked(saveRecipe).mockRejectedValue(new TypeError('Failed to fetch'))
    const { unmount } = render(<RecipeForm rooms={[]} />)
    await type('form.title', 'Soup')
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    unmount()
    render(<RecipeForm rooms={[]} />)
    await screen.findByText('form.restored')
    arrive(imported)
    expect(await screen.findByRole('dialog')).toHaveTextContent('form.replaceTitle')
  })

  it('takes away an error about what it replaced', async () => {
    vi.mocked(saveRecipe).mockResolvedValue({ error: 'That name is taken' })
    render(<RecipeForm rooms={[]} />)
    arrive(imported)
    await userEvent.click(saveButton())
    await screen.findByRole('alert')
    arrive({ ...imported, name: 'Waffles' })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('a photo on its way up', () => {
  it.each(['image_path', 'step_image'])('holds Save back (%s), as it would be left out', (name) => {
    render(<RecipeForm recipe={recipe} rooms={[]} />)
    fireEvent.click(screen.getByRole('button', { name: `${name} starts` }))
    expect(saveButton()).toBeDisabled()
    expect(saveButton()).toHaveTextContent('form.photoUploading')
    fireEvent.click(screen.getByRole('button', { name: `${name} ends` }))
    expect(saveButton()).toBeEnabled()
  })
})
