import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { refreshPageAction } from '@/app/actions'
import { LanguageSwitcher } from '@/components/language-switcher'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/app/actions', () => ({ refreshPageAction: vi.fn() }))

const forget = () => (document.cookie = 'locale=; path=/; max-age=0')
beforeEach(() => {
  vi.mocked(toast.error).mockClear()
  vi.mocked(refreshPageAction).mockReset()
  vi.mocked(refreshPageAction).mockResolvedValue({})
  forget()
})
afterEach(forget)

describe('LanguageSwitcher', () => {
  it('remembers the language chosen, and has the page sent in it', async () => {
    render(<LanguageSwitcher />)
    fireEvent.click(screen.getByRole('button', { name: '中文' }))
    expect(document.cookie).toContain('locale=zh')
    await waitFor(() => expect(refreshPageAction).toHaveBeenCalledTimes(1))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('does nothing for the language it is in', () => {
    render(<LanguageSwitcher />)
    fireEvent.click(screen.getByRole('button', { name: 'EN' }))
    expect(document.cookie).not.toContain('locale=')
    expect(refreshPageAction).not.toHaveBeenCalled()
  })

  it('says so, with the page still there, when there is no signal', async () => {
    vi.mocked(refreshPageAction).mockRejectedValue(new TypeError('Load failed'))
    render(<LanguageSwitcher />)
    fireEvent.click(screen.getByRole('button', { name: '中文' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Something went wrong. Please try again.'))
    expect(screen.getByRole('button', { name: '中文' })).toBeInTheDocument()
  })
})
