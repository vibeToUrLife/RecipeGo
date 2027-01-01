import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { RecipeLibrary } from '@/components/recipe-library'
import { EVERYTHING, keepLook } from '@/lib/recipe/last-look'
import { aRecipe } from '@/lib/__tests__/a-recipe'
import type { LibraryRecipe } from '@/lib/db-types'

vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string, vars?: Record<string, string>) => (vars?.name ? `${k}:${vars.name}` : k),
}))
vi.mock('@/components/add-samples-button', () => ({ AddSamplesButton: () => <button>samples</button> }))
// The title, then the card's hint in brackets when it has one, and a * where
// the list has only favourites.
vi.mock('@/components/recipe-card', () => ({
  RecipeCard: ({ recipe, hint, onlyFavourites }: { recipe: LibraryRecipe; hint?: string; onlyFavourites?: boolean }) => (
    <p>{recipe.title}{hint && ` (${hint})`}{onlyFavourites && '*'}</p>
  ),
}))

const recipes = [
  aRecipe({ id: 'r1', title: 'Roast Chicken', ingredient_names: ['chicken', 'lemon'], kind: 'meat', cook_minutes: 90 }),
  aRecipe({ id: 'r2', title: 'Lemon Soup', ingredient_names: ['lemon', 'Chicken stock'], kind: 'soup', cook_minutes: 25, favourite: true }),
  aRecipe({ id: 'r3', title: 'Steamed Rice', ingredient_names: ['rice'], kind: 'staple', cook_minutes: 20 }),
]
const search = (q: string) => fireEvent.change(screen.getByPlaceholderText('home.searchPlaceholder'), { target: { value: q } })
const shown = () => screen.queryAllByText(/Roast|Lemon|Rice/).map((p) => p.textContent)

const toolbar = () => screen.getByPlaceholderText('home.searchPlaceholder').closest<HTMLElement>('.sticky')!

const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const box = () => screen.getByPlaceholderText<HTMLInputElement>('home.searchPlaceholder')

beforeEach(() => { for (const list of [null, 'room-1', 'room-2']) keepLook(list, EVERYTHING) })
afterEach(() => document.querySelector('body > header')?.remove())

describe('RecipeLibrary search', () => {
  it('stays pinned just under the header', () => {
    document.body.insertAdjacentHTML('afterbegin', '<header></header>')
    Object.defineProperty(document.querySelector('header'), 'offsetHeight', { value: 55 })

    render(<RecipeLibrary recipes={recipes} />)
    expect(toolbar()).not.toBeNull()
    expect(toolbar()).toHaveStyle({ top: '55px' })
  })

  it('keeps the search and its buttons to one line, so pinned it stays one row tall', () => {
    render(<RecipeLibrary recipes={recipes} />)
    expect(toolbar().firstElementChild).toHaveClass('flex')
    expect(toolbar().firstElementChild).not.toHaveClass('flex-wrap')
    expect(toolbar()).toContainElement(screen.getByText('lib.addRecipe').closest('a'))
  })

  it('still narrows the recipes by name as you type', () => {
    render(<RecipeLibrary recipes={recipes} />)
    search('soup')
    expect(shown()).toEqual(['Lemon Soup'])
  })

  it('finds a recipe by one of its ingredients, saying which', () => {
    render(<RecipeLibrary recipes={recipes} />)
    search('chicken')
    // Roast Chicken by its name, so nothing to explain; the soup by its stock.
    expect(shown()).toEqual(['Roast Chicken', 'Lemon Soup (home.usesIngredient:Chicken stock)'])
  })

  it('ignores case and the spaces around what you type', () => {
    render(<RecipeLibrary recipes={recipes} />)
    search('  RICE ')
    expect(shown()).toEqual(['Steamed Rice'])
  })
})

describe('RecipeLibrary choices', () => {
  it('narrows them by what’s chosen, and by the search as well', () => {
    render(<RecipeLibrary recipes={recipes} />)
    tap('filter.quick')
    expect(shown()).toEqual(['Lemon Soup', 'Steamed Rice'])
    search('lemon')
    expect(shown()).toEqual(['Lemon Soup'])
    tap('filter.quick')
    expect(shown()).toEqual(['Roast Chicken (home.usesIngredient:lemon)', 'Lemon Soup'])
    tap('common.clear')
    expect(box().value).toBe('')
    tap('kind.staple')
    expect(shown()).toEqual(['Steamed Rice'])
  })

  it('says how to make a favourite while there’s none, and shows all again', () => {
    render(<RecipeLibrary recipes={recipes.map((r) => ({ ...r, favourite: false }))} />)
    tap('filter.favourites')
    expect(shown()).toEqual([])
    expect(screen.getByText('fav.none')).toBeInTheDocument()
    tap('filter.all')
    expect(shown()).toHaveLength(3)
  })

  it('tells the cards when it shows nothing but favourites', () => {
    render(<RecipeLibrary recipes={recipes} />)
    tap('filter.favourites')
    expect(shown()).toEqual(['Lemon Soup*'])
  })

  it('tells a search that finds nothing from one whose finds are hidden, and then keeps it', () => {
    render(<RecipeLibrary recipes={recipes} />)
    tap('kind.meat')
    search('rice')
    expect(screen.getByText('filter.none')).toBeInTheDocument()
    tap('filter.all')
    expect(box().value).toBe('rice')
    expect(shown()).toEqual(['Steamed Rice'])
    search('beef')
    expect(screen.getByText('home.noMatch')).toBeInTheDocument()
    tap('filter.all')
    expect(box().value).toBe('')
    expect(shown()).toHaveLength(3)
  })
})

describe('RecipeLibrary gone back to', () => {
  it('is as it was left, each list by itself', () => {
    const room = render(<RecipeLibrary recipes={recipes} roomId="room-1" />)
    search('lemon')
    tap('kind.soup')
    room.unmount()

    const own = render(<RecipeLibrary recipes={recipes} />)
    expect(shown()).toHaveLength(3)
    own.unmount()
    render(<RecipeLibrary recipes={recipes} roomId="room-1" />)
    expect(box().value).toBe('lemon')
    expect(shown()).toEqual(['Lemon Soup'])
  })

  it('leads to the room’s own new recipe and cards', () => {
    const room = render(<RecipeLibrary recipes={recipes} roomId="room-1" />)
    const links = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links()).toEqual(['/rooms/room-1/spin', '/recipes/new?room=room-1'])
    room.unmount()
    render(<RecipeLibrary recipes={recipes} />)
    expect(links()).toEqual(['/spin', '/recipes/new'])
  })
})

describe('RecipeLibrary with nothing in it', () => {
  it('leads to adding the first, or has a few samples put there', () => {
    render(<RecipeLibrary recipes={[]} />)
    expect(screen.getByText('home.noRecipes')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'home.addRecipe' })).toHaveAttribute('href', '/recipes/new')
    expect(screen.getByRole('button', { name: 'samples' })).toBeInTheDocument()
  })

  // A room's others would wonder where those came from.
  it('offers no samples in a room', () => {
    render(<RecipeLibrary recipes={[]} roomId="room-1" />)
    expect(screen.getByRole('link', { name: 'home.addRecipe' })).toHaveAttribute('href', '/recipes/new?room=room-1')
    expect(screen.queryByRole('button', { name: 'samples' })).toBeNull()
  })
})
