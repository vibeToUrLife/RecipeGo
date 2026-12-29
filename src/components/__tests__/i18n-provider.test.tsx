import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider, useT } from '@/components/i18n-provider'
import { RecipeViewDialog } from '@/components/recipe-view-dialog'
import { getPlannedRecipeAction } from '@/app/plan/actions'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), unstable_rethrow: () => {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/app/plan/actions', () => ({ getPlannedRecipeAction: vi.fn() }))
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
    vi.mocked(getPlannedRecipeAction).mockImplementation(async () => null)
    render(
      <I18nProvider locale="en"><RecipeViewDialog recipeId="r1" title="Soup" plannedServings={2} onClose={() => {}} /></I18nProvider>,
    )
    for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)) })
    expect(getPlannedRecipeAction).toHaveBeenCalledTimes(1)
  })
})
