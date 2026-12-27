import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const back = vi.fn()
const push = vi.fn()
let path = '/plan'
vi.mock('next/navigation', () => ({
  usePathname: () => path,
  useRouter: () => ({ back, push }),
  useSearchParams: () => new URLSearchParams(),
}))
import { BackButton } from '@/components/back-button'

const pagesOpened = (n: number) => vi.spyOn(window.history, 'length', 'get').mockReturnValue(n)
const tapBack = (at: string) => {
  path = at
  render(<BackButton />)
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
}

describe('BackButton', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    delete (window as { navigation?: unknown }).navigation
  })

  it('goes back to the page before', () => {
    pagesOpened(3)
    tapBack('/plan')
    expect(back).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
  })

  it('leads to the recipes from a page opened on its own, as a notification does', () => {
    pagesOpened(1)
    tapBack('/rooms/r1/shopping-list')
    expect(back).not.toHaveBeenCalled()
    expect(push).toHaveBeenLastCalledWith('/rooms/r1')
    cleanup()
    tapBack('/plan')
    expect(push).toHaveBeenLastCalledWith('/?home=1')
  })

  it('goes by the browser’s word for it where it gives one', () => {
    // Back at the first page, with the ones after it still counted.
    pagesOpened(3)
    ;(window as { navigation?: unknown }).navigation = { canGoBack: false }
    tapBack('/plan')
    expect(back).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith('/?home=1')
  })
})
