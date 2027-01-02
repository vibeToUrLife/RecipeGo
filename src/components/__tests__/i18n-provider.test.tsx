import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider, useT } from '@/components/i18n-provider'
import { RecipeViewDialog } from '@/components/recipe-view-dialog'
import type { MealPlanEntryView } from '@/lib/db-types'
import { getPlannedRecipe } from '@/lib/plan/planned-recipe'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), unstable_rethrow: () => {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/plan/planned-recipe', () => ({ getPlannedRecipe: vi.fn() }))
vi.mock('@/app/shopping-list/actions', () => ({ addToListAction: vi.fn() }))

beforeEach(() => vi.clearAllMocks())

describe('useT', () => {
  it('is the same function for as long as the language is', () => {
    const seen = new Set<unknown>()
    function Page() {
      const t = useT()
      seen.add(t)
      return <p>{t('common.save')}</p>
    }
    const { rerender } = render(<I18nProvider locale="en"><Page /></I18nProvider>)
    rerender(<I18nProvider locale="en"><Page /></I18nProvider>)
    expect(seen.size).toBe(1)
    rerender(<I18nProvider locale="zh"><Page /></I18nProvider>)
    expect(seen.size).toBe(2)
    expect(screen.getByText('保存')).toBeInTheDocument()
  })

  // Tapping a planned meal showed its recipe, and asked for it again after every
  // answer, some 40 times a second, for as long as it stayed open.
  it('has a planned meal’s recipe asked for once', async () => {
    vi.mocked(getPlannedRecipe).mockImplementation(async () => null)
    const meal = { id: 'm1', recipe_id: 'r1', recipe_title: 'Soup', servings: 2, plan_date: '2026-07-01', meal_slot: 'dinner' } as MealPlanEntryView
    const nothing = () => {}
    render(
      <I18nProvider locale="en">
        <RecipeViewDialog meal={meal} onToggleEaten={nothing} onEdit={nothing} onAddAnother={nothing} onRemove={nothing} onClose={nothing} />
      </I18nProvider>,
    )
    for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)) })
    expect(getPlannedRecipe).toHaveBeenCalledTimes(1)
  })
})
