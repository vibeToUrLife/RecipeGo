import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CookPlanner, looks } from '@/components/cook-planner'
import { addTypedAction, copyMyPantryAction, setPantryAmountAction, usedUpAction } from '@/app/cook/actions'
import { addMissingAction } from '@/app/shopping-list/actions'
import { cookRecipes, homeRows, ideasFrom, typedFoods } from '@/lib/cook/at-home'
import { normalizeIng } from '@/lib/cook/match'
import { keepForOffline } from '@/lib/offline-list'
import { toast } from 'sonner'

vi.mock('server-only', () => ({}))
vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(' ')}` : k === 'common.comma' ? ', ' : k),
  useLocale: () => locale,
}))
let locale: 'en' | 'zh' = 'en'
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/app/cook/actions', () => ({ addTypedAction: vi.fn(), usedUpAction: vi.fn(), setPantryAmountAction: vi.fn(), copyMyPantryAction: vi.fn() }))
vi.mock('@/app/shopping-list/actions', () => ({ addMissingAction: vi.fn() }))
vi.mock('@/lib/offline-list', () => ({ keepForOffline: vi.fn() }))

const BOOK: Record<string, string[]> = {
  Omelette: ['3 eggs', 'butter', 'chives (optional)', 'salt'],
  'Chicken stew': ['chicken thighs', '2 potatoes', '1 onion, chopped', 'carrots', 'chicken stock', 'bay leaves'],
  'Roast chicken': ['1 chicken', 'thyme'],
  Pancakes: ['eggs', 'milk', 'flour'],
}
const planner = (atHome: Record<string, string | null>, { book = BOOK, mine, roomId, listed }: { book?: typeof BOOK; mine?: Record<string, string | null>; roomId?: string; listed?: Record<string, string[]> } = {}) => {
  const recipes = cookRecipes(Object.entries(book).map(([title, ingredients]) => ({ id: title, title, ingredients })))
  const rows = (things: Record<string, string | null>) => homeRows(Object.entries(things).map(([name, amount]) => ({ name, amount })))
  return <CookPlanner recipes={recipes} hasRecipes={Object.keys(book).length > 0} ideas={ideasFrom(recipes)} atHome={rows(atHome)} listed={listed} roomId={roomId} mine={mine && rows(mine)} />
}

const field = () => screen.getByRole('textbox', { name: 'cook.addAria' })
const chips = () => within(screen.getByRole('group', { name: 'cook.pickHint' })).getAllByRole('button')
const chip = (name: string) => within(screen.getByRole('group', { name: 'cook.pickHint' })).getByRole('button', { name })
// Each thing at home as its chip has it; a * for one that's picked.
const shown = () => (screen.queryByRole('group', { name: 'cook.pickHint' }) ? chips().map((c) => `${c.getAttribute('aria-pressed') === 'true' ? '*' : ''}${c.textContent}`) : [])
const offered = () => screen.queryAllByRole('button').filter((b) => b.className.includes('border-dashed')).map((b) => b.textContent!.trim())
// Two taps in a row are a moment apart.
const aMoment = () => new Promise((ok) => setTimeout(ok, 400))
// What can be cooked, under each of the three headings.
const found = () => Object.fromEntries(screen.queryAllByRole('heading', { level: 2 }).map((h) => [h.textContent!.replace('cook.', ''), within(h.closest('section')!).getAllByRole('link').map((a) => a.textContent)]))
const recipe = (title: string) => screen.getByRole('link', { name: title }).closest('li')!
const edit = () => userEvent.click(screen.getByRole('button', { name: 'common.edit' }))
const amountOf = (name: string) => screen.getByLabelText(`cook.amountAria ${name}`) as HTMLInputElement

// Whether what can be cooked is further down than the screen shows.
let scrolledTo: (below: boolean) => void
vi.stubGlobal('IntersectionObserver', class {
  constructor(told: (entries: unknown[]) => void) {
    scrolledTo = (below) => act(() => told([{ isIntersecting: !below, boundingClientRect: { top: below ? 900 : 300 } }]))
  }
  observe() {}
  disconnect() {}
})
vi.stubGlobal('matchMedia', () => ({ matches: false }))

// An action that's under way till it's told how it went.
function pending(action: unknown) {
  let settle!: (a: { error?: string; names?: string[] } | Error) => void
  vi.mocked(action as typeof usedUpAction).mockImplementation(() => new Promise((ok, no) => {
    settle = (a) => (a instanceof Error ? no(a) : ok(a))
  }))
  return (a: { error?: string; names?: string[] } | Error = {}) => act(async () => settle(a))
}

beforeEach(() => {
  locale = 'en'
  localStorage.clear()
  vi.clearAllMocks()
  for (const roomId of [null, 'room-1', 'room-2']) looks.keep(roomId, { picked: [], shown: {} })
  for (const action of [usedUpAction, setPantryAmountAction, copyMyPantryAction]) vi.mocked(action).mockReset().mockResolvedValue({})
  vi.mocked(addTypedAction).mockReset().mockImplementation(async (_, typed) => ({ names: typedFoods(typed).map((thing) => normalizeIng(thing.name)) }))
  vi.mocked(addMissingAction).mockReset().mockImplementation(async (_, foods) => ({ added: foods.length }))
})

describe('saying what there is at home', () => {
  it('takes one tap on a food the recipes use, and shows what can be cooked with it at once', async () => {
    const saved = pending(addTypedAction)
    render(planner({}))
    expect(screen.getByText('cook.start')).toBeInTheDocument()
    // The most used first: chicken for its thighs, too.
    expect(offered().slice(0, 2)).toEqual(['Chicken', 'Eggs'])
    expect(offered()).toHaveLength(8)
    await userEvent.click(screen.getByRole('button', { name: 'Chicken' }))
    expect(addTypedAction).toHaveBeenCalledExactlyOnceWith(null, 'Chicken')
    expect(shown()).toEqual(['*Chicken'])
    expect(found()).toEqual({ ready: ['Roast chicken'], more: ['Chicken stew'] })
    await saved()
  })

  // Were the next ones to move up, a second tap in the same place would add another.
  it('leaves what it offers in its place, marked as there once it’s tapped', async () => {
    const saved = pending(addTypedAction)
    render(planner({}))
    const chicken = screen.getByRole('button', { name: 'Chicken' }), all = () => [...chicken.parentElement!.children].map((b) => b.textContent!.trim())
    const before = all()
    await userEvent.click(chicken)
    await userEvent.click(chicken)
    const after = all()
    await saved()
    expect(after).toEqual(before)
    expect(addTypedAction).toHaveBeenCalledTimes(1)
  })

  // Else it looks as if two had been tapped.
  it('doesn’t mark as there what the one that’s tapped would do for', async () => {
    const saved = pending(addTypedAction)
    render(planner({}, { book: { Wings: ['chicken wings', 'honey'], Curry: ['chicken', 'potatoes'], Soup: ['chicken breast', 'leek'] } }))
    await userEvent.click(screen.getByRole('button', { name: 'Chicken' }))
    const left = offered()
    await saved()
    expect(left).toContain('Chicken wings')
    expect(left).not.toContain('Chicken')
  })

  it('has others to show, and starts over after the last of them', async () => {
    const names = ['eggs', 'milk', 'butter', 'onion', 'carrots', 'potatoes', 'tomatoes', 'rice', 'bread', 'cheese', 'beef']
    const { unmount } = render(planner({}, { book: { All: names } }))
    const others = () => userEvent.click(screen.getByRole('button', { name: 'cook.otherIdeas' }))
    const first = offered()
    await others()
    expect([...first, ...offered()].sort()).toEqual(names.map((name) => name[0].toUpperCase() + name.slice(1)).sort())
    await others()
    expect(offered()).toEqual(first)
    unmount()
    // There are none.
    render(planner({}))
    expect(offered()).toHaveLength(8)
    render(planner({}, { book: { Omelette: ['eggs', 'milk'] } }))
    expect(offered().slice(-2).sort()).toEqual(['Eggs', 'Milk'])
    expect(screen.getAllByRole('button', { name: 'cook.otherIdeas' })).toHaveLength(1)
  })

  // What can be cooked is to be seen as well.
  it('offers fewer once there’s something, and none when there’s plenty', () => {
    const names = ['eggs', 'milk', 'butter', 'onion', 'garlic', 'carrots', 'potatoes', 'tomatoes', 'rice', 'bread', 'cheese', 'beef', 'pork', 'shrimp'], book = { All: names }
    const offers = (...there: string[]) => {
      const { unmount } = render(planner(Object.fromEntries(there.map((name) => [name, null])), { book }))
      const n = offered().length
      unmount()
      return n
    }
    expect([offers(), offers(names[0]), offers(...names.slice(0, 11)), offers(...names.slice(0, 12))]).toEqual([8, 4, 3, 0])
  })

  it('or is typed, with how much there is, or several at once', async () => {
    const saved = pending(addTypedAction)
    render(planner({}))
    await userEvent.type(field(), 'Chicken 500 g, 6 eggs, milk{Enter}')
    expect(field()).toHaveValue('')
    expect(addTypedAction).toHaveBeenCalledExactlyOnceWith(null, 'Chicken 500 g, 6 eggs, milk')
    expect(shown()).toEqual(['*Chicken500 g', '*Eggs6', '*Milk'])
    await saved()
  })

  // Which food a name typed is, and whether it's one or two, only the server knows.
  it('looks for recipes till the server has said what it is', async () => {
    const saved = pending(addTypedAction), book = { Chilli: ['minced beef', 'kidney beans'], Toast: ['bread', 'butter'] }
    const { rerender } = render(planner({ rice: null }, { book }))
    await userEvent.type(field(), 'ground beef{Enter}')
    expect(shown()).toEqual(['*Ground beef', 'Rice'])
    expect(screen.getByText('cook.looking')).toBeInTheDocument()
    expect(screen.queryByText('cook.nothing')).toBeNull()
    await saved({ names: ['ground beef'] })
    rerender(planner({ rice: null, 'ground beef': null }, { book }))
    expect(screen.queryByText('cook.looking')).toBeNull()
    expect(found()).toEqual({ almost: ['Chilli'] })
  })

  it('picks what the server says it’s there as, where that isn’t how it looked', async () => {
    const saved = pending(addTypedAction), book = { 虾仁滑蛋: ['虾仁', '鸡蛋'], 番茄汤: ['番茄'] }
    const { rerender } = render(planner({}, { book }))
    await userEvent.type(field(), '冷冻 虾仁{Enter}')
    expect(shown().sort()).toEqual(['*冷冻', '*虾仁'])
    await saved({ names: ['冷冻 虾仁'] })
    rerender(planner({ '冷冻 虾仁': null, 番茄: null }, { book }))
    expect(shown().sort()).toEqual(['*虾仁', '番茄'])
    expect(found()).toEqual({ almost: ['虾仁滑蛋'] })
  })

  it('takes a list pasted on several lines for several', async () => {
    render(planner({}))
    await userEvent.type(field(), 'rice')
    await userEvent.click(field())
    await userEvent.paste(', eggs\n  2 l milk\r\n\nbutter\n')
    expect(field()).toHaveValue('rice, eggs, 2 l milk, butter')
    const saved = pending(addTypedAction)
    await userEvent.type(field(), '{Enter}')
    expect(shown()).toEqual(['*Butter', '*Eggs', '*Milk2 l', '*Rice'])
    await saved()
    // On one line it's pasted as ever.
    await userEvent.click(field())
    await userEvent.paste(' bread ')
    expect(field()).toHaveValue(' bread ')
  })

  it('offers what goes with what’s typed, to be taken in its place', async () => {
    render(planner({}))
    await userEvent.type(field(), 'milk, 2 pot')
    expect(offered()).toEqual(['Potatoes'])
    await userEvent.click(screen.getByRole('button', { name: 'Potatoes' }))
    expect(addTypedAction).toHaveBeenCalledExactlyOnceWith(null, 'milk, 2 Potatoes')
    expect(field()).toHaveValue('')
    // "ion" isn't looking for onions.
    await userEvent.type(field(), 'ion')
    expect(offered()).toEqual([])
  })

  // Those to start with are back in its place.
  it('takes a tap that hits twice for one, where that changes what’s under it', async () => {
    render(planner({}))
    await userEvent.type(field(), 'pot')
    await userEvent.click(screen.getByRole('button', { name: 'Potatoes' }))
    const [next, after] = offered()
    await userEvent.click(screen.getByRole('button', { name: next }))
    expect(addTypedAction).toHaveBeenCalledTimes(1)
    await aMoment()
    await userEvent.click(screen.getByRole('button', { name: next }))
    await userEvent.click(screen.getByRole('button', { name: after }))
    expect(vi.mocked(addTypedAction).mock.calls.map(([, typed]) => typed)).toEqual(['Potatoes', next, after])
  })

  // The letters it's typed in aren't what's looked for.
  it('goes on offering what it did till Chinese is written out', () => {
    render(planner({}, { book: { 番茄炒蛋: ['番茄', '鸡蛋'], 土豆丝: ['土豆'] } }))
    const before = offered()
    fireEvent.compositionStart(field())
    fireEvent.input(field(), { target: { value: 'fan' }, isComposing: true })
    expect(field()).toHaveValue('fan')
    expect(offered()).toEqual(before)
    fireEvent.input(field(), { target: { value: '番' }, isComposing: true })
    fireEvent.compositionEnd(field())
    expect(offered()).toEqual(['番茄'])
  })

  it('takes a tap on what it offers meanwhile, in place of those letters', async () => {
    render(planner({}, { book: { 番茄炒蛋: ['番茄', '鸡蛋'], 土豆丝: ['土豆'] } }))
    fireEvent.compositionStart(field())
    fireEvent.input(field(), { target: { value: '牛奶、fan qie' }, isComposing: true })
    const tomato = screen.getByRole('button', { name: '番茄' })
    // Pressed, the field isn't left yet: that would end them, and look for them.
    expect(fireEvent.mouseDown(tomato)).toBe(false)
    act(() => field().focus())
    field().addEventListener('blur', () => fireEvent.compositionEnd(field()), { once: true })
    fireEvent.click(tomato)
    expect(addTypedAction).toHaveBeenCalledExactlyOnceWith(null, '牛奶、番茄')
    expect(field()).toHaveValue('')
    expect(field()).not.toHaveFocus()
    await act(async () => {})
  })

  // On Android a word is in the input method's hands till there's a space after it.
  it('goes by the letters where a food has them', () => {
    render(planner({}))
    fireEvent.compositionStart(field())
    fireEvent.input(field(), { target: { value: 'pot' }, isComposing: true })
    expect(offered()).toEqual(['Potatoes'])
    fireEvent.input(field(), { target: { value: 'potx' }, isComposing: true })
    expect(offered()).toEqual(['Potatoes'])
    fireEvent.compositionEnd(field())
    expect(offered()).toEqual([])
  })

  it('picks what’s there already, noting the amount if there is one', async () => {
    const saved = pending(addTypedAction)
    render(planner({ eggs: '3', milk: null }))
    await userEvent.type(field(), 'EGGS{Enter}')
    expect(shown()).toEqual(['*Eggs3', 'Milk'])
    expect(addTypedAction).not.toHaveBeenCalled()
    await userEvent.type(field(), 'eggs 6{Enter}')
    expect(shown()).toEqual(['*Eggs6', 'Milk'])
    expect(addTypedAction).toHaveBeenCalledExactlyOnceWith(null, 'eggs 6')
    await saved()
  })

  it('puts back what couldn’t be saved, to try again, but not over the next one', async () => {
    let failed = pending(addTypedAction)
    render(planner({}))
    await userEvent.type(field(), 'milk 1 l{Enter}')
    await failed(new Error('no signal'))
    expect(field()).toHaveValue('milk 1 l')
    expect(shown()).toEqual([])
    expect(toast.error).toHaveBeenCalledWith('cook.saveFailed')

    failed = pending(addTypedAction)
    await userEvent.type(field(), '{Enter}')
    await userEvent.type(field(), 'ri')
    await failed(new Error('no signal'))
    expect(field()).toHaveValue('ri')
  })

  it('does nothing with nothing typed, or only an amount', async () => {
    render(planner({}))
    await userEvent.click(screen.getByRole('button', { name: 'common.add' }))
    await userEvent.type(field(), '500 g{Enter}')
    expect(addTypedAction).not.toHaveBeenCalled()
    expect(field()).toHaveValue('500 g')
  })

  it('is the room’s in a room', async () => {
    render(planner({ eggs: '3' }, { roomId: 'room-1' }))
    expect(screen.getByText('cook.roomIngredients')).toBeInTheDocument()
    await userEvent.type(field(), 'butter{Enter}')
    expect(addTypedAction).toHaveBeenCalledWith('room-1', 'butter')
    await edit()
    await userEvent.type(amountOf('Eggs'), ' left{Enter}')
    expect(setPantryAmountAction).toHaveBeenCalledWith('room-1', 'eggs', '3 left')
    await userEvent.click(screen.getByRole('button', { name: 'cook.removeAria Eggs' }))
    expect(usedUpAction).toHaveBeenCalledWith('room-1', ['eggs'])
  })
})

describe('picking something', () => {
  const have = { 'chicken thighs': '500 g', eggs: null, butter: null, milk: null }

  it('leaves only the recipes that use it, till it’s let go or all are asked for', async () => {
    render(planner(have))
    expect(found()).toEqual({ ready: ['Omelette', 'Pancakes', 'Roast chicken'], more: ['Chicken stew'] })
    await userEvent.click(chip('Milk'))
    expect(shown()).toEqual(['Butter', 'Chicken thighs500 g', 'Eggs', '*Milk'])
    expect(found()).toEqual({ ready: ['Pancakes'] })
    await userEvent.click(chip('Butter'))
    expect(screen.getByText('cook.using Butter, Milk')).toBeInTheDocument()
    expect(found()).toEqual({ ready: ['Omelette', 'Pancakes'] })
    await userEvent.click(chip('Milk'))
    expect(found()).toEqual({ ready: ['Omelette'] })
    await userEvent.click(screen.getByRole('button', { name: 'cook.showAll' }))
    expect(shown().join()).not.toContain('*')
    expect(found().ready).toHaveLength(3)
  })

  // On a phone, a tap on something seemed to do nothing: the recipes were off the screen.
  it('says how many recipes there are where they’re further down than the screen shows, and leads there', async () => {
    const to = vi.fn()
    Element.prototype.scrollIntoView = to
    render(planner(have))
    const see = () => screen.queryByRole('button', { name: /^cook\.seeMatches/ })
    expect(see()).toBeNull()
    scrolledTo(true)
    expect(see()).toHaveTextContent('cook.seeMatches 4')
    await userEvent.click(chip('Milk'))
    expect(see()).toHaveTextContent('cook.seeMatches 1')
    await userEvent.click(see()!)
    expect(to).toHaveBeenCalledExactlyOnceWith({ behavior: 'smooth' })
    expect(document.activeElement).toContainElement(screen.getByRole('link', { name: 'Pancakes' }))
    scrolledTo(false)
    expect(see()).toBeNull()
  })

  it('says so when no recipe uses it', async () => {
    render(planner({ durian: null, eggs: null }))
    await userEvent.click(chip('Durian'))
    expect(screen.getByText('cook.nothing')).toBeInTheDocument()
    expect(found()).toEqual({})
  })

  it('takes one thing for one, whatever names it’s there under', async () => {
    render(planner({ 番茄: '2个', 西红柿: null }, { book: { 番茄炒蛋: ['西红柿', '鸡蛋'] } }))
    expect(shown()).toEqual(['番茄2个'])
    await userEvent.click(chip('番茄 2个'.replace(' ', '')))
    expect(shown()).toEqual(['*番茄2个'])
    expect(found()).toEqual({ almost: ['番茄炒蛋'] })
  })

  // Back from a recipe it's still as it was; in another room it's another list.
  it('is kept for a look at a recipe', async () => {
    const first = render(planner(have, { roomId: 'room-1' }))
    await userEvent.click(chip('Milk'))
    first.unmount()
    const again = render(planner(have, { roomId: 'room-1' }))
    expect(shown()).toContain('*Milk')
    again.unmount()
    render(planner(have, { roomId: 'room-2' }))
    expect(shown().join()).not.toContain('*')
  })
})

describe('what can be cooked', () => {
  it('says what a recipe uses, what it still wants, and its seasonings', () => {
    render(planner({ chicken: null, potatoes: null, onions: null }))
    expect(within(recipe('Chicken stew')).getByText('cook.uses chicken thighs, potatoes, onion')).toBeInTheDocument()
    expect(within(recipe('Chicken stew')).getByText('carrots')).toBeInTheDocument()
    expect(within(recipe('Chicken stew')).getByText('chicken stock')).toBeInTheDocument()
    expect(within(recipe('Chicken stew')).getByText('cook.seasonings bay leaves')).toBeInTheDocument()
    expect(within(recipe('Roast chicken')).queryByText('cook.stillNeed')).toBeNull()
  })

  it('puts what it still wants on the shopping list, the room’s for a room’s recipe', async () => {
    let done!: (answer: { added: number }) => void
    vi.mocked(addMissingAction).mockImplementation(() => new Promise((ok) => { done = ok }))
    render(planner({ chicken: null, potatoes: null, onions: null }, { roomId: 'room-1' }))
    const button = within(recipe('Chicken stew')).getByRole('button', { name: 'cook.toListAria Chicken stew' })
    await userEvent.click(button)
    expect(addMissingAction).toHaveBeenCalledExactlyOnceWith('Chicken stew', ['carrot', 'stock~chicken'])
    expect(button).toBeDisabled()
    await act(async () => done({ added: 2 }))
    expect(toast.success).toHaveBeenCalledExactlyOnceWith('detail.addedToList')
    expect(keepForOffline).toHaveBeenCalledWith('/rooms/room-1/shopping-list')
  })

  // The page is told what's on it: it's no less on it on coming back from a recipe.
  it('says it’s on the list where all of it is, and puts there what isn’t', async () => {
    const have = { chicken: null, potatoes: null, onions: null }, listed = { 'Chicken stew': ['carrot', 'stock~chicken'], 'Roast chicken': ['garlic'] }
    const { rerender } = render(planner(have, { listed }))
    expect(within(recipe('Chicken stew')).getByRole('button', { name: 'cook.onList' })).toBeDisabled()
    // What goes missing after that isn't on it.
    rerender(planner({ chicken: null, onions: null }, { listed }))
    await userEvent.click(within(recipe('Chicken stew')).getByRole('button', { name: 'cook.toListAria Chicken stew' }))
    expect(addMissingAction).toHaveBeenCalledExactlyOnceWith('Chicken stew', ['potato'])
    // Some of it bought: the rest is on the list still.
    rerender(planner({ chicken: null, onions: null, potatoes: null, carrots: null }, { listed }))
    expect(within(recipe('Chicken stew')).getByRole('button', { name: 'cook.onList' })).toBeDisabled()
  })

  it('says when someone else has put it all there meanwhile', async () => {
    vi.mocked(addMissingAction).mockResolvedValue({ added: 0 })
    render(planner({ chicken: null, potatoes: null, onions: null }))
    await userEvent.click(screen.getByRole('button', { name: 'cook.toListAria Chicken stew' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('cook.onListAlready'))
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('can try again if that couldn’t be done', async () => {
    vi.mocked(addMissingAction).mockResolvedValue({ error: 'gone' })
    render(planner({ chicken: null, potatoes: null, onions: null }))
    await userEvent.click(screen.getByRole('button', { name: 'cook.toListAria Chicken stew' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('gone'))
    expect(screen.getByRole('button', { name: 'cook.toListAria Chicken stew' })).toBeEnabled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('shows the first few, and more of them when asked, still there on coming back', async () => {
    const book = Object.fromEntries(Array.from({ length: 35 }, (_, i) => [`Egg dish ${String(i).padStart(2, '0')}`, ['eggs']]))
    const { unmount } = render(planner({ eggs: null }, { book }))
    expect(found().ready).toHaveLength(10)
    await userEvent.click(screen.getByRole('button', { name: 'cook.showMore 20' }))
    expect(found().ready).toHaveLength(30)
    unmount()
    render(planner({ eggs: null }, { book }))
    await userEvent.click(screen.getByRole('button', { name: 'cook.showMore 5' }))
    expect(found().ready).toHaveLength(35)
    // Picking starts from the first few again.
    await userEvent.click(chip('Eggs'))
    expect(found().ready).toHaveLength(10)
  })

  it('leads to adding a recipe where there are none', () => {
    render(planner({ eggs: null }, { book: {}, roomId: 'room-1' }))
    expect(screen.getByText('cook.noRecipes')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'lib.addRecipe' })).toHaveAttribute('href', '/recipes/new?room=room-1')
  })

  it('says so where there are some, but none says what goes in it', () => {
    render(planner({ eggs: null }, { book: { Soup: [], Cake: [] } }))
    expect(screen.getByText('cook.noIngredients')).toBeInTheDocument()
    expect(screen.queryByText('cook.noRecipes')).toBeNull()
  })

  // Drawn by the server and by the browser, it must come out the same whatever
  // language either machine is set to.
  it('is in the order of the page’s language, as is what’s at home', () => {
    const book = { 酱油炒蛋: ['鸡蛋'], 米汤: ['米'], 白菜汤: ['白菜'] }, have = { 鸡蛋: null, 米: null, 白菜: null }
    const { unmount } = render(planner(have, { book }))
    const inEnglish = [found().ready, shown()]
    unmount()
    locale = 'zh'
    render(planner(have, { book }))
    expect([found().ready, shown()]).toEqual([['白菜汤', '酱油炒蛋', '米汤'], ['白菜', '鸡蛋', '米']])
    expect(inEnglish).toEqual([['白菜汤', '酱油炒蛋', '米汤'], ['白菜', '鸡蛋', '米']])
  })
})

describe('changing what’s there', () => {
  it('has each thing with its amount, to be changed or taken off', async () => {
    const saved = pending(usedUpAction)
    render(planner({ eggs: '3', 'crème fraîche': null }))
    await edit()
    expect(amountOf('Eggs')).toHaveValue('3')
    expect(amountOf('Crème fraîche')).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'cook.removeAria Eggs' }))
    expect(usedUpAction).toHaveBeenCalledExactlyOnceWith(null, ['eggs'])
    expect(screen.queryByLabelText('cook.amountAria Eggs')).toBeNull()
    await saved()
  })

  it('ends when it’s said to, or when there’s nothing left', async () => {
    const { rerender } = render(planner({ eggs: '3' }))
    await edit()
    await userEvent.click(screen.getByRole('button', { name: 'cook.editDone' }))
    expect(shown()).toEqual(['Eggs3'])
    await edit()
    rerender(planner({}))
    expect(screen.queryByRole('button', { name: 'cook.editDone' })).toBeNull()
    expect(screen.getByText('cook.start')).toBeInTheDocument()
    // The next thing there isn't there to be changed.
    rerender(planner({ milk: null }))
    expect(shown()).toEqual(['Milk'])
  })

  // The next one is in its place then.
  it('takes one off with a tap that hits twice', async () => {
    render(planner({ eggs: '3', milk: null, rice: null }))
    await edit()
    const cross = (name: string) => screen.getByRole('button', { name: `cook.removeAria ${name}` })
    await userEvent.click(cross('Eggs'))
    await userEvent.click(cross('Milk'))
    expect(vi.mocked(usedUpAction).mock.calls).toEqual([[null, ['eggs']]])
    await aMoment()
    await userEvent.click(cross('Milk'))
    expect(usedUpAction).toHaveBeenLastCalledWith(null, ['milk'])
  })

  // It used to keep what it had on opening: what someone else bought showed only
  // on loading the page again.
  it('follows what the others in the room change', () => {
    const { rerender } = render(planner({ eggs: '3' }, { roomId: 'room-1' }))
    rerender(planner({ eggs: '1', milk: null }, { roomId: 'room-1' }))
    expect(shown()).toEqual(['Eggs1', 'Milk'])
    rerender(planner({ milk: null }, { roomId: 'room-1' }))
    expect(shown()).toEqual(['Milk'])
  })

  it('leaves an amount being typed alone meanwhile', async () => {
    const { rerender } = render(planner({ eggs: '3' }, { roomId: 'room-1' }))
    await edit()
    await userEvent.clear(amountOf('Eggs'))
    await userEvent.type(amountOf('Eggs'), 'two')
    rerender(planner({ eggs: '1' }, { roomId: 'room-1' }))
    expect(amountOf('Eggs')).toHaveValue('two')
    await userEvent.tab()
    expect(setPantryAmountAction).toHaveBeenCalledExactlyOnceWith('room-1', 'eggs', 'two')
  })

  it('saves no amount that wasn’t changed', async () => {
    render(planner({ eggs: '3' }))
    await edit()
    await userEvent.click(amountOf('Eggs'))
    await userEvent.tab()
    await userEvent.type(amountOf('Eggs'), ' ')
    await userEvent.tab()
    expect(setPantryAmountAction).not.toHaveBeenCalled()
    expect(amountOf('Eggs')).toHaveValue('3')
  })

  it('keeps an amount that couldn’t be saved, to try again', async () => {
    vi.mocked(setPantryAmountAction).mockRejectedValue(new Error('no signal'))
    render(planner({ eggs: '3' }))
    await edit()
    await userEvent.clear(amountOf('Eggs'))
    await userEvent.type(amountOf('Eggs'), 'two{Enter}')
    await waitFor(() => expect(amountOf('Eggs')).toHaveValue('two'))
    vi.mocked(setPantryAmountAction).mockClear().mockResolvedValue({})
    await userEvent.type(amountOf('Eggs'), '{Enter}')
    expect(setPantryAmountAction).toHaveBeenCalledWith(null, 'eggs', 'two')
  })
})

describe('putting your own in with the room’s', () => {
  const mine = { tea: null, 鸡蛋: '3', rice: '2 kg' }
  const offer = () => screen.queryByText(/^cook\.bringMine /)

  // 鸡蛋 are eggs, which the room has.
  it('offers what the room doesn’t have yet, and does so at once', async () => {
    const saved = pending(copyMyPantryAction)
    render(planner({ eggs: '6' }, { roomId: 'room-1', mine }))
    expect(offer()).toHaveTextContent('cook.bringMine 2 Rice, Tea')
    await userEvent.click(screen.getByRole('button', { name: 'cook.bringMineYes' }))
    expect(copyMyPantryAction).toHaveBeenCalledExactlyOnceWith('room-1')
    expect(shown()).toEqual(['Eggs6', 'Rice2 kg', 'Tea'])
    expect(offer()).toBeNull()
    await saved()
  })

  it('asks once in each room', async () => {
    const { unmount } = render(planner({}, { roomId: 'room-1', mine }))
    await userEvent.click(screen.getByRole('button', { name: 'cook.bringMineNo' }))
    expect(offer()).toBeNull()
    unmount()
    const again = render(planner({}, { roomId: 'room-1', mine }))
    expect(offer()).toBeNull()
    again.unmount()
    render(planner({}, { roomId: 'room-2', mine }))
    expect(offer()).not.toBeNull()
    expect(copyMyPantryAction).not.toHaveBeenCalled()
  })

  it('offers it again when it couldn’t', async () => {
    vi.mocked(copyMyPantryAction).mockRejectedValue(new Error('no signal'))
    render(planner({}, { roomId: 'room-1', mine }))
    await userEvent.click(screen.getByRole('button', { name: 'cook.bringMineYes' }))
    await waitFor(() => expect(offer()).not.toBeNull())
    expect(shown()).toEqual([])
    expect(toast.error).toHaveBeenCalledWith('cook.saveFailed')
  })

  it('has nothing to offer when it’s all there, or outside a room', () => {
    const { unmount } = render(planner({ tea: null, eggs: null, rice: null }, { roomId: 'room-1', mine }))
    expect(offer()).toBeNull()
    unmount()
    render(planner({ tea: null }))
    expect(offer()).toBeNull()
  })
})
