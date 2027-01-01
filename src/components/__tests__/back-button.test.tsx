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
// A link that goes nowhere: just whether it was stopped from going.
const followed = vi.fn()
vi.mock('next/link', () => ({
  default: ({ href, onNavigate, children }: { href: string; onNavigate?: (e: { preventDefault: () => void }) => void; children: React.ReactNode }) => (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault()
        let stopped = false
        onNavigate?.({ preventDefault: () => { stopped = true } })
        if (!stopped) followed(href)
      }}
    >
      {children}
    </a>
  ),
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

  // By the class that hides it below lg, as nothing is laid out here.
  it('leaves the pages in the bar at the foot of a phone’s screen to that', () => {
    const onAPhone = (at: string) => {
      path = at
      const { container } = render(<BackButton />)
      const there = !container.firstElementChild!.classList.contains('max-lg:hidden')
      cleanup()
      return there
    }
    const own = ['/plan', '/cook', '/shopping-list']
    const inBar = [...own, ...[...own, '/members'].map((page) => '/rooms/r1' + page)]
    expect(inBar.filter(onAPhone)).toEqual([])
    const others = ['/rooms', '/spin', '/rooms/r1/spin', '/recipes/new', '/recipes/soup', '/recipes/soup/edit']
    expect(others.filter(onAPhone)).toEqual(others)
  })

  describe('on a recipe’s page', () => {
    // The pages of this tab, the last of them this one.
    const pages = (...urls: string[]) => {
      const entries = urls.map((url) => ({ url: `https://recipego.example${url}` }))
      ;(window as { navigation?: unknown }).navigation = { canGoBack: true, currentEntry: { index: urls.length - 1 }, entries: () => entries }
    }
    const tapArrow = (at: string, roomId: string | null) => {
      path = at
      render(<BackButton roomId={roomId} />)
      fireEvent.click(screen.getByRole('link', { name: '← Back' }))
    }

    it('goes back to the list it was opened from, as it was left', () => {
      pages('/rooms/r1', '/recipes/soup')
      tapArrow('/recipes/soup', 'r1')
      expect(back).toHaveBeenCalledTimes(1)
      expect(followed).not.toHaveBeenCalled()
      cleanup()
      pages('/', '/recipes/soup')
      tapArrow('/recipes/soup', null)
      expect(back).toHaveBeenCalledTimes(2)
      cleanup()
      // And from the form to the recipe it's of.
      pages('/', '/recipes/soup', '/recipes/soup/edit')
      tapArrow('/recipes/soup/edit', null)
      expect(back).toHaveBeenCalledTimes(3)
    })

    it('goes back to the cards it was drawn from, and to what’s at home', () => {
      pages('/', '/spin', '/recipes/soup')
      tapArrow('/recipes/soup', null)
      cleanup()
      pages('/rooms/r1/cook', '/recipes/soup')
      tapArrow('/recipes/soup', 'r1')
      expect(back).toHaveBeenCalledTimes(2)
      cleanup()
      // Not to another room's.
      pages('/rooms/r2/spin', '/recipes/soup')
      tapArrow('/recipes/soup', 'r1')
      cleanup()
      // Nor from the form, which leads to the recipe it's of.
      pages('/spin', '/recipes/soup/edit')
      tapArrow('/recipes/soup/edit', null)
      expect(back).toHaveBeenCalledTimes(2)
      expect(followed.mock.calls).toEqual([['/rooms/r1'], ['/recipes/soup']])
    })

    it('opens the list where the page before was another', () => {
      pages('/rooms/r2', '/recipes/soup')
      tapArrow('/recipes/soup', 'r1')
      cleanup()
      pages('/recipes/soup')
      tapArrow('/recipes/soup', null)
      cleanup()
      // No word from the browser.
      delete (window as { navigation?: unknown }).navigation
      tapArrow('/recipes/soup', 'r1')
      expect(back).not.toHaveBeenCalled()
      expect(followed.mock.calls).toEqual([['/rooms/r1'], ['/?home=1'], ['/rooms/r1']])
    })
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
