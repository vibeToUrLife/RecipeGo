import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { atHomeOf } from '@/lib/data/pantry'
import { getRecipe, getSharedRecipe } from '@/lib/data/recipes'
import { RecipeDetail } from '@/components/recipe-detail'
import { SharedRecipe } from '@/components/shared-recipe'

vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn(), getSharedRecipe: vi.fn() }))
vi.mock('@/lib/data/pantry', () => ({ atHomeOf: vi.fn() }))
vi.mock('@/components/app-nav', () => ({ AppNav: () => null }))
vi.mock('@/components/recipe-detail', () => ({ RecipeDetail: () => null }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (key: string) => key }))
import RecipePage from '../page'

const recipe = { id: 'r1', room_id: null, title: 'Laksa' } as Awaited<ReturnType<typeof getRecipe>>
const shared = { name: 'Laksa', servings: 2, ingredients: [], instructions: [], sourceUrl: '' }

// What the page shows under the nav.
async function shown() {
  const page = (await RecipePage({ params: Promise.resolve({ id: 'r1' }) })) as ReactElement<{ children: ReactElement<{ children: ReactNode }>[] }>
  return page.props.children[1].props.children as ReactElement
}

describe('RecipePage', () => {
  beforeEach(() => {
    vi.mocked(getRecipe).mockReset().mockResolvedValue(null)
    vi.mocked(getSharedRecipe).mockReset().mockResolvedValue(null)
  })

  it('shows your own recipe, asking no further', async () => {
    const atHome = new Map([['laksa paste', []]])
    vi.mocked(getRecipe).mockResolvedValue(recipe)
    vi.mocked(atHomeOf).mockResolvedValue(atHome)
    const view = await shown()
    expect(view.type).toBe(RecipeDetail)
    expect(view.props).toEqual({ recipe, atHome })
    expect(atHomeOf).toHaveBeenCalledExactlyOnceWith(recipe)
    expect(getSharedRecipe).not.toHaveBeenCalled()
  })

  it('shows someone else’s to who has the link, to read and take a copy of', async () => {
    vi.mocked(getSharedRecipe).mockResolvedValue(shared)
    const view = await shown()
    expect(view.type).toBe(SharedRecipe)
    expect(getSharedRecipe).toHaveBeenCalledWith('r1')
    expect(view.props).toEqual({ id: 'r1', recipe: shared })
  })

  it('says it isn’t there when there’s neither', async () => {
    await expect(shown()).rejects.toThrow('404')
  })
})
