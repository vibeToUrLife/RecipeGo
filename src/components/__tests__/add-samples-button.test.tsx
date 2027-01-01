import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addSamplesAction, removeSamplesAction } from '@/app/recipes/actions'
import { AddSamplesButton } from '@/components/add-samples-button'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@/app/recipes/actions', () => ({ addSamplesAction: vi.fn(), removeSamplesAction: vi.fn() }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string, vars?: object) => (vars ? `${k} ${JSON.stringify(vars)}` : k) }))

beforeEach(() => {
  toast.success.mockReset()
  toast.error.mockReset()
  vi.mocked(addSamplesAction).mockReset().mockResolvedValue({ ids: ['s1', 's2'] })
  vi.mocked(removeSamplesAction).mockReset().mockResolvedValue({})
})
const press = () => userEvent.click(screen.getByRole('button'))

describe('AddSamplesButton', () => {
  it('adds them, says how many, and takes them out again', async () => {
    render(<AddSamplesButton />)
    await press()
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce())
    const [said, { action }] = toast.success.mock.calls[0]
    expect(said).toBe('home.samplesAdded {"n":2}')
    action.onClick()
    await waitFor(() => expect(vi.mocked(removeSamplesAction).mock.calls).toEqual([[['s1', 's2']]]))
  })

  it('can still be undone when that couldn’t be sent', async () => {
    vi.mocked(removeSamplesAction).mockRejectedValueOnce(new Error('no signal'))
    render(<AddSamplesButton />)
    await press()
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce())
    toast.success.mock.calls[0][1].action.onClick()
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2))
    expect(toast.error).toHaveBeenCalledWith('common.errorRetry')
    toast.success.mock.calls[1][1].action.onClick()
    await waitFor(() => expect(removeSamplesAction).toHaveBeenCalledTimes(2))
    expect(toast.success).toHaveBeenCalledTimes(2)
  })

  it('can’t be pressed again while they’re on their way', async () => {
    let done = (_: { ids: string[] }) => {}
    vi.mocked(addSamplesAction).mockReturnValue(new Promise((resolve) => { done = resolve }))
    render(<AddSamplesButton />)
    await press()
    expect(screen.getByRole('button', { name: 'home.addingSamples' })).toBeDisabled()
    await press()
    expect(addSamplesAction).toHaveBeenCalledOnce()
    done({ ids: ['s1'] })
    expect(await screen.findByRole('button', { name: 'home.addSamples' })).toBeEnabled()
  })

  it('says so when it doesn’t work out, and can be pressed again', async () => {
    vi.mocked(addSamplesAction).mockRejectedValue(new Error('down'))
    render(<AddSamplesButton />)
    await press()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    expect(await screen.findByRole('button', { name: 'home.addSamples' })).toBeEnabled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  // From another phone, a moment ago: the page that comes back shows them.
  it('says nothing when they were all there already', async () => {
    vi.mocked(addSamplesAction).mockResolvedValue({ ids: [] })
    render(<AddSamplesButton />)
    await press()
    expect(await screen.findByRole('button', { name: 'home.addSamples' })).toBeEnabled()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
