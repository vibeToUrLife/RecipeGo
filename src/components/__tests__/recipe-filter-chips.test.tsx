import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'
import { NO_FILTER, type RecipeFilter } from '@/lib/recipe/filter'
import type { LibraryRecipe } from '@/lib/db-types'
import { aRecipe } from '@/lib/__tests__/a-recipe'

vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

const onChange = vi.fn()
const chips = (recipes: LibraryRecipe[], filter: Partial<RecipeFilter> = {}, more: { heart?: boolean; disabled?: boolean } = {}) => {
  onChange.mockClear()
  return render(<RecipeFilterChips recipes={recipes} filter={{ ...NO_FILTER, ...filter }} onChange={onChange} {...more} />)
}
const names = () => screen.queryAllByRole('button').map((b) => b.textContent!.trim())
const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const soup = aRecipe({ kind: 'soup', cook_minutes: 20 })
const stew = aRecipe({ kind: 'meat', cook_minutes: 120 })

describe('RecipeFilterChips', () => {
  it('offers what these recipes have', () => {
    chips([soup, stew])
    expect(names()).toEqual(['filter.quick', 'kind.meat', 'kind.soup'])
  })

  it('is nothing at all where there’s nothing to choose by', () => {
    const { container } = chips([stew, { ...stew, id: 'r2' }])
    expect(container).toBeEmptyDOMElement()
  })

  it('offers the favourites once there are any, or from the start where that’s asked', () => {
    const some = chips([{ ...stew, favourite: true }])
    expect(names()).toEqual(['filter.favourites'])
    some.unmount()
    chips([stew], {}, { heart: true })
    expect(names()).toEqual(['filter.favourites'])
  })

  it('still has what was chosen when no recipe is like that any more, to take it off again', () => {
    chips([stew], { favourite: true, quick: true, category: 'drink' })
    expect(names()).toEqual(['filter.favourites', 'filter.quick', 'kind.drink'])
    tap('kind.drink')
    expect(onChange).toHaveBeenCalledWith({ favourite: true, quick: true, category: null })
  })

  it('has one kind at a time, on top of the favourites and the quick ones', () => {
    chips([{ ...soup, favourite: true }, stew], { favourite: true, category: 'meat' })
    tap('kind.soup')
    expect(onChange).toHaveBeenLastCalledWith({ favourite: true, quick: false, category: 'soup' })
    tap('kind.meat')
    expect(onChange).toHaveBeenLastCalledWith({ favourite: true, quick: false, category: null })
    tap('filter.quick')
    expect(onChange).toHaveBeenLastCalledWith({ favourite: true, quick: true, category: 'meat' })
    tap('filter.favourites')
    expect(onChange).toHaveBeenLastCalledWith({ favourite: false, quick: false, category: 'meat' })
  })

  it('says what counts as quick, once that’s chosen', () => {
    const before = chips([soup, stew])
    expect(screen.queryByText('filter.quickHint')).toBeNull()
    before.unmount()
    chips([soup, stew], { quick: true })
    expect(screen.getByText('filter.quickHint')).toBeInTheDocument()
  })

  it('can’t be changed while it’s disabled', () => {
    chips([soup, stew], {}, { disabled: true })
    for (const chip of screen.getAllByRole('button')) expect(chip).toBeDisabled()
  })
})
