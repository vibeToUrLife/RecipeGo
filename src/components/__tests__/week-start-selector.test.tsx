import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const action = vi.hoisted(() => ({ fn: vi.fn(async (_n: number) => ({})) }))
vi.mock('@/app/plan/actions', () => ({ setWeekStartAction: (n: number) => action.fn(n) }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
import { toast } from 'sonner'
import { WeekStartSelector } from '@/components/week-start-selector'

beforeEach(() => {
  action.fn.mockClear()
  action.fn.mockResolvedValue({})
})

describe('WeekStartSelector', () => {
  it('shows the current value and 7 options', () => {
    render(<WeekStartSelector value={1} />)
    const select = screen.getByRole('combobox') as HTMLSelectElement
    expect(select.value).toBe('1')
    expect(select.querySelectorAll('option').length).toBe(7)
  })
  it('saves the chosen day', async () => {
    render(<WeekStartSelector value={1} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '0' } })
    await waitFor(() => expect(action.fn).toHaveBeenCalledWith(0))
    await waitFor(() => expect(screen.getByRole('combobox')).toBeEnabled())
  })
  it('tells the planner once it’s saved, and only then', async () => {
    const onChanged = vi.fn()
    render(<WeekStartSelector value={1} onChanged={onChanged} />)
    action.fn.mockResolvedValueOnce({ error: 'no' })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '0' } })
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('no'))
    await waitFor(() => expect(screen.getByRole('combobox')).toBeEnabled())
    expect(onChanged).not.toHaveBeenCalled()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '6' } })
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(6))
  })
  it('says so when it can’t be saved, rather than breaking the page', async () => {
    action.fn.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<WeekStartSelector value={1} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '0' } })
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    expect(screen.getByRole('combobox')).toHaveValue('1')
  })
})
