import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CookPlanner } from '@/components/cook-planner'
import { copyMyPantryAction, setPantryAmountAction, setPantryItemAction } from '@/app/cook/actions'
import { toast } from 'sonner'

vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(' ')}` : k),
  useLocale: () => locale,
}))
let locale: 'en' | 'zh' = 'en'
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/app/cook/actions', () => ({ setPantryItemAction: vi.fn(), setPantryAmountAction: vi.fn(), copyMyPantryAction: vi.fn() }))

const recipes = [{ id: 'r1', title: 'Omelette', room_id: null, ingredients: ['Eggs', 'butter'] }]
const planner = (atHome: Record<string, string | null>, more: Partial<Parameters<typeof CookPlanner>[0]> = {}) => (
  <CookPlanner recipes={recipes} universe={['Eggs', 'butter']} atHome={Object.entries(atHome).map(([name, amount]) => ({ name, amount }))} {...more} />
)
// Each thing at home, with its amount: ["Eggs 3", "Salt"].
const shown = () => screen.queryAllByLabelText(/^cook\.amountAria /).map((field) =>
  `${field.getAttribute('aria-label')!.replace('cook.amountAria ', '')} ${(field as HTMLInputElement).value}`.trim())
const amountOf = (name: string) => screen.getByLabelText(`cook.amountAria ${name}`)
const nameField = () => screen.getByPlaceholderText('cook.addPlaceholder')
const newAmount = () => screen.getAllByPlaceholderText('cook.amountPlaceholder')[0]

// An action that's under way till it's told how it went.
function pending(action: unknown) {
  let settle!: (a: { error?: string } | Error) => void
  vi.mocked(action as typeof setPantryItemAction).mockImplementation(() => new Promise((ok, no) => {
    settle = (a) => (a instanceof Error ? no(a) : ok(a))
  }))
  return (a: { error?: string } | Error = {}) => act(async () => settle(a))
}

beforeEach(() => {
  locale = 'en'
  localStorage.clear()
  vi.clearAllMocks()
  for (const action of [setPantryItemAction, setPantryAmountAction, copyMyPantryAction]) vi.mocked(action).mockReset().mockResolvedValue({})
})

describe('what there is at home', () => {
  it('shows something new at once, and matches the recipes to it', async () => {
    const saved = pending(setPantryItemAction)
    render(planner({ butter: null }))
    expect(screen.getByText('cook.readyEmpty')).toBeInTheDocument()
    await userEvent.type(nameField(), ' eggs {Enter}')
    expect(shown()).toEqual(['butter', 'Eggs'])
    expect(nameField()).toHaveValue('')
    expect(setPantryItemAction).toHaveBeenCalledWith(null, 'eggs', true)
    expect(screen.queryByText('cook.readyEmpty')).toBeNull()
    await saved()
  })

  // Kept in small letters, and spelt as no recipe of theirs does.
  it('gives each word a capital, and only words', () => {
    render(planner({ 'baker’s yeast': null, "confectioner's sugar": null, 'crème fraîche': null, jalapeños: null, 'half-and-half': null, '2% milk': null, 鸡蛋: null }))
    expect(shown().sort()).toEqual(['2% Milk', 'Baker’s Yeast', "Confectioner's Sugar", 'Crème Fraîche', 'Half-And-Half', 'Jalapeños', '鸡蛋'])
  })

  it('is the room’s in a room', async () => {
    render(planner({ eggs: '3' }, { roomId: 'room-1' }))
    expect(screen.getByText('cook.roomIngredients')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^butter$/ }))
    expect(setPantryItemAction).toHaveBeenCalledWith('room-1', 'butter', true)
    await userEvent.type(amountOf('Eggs'), ' left{Enter}')
    expect(setPantryAmountAction).toHaveBeenCalledWith('room-1', 'eggs', '3 left')
    // Last, as it's gone from the page from here on.
    await userEvent.click(screen.getByRole('button', { name: 'cook.removeAria Eggs' }))
    expect(setPantryItemAction).toHaveBeenCalledWith('room-1', 'eggs', false)
  })

  // It used to keep what it had on opening: what someone else bought showed only
  // on loading the page again.
  it('follows what the others in the room change', () => {
    const { rerender } = render(planner({ eggs: '3' }, { roomId: 'room-1' }))
    rerender(planner({ eggs: '1', milk: null }, { roomId: 'room-1' }))
    expect(shown()).toEqual(['Eggs 1', 'Milk'])
    rerender(planner({ milk: null }, { roomId: 'room-1' }))
    expect(shown()).toEqual(['Milk'])
  })

  it('leaves an amount being typed alone meanwhile', async () => {
    const { rerender } = render(planner({ eggs: '3' }, { roomId: 'room-1' }))
    await userEvent.clear(amountOf('Eggs'))
    await userEvent.type(amountOf('Eggs'), 'two')
    rerender(planner({ eggs: '1' }, { roomId: 'room-1' }))
    expect(shown()).toEqual(['Eggs two'])
    await userEvent.tab()
    expect(setPantryAmountAction).toHaveBeenCalledExactlyOnceWith('room-1', 'eggs', 'two')
  })

  it('saves no amount that wasn’t changed', async () => {
    render(planner({ eggs: '3' }))
    await userEvent.click(amountOf('Eggs'))
    await userEvent.tab()
    await userEvent.type(amountOf('Eggs'), ' ')
    await userEvent.tab()
    expect(setPantryAmountAction).not.toHaveBeenCalled()
    expect(shown()).toEqual(['Eggs 3'])
  })

  it('adds something with its amount, or gives that to what’s there', async () => {
    render(planner({ eggs: '3' }))
    await userEvent.type(newAmount(), '6')
    await userEvent.type(nameField(), 'Eggs')
    await userEvent.click(screen.getByRole('button', { name: 'common.add' }))
    expect(setPantryAmountAction).toHaveBeenCalledExactlyOnceWith(null, 'eggs', '6')
    // Without an amount there's nothing to change.
    await userEvent.type(nameField(), 'eggs{Enter}')
    expect(setPantryItemAction).not.toHaveBeenCalled()
  })

  it('puts back what couldn’t be saved, to try again', async () => {
    vi.mocked(setPantryAmountAction).mockRejectedValue(new Error('no signal'))
    render(planner({ eggs: '3' }))
    await userEvent.type(newAmount(), '1 l')
    await userEvent.type(nameField(), 'milk{Enter}')
    await waitFor(() => expect(nameField()).toHaveValue('milk'))
    expect(newAmount()).toHaveValue('1 l')
    await waitFor(() => expect(shown()).toEqual(['Eggs 3']))
    expect(toast.error).toHaveBeenCalledWith('cook.saveFailed')

    await userEvent.clear(amountOf('Eggs'))
    await userEvent.type(amountOf('Eggs'), 'two{Enter}')
    await waitFor(() => expect(shown()).toEqual(['Eggs two']))
    vi.mocked(setPantryAmountAction).mockClear().mockResolvedValue({})
    await userEvent.type(amountOf('Eggs'), '{Enter}')
    expect(setPantryAmountAction).toHaveBeenCalledWith(null, 'eggs', 'two')
  })

  it('but not over the next one being typed', async () => {
    const saved = pending(setPantryAmountAction)
    render(planner({}))
    await userEvent.type(newAmount(), '1 l')
    await userEvent.type(nameField(), 'milk{Enter}')
    await userEvent.type(nameField(), 'ri')
    await saved(new Error('no signal'))
    expect(nameField()).toHaveValue('ri')
    expect(newAmount()).toHaveValue('')
  })
})

describe('putting your own in with the room’s', () => {
  const mine = [{ name: 'tea', amount: null }, { name: 'eggs', amount: '3' }, { name: 'rice', amount: '2 kg' }]
  const offer = () => screen.queryByText(/^cook\.bringMine /)

  it('offers what the room doesn’t have yet, and does so at once', async () => {
    const saved = pending(copyMyPantryAction)
    render(planner({ eggs: '6' }, { roomId: 'room-1', mine }))
    expect(offer()).toHaveTextContent('cook.bringMine 2 Ricecommon.commaTea')
    await userEvent.click(screen.getByRole('button', { name: 'cook.bringMineYes' }))
    expect(copyMyPantryAction).toHaveBeenCalledExactlyOnceWith('room-1')
    expect(shown()).toEqual(['Eggs 6', 'Rice 2 kg', 'Tea'])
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

// Drawn by the server and by the browser, it must come out the same whatever
// language either machine is set to.
it('is in the order of the page’s language', () => {
  const things = { 酱油: null, 米: null, 白菜: null }
  const { unmount } = render(planner(things))
  const inEnglish = shown()
  unmount()
  locale = 'zh'
  render(planner(things))
  expect(shown()).toEqual(['白菜', '酱油', '米'])
  expect(inEnglish).toEqual(['白菜', '酱油', '米'].sort((a, b) => a.localeCompare(b, 'en')))
})

it('says what a recipe still needs', () => {
  render(planner({ eggs: null }))
  const almost = screen.getByRole('link', { name: /Omelette/ })
  expect(within(almost).getByText('butter')).toBeInTheDocument()
  expect(within(almost).queryByText('Eggs')).toBeNull()
})
