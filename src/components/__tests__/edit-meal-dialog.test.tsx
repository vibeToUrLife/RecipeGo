import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { EditMealDialog } from '@/components/edit-meal-dialog'
import { toast } from 'sonner'
import { removePlanEntryAction, updatePlanEntryAction } from '@/app/plan/actions'
import type { MealPlanEntryView } from '@/lib/db-types'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/app/plan/actions', () => ({ updatePlanEntryAction: vi.fn(), removePlanEntryAction: vi.fn() }))

const entry: MealPlanEntryView = {
  id: 'e1', user_id: 'u1', room_id: null, recipe_id: 'r1', plan_date: '2026-07-20', meal_slot: 'dinner', servings: 3,
  note: null, eaten_at: null, created_at: '2026-07-18T00:00:00Z', recipe_title: 'Roast Chicken',
}
const onClose = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(updatePlanEntryAction).mockReset().mockResolvedValue({})
  vi.mocked(removePlanEntryAction).mockReset().mockResolvedValue({})
})

const edit = (over: Partial<MealPlanEntryView> = {}) => render(<EditMealDialog meal={{ ...entry, ...over }} onClose={onClose} />)
const day = () => screen.getByLabelText('plan.day')
const note = () => screen.getByLabelText('plan.note')
const saveButton = () => screen.getByRole('button', { name: 'common.save' })
const removeButton = () => screen.getByRole('button', { name: 'plan.remove' })

describe('EditMealDialog', () => {
  it('shows nothing until a meal is opened', () => {
    render(<EditMealDialog meal={null} onClose={onClose} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('starts from the meal as it is', () => {
    edit({ note: 'double the chilli' })
    expect(screen.getByRole('dialog')).toHaveTextContent('Roast Chicken')
    expect(day()).toHaveValue('2026-07-20')
    expect(note()).toHaveValue('double the chilli')
  })

  it('saves everything changed in one go', async () => {
    edit()
    fireEvent.change(day(), { target: { value: '2026-07-22' } })
    fireEvent.click(screen.getByRole('button', { name: 'plan.lunch' }))
    fireEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    fireEvent.change(note(), { target: { value: ' for Ana ' } })
    fireEvent.click(saveButton())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(vi.mocked(updatePlanEntryAction).mock.calls).toEqual([
      ['e1', { planDate: '2026-07-22', slot: 'lunch', servings: 4, note: 'for Ana' }],
    ])
  })

  it('closes without asking the server when nothing changed, whitespace round the note included', async () => {
    edit({ note: 'double the chilli' })
    await userEvent.type(note(), '  ')
    fireEvent.click(saveButton())
    expect(updatePlanEntryAction).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  // Null, not '' — "no note" is one value.
  it('clears the note to null when the field is emptied', async () => {
    edit({ note: 'double the chilli' })
    await userEvent.clear(note())
    fireEvent.click(saveButton())
    await waitFor(() => expect(updatePlanEntryAction).toHaveBeenCalledWith('e1', { note: null }))
  })

  it('has nowhere to move it to with the date box cleared', () => {
    edit()
    fireEvent.change(day(), { target: { value: '' } })
    expect(saveButton()).toBeDisabled()
  })

  // "26" typed in the year of a computer's date box: the meal went to the year
  // 26, and nobody saw it again.
  it('has nowhere to move it to with half a year typed in', () => {
    edit()
    for (const half of ['0002-07-22', '0026-07-22', '0202-07-22', '20260-07-22']) {
      fireEvent.change(day(), { target: { value: half } })
      expect(saveButton(), half).toBeDisabled()
    }
    fireEvent.change(day(), { target: { value: '2026-07-22' } })
    expect(saveButton()).toBeEnabled()
  })

  it('stays open and says so when there’s no signal to save or remove it with', async () => {
    vi.mocked(updatePlanEntryAction).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(removePlanEntryAction).mockRejectedValue(new TypeError('Failed to fetch'))
    edit()
    fireEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    fireEvent.click(saveButton())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    await waitFor(() => expect(removeButton()).toBeEnabled())
    fireEvent.click(removeButton())
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2))
    expect(onClose).not.toHaveBeenCalled()
  })

  // Its recipe was moved out of the room since.
  it('takes a meal off whose recipe is no longer there', async () => {
    edit({ recipe_title: null })
    expect(screen.getByRole('dialog')).toHaveTextContent('plan.recipeMissing')
    fireEvent.click(removeButton())
    await waitFor(() => expect(removePlanEntryAction).toHaveBeenCalledWith('e1'))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  // On a weak signal: saved, closed, and opened again for the next thing before
  // the first answer came. That answer closed it, and what was typed went.
  it.each([
    ['saving', updatePlanEntryAction, saveButton],
    ['taking off', removePlanEntryAction, removeButton],
  ])('isn’t closed by the answer to %s an earlier meal', async (_what, action, button) => {
    let answer!: (a: object) => void
    vi.mocked(action).mockImplementationOnce(() => new Promise((res) => { answer = res }))
    const { rerender } = edit()
    fireEvent.click(screen.getByRole('button', { name: 'detail.more' }))
    fireEvent.click(button())
    rerender(<EditMealDialog meal={null} onClose={onClose} />)
    rerender(<EditMealDialog meal={{ ...entry, id: 'e2', recipe_title: 'Soup' }} onClose={onClose} />)
    fireEvent.change(note(), { target: { value: 'for Ana' } })
    await act(async () => answer({}))
    expect(onClose).not.toHaveBeenCalled()
    expect(note()).toHaveValue('for Ana')
    // Its own answer does.
    fireEvent.click(saveButton())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('starts afresh each time it’s opened, from the meal as it is by then', () => {
    const { rerender } = edit()
    fireEvent.change(note(), { target: { value: 'never saved' } })
    rerender(<EditMealDialog meal={null} onClose={onClose} />)
    rerender(<EditMealDialog meal={{ ...entry, servings: 5 }} onClose={onClose} />)
    expect(note()).toHaveValue('')
    expect(screen.getByRole('dialog')).toHaveTextContent('5')
    // Before it has finished sliding away, too.
    fireEvent.change(note(), { target: { value: 'never saved' } })
    rerender(<EditMealDialog meal={{ ...entry, id: 'e2' }} onClose={onClose} />)
    expect(note()).toHaveValue('')
  })
})
