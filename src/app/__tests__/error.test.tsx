import type { ContextType } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ErrorBoundary as NextErrorBoundary } from 'next/dist/client/components/error-boundary'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
const recover = vi.hoisted(() => ({ can: true, reload: vi.fn(() => true) }))
vi.mock('@/lib/recover', () => ({ canReloadToRecover: () => recover.can, reloadToRecover: recover.reload }))

import ErrorBoundary from '@/app/error'
import GlobalError from '@/app/global-error'

const boom = Object.assign(new Error('Loading chunk 42 failed'), { digest: 'abc123' })

beforeEach(() => {
  recover.can = true
  recover.reload.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('the error page', () => {
  it('reloads by itself, over the welcome animation’s colour, rather than asking for a retry', () => {
    const { container } = render(<ErrorBoundary error={boom} reset={vi.fn()} retry={vi.fn()} />)
    expect(recover.reload).toHaveBeenCalledTimes(1)
    // A <main>: a page with none is taken for blank, and loaded anew.
    expect(container.querySelector('main.splash-cover')).toBeInTheDocument()
    expect(screen.queryByText('error.retry')).toBeNull()
  })

  // A phone may call the reload off. The colour then stayed, with nothing to press.
  it.each([
    ['', () => <ErrorBoundary error={boom} reset={vi.fn()} retry={vi.fn()} />, 'error.retry'],
    [' of the layout itself', () => <GlobalError error={boom} />, '重新载入 · Reload'],
  ])('shows the error%s after all when the reload gets nowhere', async (_which, Page, button) => {
    vi.useFakeTimers()
    render(<Page />, Page.name === '' ? { container: document.documentElement } : undefined)
    await act(async () => { vi.advanceTimersByTime(29_999) })
    expect(screen.queryByRole('button', { name: button })).toBeNull()
    await act(async () => { vi.advanceTimersByTime(1) })
    expect(screen.getByRole('button', { name: button })).toBeInTheDocument()
    expect(recover.reload).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('shows the error, with Retry, only once reloading has been tried enough', () => {
    recover.can = false
    render(<ErrorBoundary error={boom} reset={vi.fn()} retry={vi.fn()} />)
    expect(recover.reload).not.toHaveBeenCalled()
    expect(screen.getByText('error.title')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'error.retry' })).toBeInTheDocument()
    expect(screen.getByText('error.ref')).toBeInTheDocument()
  })
})

// Under Next's own boundary, which is what gives the page its retry: a newer
// Next.js once gave it by another name, and the button did nothing.
describe('Retry', () => {
  it('asks the server again, and shows the page that comes', async () => {
    recover.can = false
    let broken = true
    function Page() {
      if (broken) throw boom
      return <p>the shopping list</p>
    }
    const router = { refresh: vi.fn(() => { broken = false }) } as unknown as NonNullable<ContextType<typeof AppRouterContext>>
    render(<AppRouterContext value={router}><NextErrorBoundary errorComponent={ErrorBoundary}><Page /></NextErrorBoundary></AppRouterContext>)
    fireEvent.click(screen.getByRole('button', { name: 'error.retry' }))
    await waitFor(() => expect(screen.getByText('the shopping list')).toBeInTheDocument())
    expect(router.refresh).toHaveBeenCalledOnce()
    expect(screen.queryByText('error.title')).toBeNull()
  })
})

describe('the page for a failure in the layout itself', () => {
  it('reloads by itself too', () => {
    render(<GlobalError error={boom} />, { container: document.documentElement })
    expect(recover.reload).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('says so in both languages once reloading has been tried enough', () => {
    recover.can = false
    render(<GlobalError error={boom} />, { container: document.documentElement })
    expect(screen.getByRole('heading')).toHaveTextContent('出了点问题 · Something went wrong')
    expect(screen.getByRole('button', { name: '重新载入 · Reload' })).toBeInTheDocument()
  })
})
