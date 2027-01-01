import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TodayCard } from '@/components/today-card'
import { aRecipe } from '@/lib/__tests__/a-recipe'
import type { TodaysMeal } from '@/lib/data/meal-plan'
import type { MealSlot } from '@/lib/plan/week'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({
  useT: () => (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(' ')}` : k),
  useLocale: () => 'en',
}))
vi.mock('@/app/plan/actions', () => ({ addPlanEntryAction: vi.fn() }))

const recipes = [aRecipe({ id: 'r1', title: 'Porridge' }), aRecipe({ id: 'r2', title: 'Curry' })]
const meal = (id: string, slot: MealSlot, over: Partial<TodaysMeal> = {}): TodaysMeal => ({
  id, slot, servings: 2, note: null, eaten: false, hasSteps: true,
  recipe: { id: `r-${id}`, title: `Dish ${id}`, image_path: null, kind: 'soup' }, ...over,
})
const show = (now: MealSlot, meals: TodaysMeal[], props: Partial<Parameters<typeof TodayCard>[0]> = {}) =>
  render(<TodayCard date="2026-12-30" now={now} meals={meals} recipes={recipes} {...props} />)
const dishes = () => screen.queryAllByRole('listitem').map((li) => within(li).getByText(/^Dish/, { selector: ':not(.sr-only)' }).textContent)
const toCook = () => screen.queryAllByRole('link', { name: /^today.cook/ })
const toAdd = () => screen.queryAllByRole('button', { name: /^plan.addTo/ }).map((b) => b.getAttribute('aria-label'))

describe('TodayCard', () => {
  it('has each dish with its meal, and starts cooking it for as many as it’s planned for', () => {
    show('lunch', [meal('a', 'lunch', { servings: 5, note: 'less salt' }), meal('b', 'dinner')])
    expect(dishes()).toEqual(['Dish a', 'Dish b'])
    const [lunch, dinner] = screen.getAllByRole('listitem')
    expect(lunch).toHaveTextContent('plan.lunch')
    expect(lunch).toHaveTextContent('less salt')
    expect(within(lunch).getByRole('link', { name: 'today.cook Dish a' })).toHaveAttribute('href', '/recipes/r-a/cook?servings=5&meal=a')
    expect(within(dinner).getByRole('link', { name: 'today.cook Dish b' })).toHaveAttribute('href', '/recipes/r-b/cook?servings=2&meal=b')
    // Its name opens the recipe.
    expect(within(lunch).getAllByRole('link')[0]).toHaveAttribute('href', '/recipes/r-a')
  })

  it('leads to this week of the plan: your own, or the room’s', () => {
    const { rerender } = show('lunch', [])
    expect(screen.getByRole('link', { name: 'today.week' })).toHaveAttribute('href', '/plan')
    rerender(<TodayCard date="2026-12-30" now="lunch" meals={[]} recipes={recipes} roomId="room-1" />)
    expect(screen.getByRole('link', { name: 'today.week' })).toHaveAttribute('href', '/rooms/room-1/plan')
  })

  it('makes the most of the dish that’s next by the time of day: first, and on a photo of its own', () => {
    const large = () => screen.getAllByRole('listitem').filter((li) => li.classList.contains('photo-card')).map((li) => within(li).getByRole('link', { name: /^today.cook/ }).textContent)
    const meals = [meal('a', 'breakfast'), meal('b', 'lunch'), meal('c', 'dinner')]
    const { unmount } = show('lunch', meals)
    expect(large()).toEqual([expect.stringContaining('Dish b')])
    expect(dishes()).toEqual(['Dish b', 'Dish a', 'Dish c'])
    unmount()
    show('dinner', [meals[0], meals[1], meal('c', 'dinner', { eaten: true })])
    expect(large()).toEqual([])
    expect(dishes()).toEqual(['Dish a', 'Dish b', 'Dish c'])
  })

  it('has a ✓ in place of the button once a dish is eaten', () => {
    show('dinner', [meal('a', 'lunch', { eaten: true }), meal('b', 'dinner')])
    const [dinner, lunch] = screen.getAllByRole('listitem')
    expect(lunch).toHaveTextContent('plan.eaten')
    expect(dinner).not.toHaveTextContent('plan.eaten')
    expect(toCook()).toHaveLength(1)
  })

  it('only opens a recipe that doesn’t say how it’s made', () => {
    show('dinner', [meal('a', 'dinner', { hasSteps: false })])
    expect(toCook()).toHaveLength(0)
    expect(within(screen.getByRole('listitem')).getByRole('link')).toHaveAttribute('href', '/recipes/r-a')
  })

  it('offers a place for each meal still to come that has nothing', () => {
    const { unmount } = show('breakfast', [])
    expect(toAdd()).toEqual(['plan.addTo plan.today plan.breakfast', 'plan.addTo plan.today plan.lunch', 'plan.addTo plan.today plan.dinner'])
    unmount()
    show('lunch', [meal('a', 'dinner', { eaten: true })]) // breakfast is over
    expect(toAdd()).toEqual(['plan.addTo plan.today plan.lunch'])
  })

  it('picks a recipe for that meal of today', async () => {
    const { addPlanEntryAction } = await import('@/app/plan/actions')
    vi.mocked(addPlanEntryAction).mockResolvedValue({})
    show('lunch', [], { roomId: 'room-1' })
    fireEvent.click(screen.getByRole('button', { name: 'plan.addTo plan.today plan.dinner' }))
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Wed 30 Dec · plan.dinner')
    fireEvent.click(screen.getByText('Curry'))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'common.add' })) })
    expect(addPlanEntryAction).toHaveBeenCalledWith({ recipeId: 'r2', planDate: '2026-12-30', slot: 'dinner', servings: 4, roomId: 'room-1', note: null })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows what’s to be cooked next of many, and the rest on asking', () => {
    const many = [meal('a', 'breakfast', { eaten: true }), meal('b', 'lunch'), ...['c', 'd', 'e', 'f'].map((id) => meal(id, 'dinner', { eaten: id === 'c' }))]
    show('dinner', many)
    expect(dishes()).toEqual(['Dish d', 'Dish e', 'Dish f'])
    const more = screen.getByRole('button', { name: 'today.all 6' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    // What's next stays where it is, and the others are as the day has them.
    expect(dishes()).toEqual(['d', 'a', 'b', 'c', 'e', 'f'].map((id) => `Dish ${id}`))
    fireEvent.click(screen.getByRole('button', { name: 'today.fewer' }))
    expect(dishes()).toHaveLength(3)
  })

  it('goes back to what was missed, then to what’s eaten, when there’s nothing next', () => {
    const many = (eaten: string[]) => ['a', 'b', 'c', 'd'].map((id) => meal(id, 'lunch', { eaten: eaten.includes(id) }))
    const { unmount } = show('dinner', many(['a', 'c']))
    expect(dishes()).toEqual(['Dish b', 'Dish d'])
    unmount()
    show('dinner', many(['a', 'b', 'c', 'd']))
    expect(dishes()).toEqual(['Dish a', 'Dish b', 'Dish c'])
  })

  it('isn’t there for someone with no recipes, unless there’s something planned', () => {
    const { container, unmount } = show('lunch', [], { recipes: [] })
    expect(container).toBeEmptyDOMElement()
    unmount()
    show('lunch', [meal('a', 'lunch')], { recipes: [] })
    expect(dishes()).toEqual(['Dish a'])
    expect(toAdd()).toEqual([])
  })
})
