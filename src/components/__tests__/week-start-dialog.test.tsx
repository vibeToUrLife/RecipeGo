import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { WeekStartDialog } from '@/components/week-start-dialog'

const save = vi.hoisted(() => vi.fn())
vi.mock('@/app/plan/actions', () => ({ setWeekStartAction: save }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const onChanged = vi.fn(), onClose = vi.fn()
beforeEach(() => {
  vi.clearAllMocks()
  save.mockResolvedValue({})
})
const ask = (value = 1) => render(<WeekStartDialog open value={value} onChanged={onChanged} onClose={onClose} />)
const day = (n: number) => screen.getByRole('button', { name: `weekday.${n}` })

describe('WeekStartDialog', () => {
  it('has the seven days, the one weeks start on now chosen', () => {
    ask()
    expect(screen.getAllByRole('button', { name: /^weekday/ })).toHaveLength(7)
    expect(screen.getAllByRole('button', { pressed: true })).toEqual([day(1)])
  })

  it('saves the day pressed, then closes and says so', async () => {
    let answer!: (a: object) => void
    save.mockImplementation(() => new Promise((done) => { answer = done }))
    ask()
    fireEvent.click(day(0))
    expect(save).toHaveBeenCalledExactlyOnceWith(0)
    await waitFor(() => expect(day(6)).toBeDisabled())
    expect(onChanged).not.toHaveBeenCalled()
    await act(async () => answer({}))
    expect(onChanged).toHaveBeenCalledExactlyOnceWith(0)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('just closes on the day it is already', () => {
    ask(6)
    fireEvent.click(day(6))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(save).not.toHaveBeenCalled()
  })

  it.each([
    ['it’s refused', () => save.mockResolvedValue({ error: 'no' }), 'no'],
    ['there’s no signal', () => save.mockRejectedValue(new TypeError('Failed to fetch')), 'common.errorRetry'],
  ])('stays open and says so when %s', async (_why, fail, says) => {
    fail()
    ask()
    fireEvent.click(day(0))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(says))
    await waitFor(() => expect(day(0)).toBeEnabled())
    expect(onChanged).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getAllByRole('button', { pressed: true })).toEqual([day(1)])
  })

  // On a weak signal they're on another page by the time it's saved.
  it('moves nobody who has gone elsewhere meanwhile', async () => {
    let answer!: (a: object) => void
    save.mockImplementation(() => new Promise((done) => { answer = done }))
    const { unmount } = ask()
    fireEvent.click(day(0))
    unmount()
    await act(async () => answer({}))
    expect(onChanged).not.toHaveBeenCalled()
  })
})
