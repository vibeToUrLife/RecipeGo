import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const at = vi.hoisted(() => ({ pathname: '/', roomId: null as string | null, typing: false }))
vi.mock('next/navigation', () => ({ usePathname: () => at.pathname }))
vi.mock('@/lib/use-current-room-id', () => ({ useCurrentRoomId: () => at.roomId }))
vi.mock('@/lib/use-keyboard-up', () => ({ useKeyboardUp: () => at.typing }))
vi.mock('@/components/i18n-provider', () => ({ useLocale: () => 'en', useT: () => (k: string) => k }))

// It remembers whose pages it led to last, so each test starts it afresh, as
// opening the app does.
let BottomNav: typeof import('@/components/bottom-nav').BottomNav
beforeEach(async () => {
  Object.assign(at, { pathname: '/', roomId: null, typing: false })
  vi.resetModules()
  BottomNav = (await import('@/components/bottom-nav')).BottomNav
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const links = () => screen.queryAllByRole('link').map((a) => `${a.textContent} ${a.getAttribute('href')}`)
const lit = () => screen.queryAllByRole('link').filter((a) => a.hasAttribute('aria-current')).map((a) => `${a.textContent} ${a.getAttribute('aria-current')}`)
const on = (pathname: string, roomId: string | null = null) => Object.assign(at, { pathname, roomId })

describe('BottomNav', () => {
  it('leads to your own pages, and none of members, outside a room', () => {
    render(<BottomNav />)
    expect(screen.getByRole('navigation', { name: 'nav.pages' })).toBeInTheDocument()
    // "/" alone goes to the room used last.
    expect(links()).toEqual(['nav.recipes /?home=1', 'nav.plan /plan', 'nav.ingredients /cook', 'nav.shopping /shopping-list'])
  })

  it('leads to the room’s inside one, its members last', () => {
    on('/rooms/r1/plan', 'r1')
    render(<BottomNav />)
    expect(links()).toEqual([
      'nav.recipes /rooms/r1', 'nav.plan /rooms/r1/plan', 'nav.ingredients /rooms/r1/cook',
      'nav.shopping /rooms/r1/shopping-list', 'rooms.members /rooms/r1/members',
    ])
  })

  it.each([
    ['/', null, 'nav.recipes page'],
    ['/shopping-list', null, 'nav.shopping page'],
    ['/rooms/r1', 'r1', 'nav.recipes page'],
    ['/rooms/r1/cook', 'r1', 'nav.ingredients page'],
    // Among the recipes, though not the page the link leads to.
    ['/rooms/r1/spin', 'r1', 'nav.recipes true'],
    ['/recipes/abc', null, 'nav.recipes true'],
  ])('lights the one they’re on, at %s', (pathname, roomId, which) => {
    on(pathname, roomId)
    render(<BottomNav />)
    expect(lit()).toEqual([which])
  })

  it('lights none on the page of rooms', () => {
    on('/rooms')
    render(<BottomNav />)
    expect(links()).toHaveLength(4)
    expect(lit()).toEqual([])
  })

  it('goes by the room a recipe’s page says it’s in, or that it’s in none', () => {
    on('/recipes/abc', 'r2')
    const { rerender } = render(<BottomNav roomId="r1" />)
    expect(links()).toContain('nav.shopping /rooms/r1/shopping-list')
    rerender(<BottomNav roomId={null} />)
    expect(links()).toContain('nav.shopping /shopping-list')
  })

  // A stray thumb would take them off the page, and what they typed with it.
  it.each(['/recipes/new', '/recipes/abc/edit'])('isn’t there while a recipe is written, at %s', (pathname) => {
    on(pathname)
    const { container } = render(<BottomNav roomId="r1" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('is out of the way of the keyboard', () => {
    at.typing = true
    render(<BottomNav />)
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(document.querySelector('[data-bottom-nav]')).not.toBeVisible()
  })
})

describe('BottomNav while a page loads', () => {
  it('leads to that page’s neighbours already', () => {
    on('/rooms/r1/plan', 'r1')
    render(<BottomNav loading />)
    expect(links()).toHaveLength(5)
    expect(lit()).toEqual(['nav.plan page'])
  })

  it('stays the room’s while one of its recipes loads, whose address doesn’t say', () => {
    on('/rooms/r1', 'r1')
    const { unmount } = render(<BottomNav />)
    unmount()
    on('/recipes/abc')
    render(<BottomNav loading />)
    expect(links()).toContain('nav.plan /rooms/r1/plan')
    expect(lit()).toEqual(['nav.recipes true'])
  })

  it('has nothing on it yet when that recipe is the first page opened', () => {
    on('/recipes/abc')
    render(<BottomNav loading />)
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    expect(links()).toEqual([])
  })
})

describe('BottomNav tapped', () => {
  const motion = (less: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: less }))
  const scrollTo = () => vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const tap = (name: string) => {
    // jsdom can't follow a link.
    const link = screen.getByRole('link', { name })
    link.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(link)
  }

  it.each([[false, 'smooth'], [true, 'instant']])('goes to the top of the page it’s on (asked for less movement: %s)', (less, behavior) => {
    motion(less)
    const scrolled = scrollTo()
    render(<BottomNav />)
    tap('nav.recipes')
    expect(scrolled).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior })
  })

  it('leaves it be on the way to another', () => {
    motion(false)
    const scrolled = scrollTo()
    render(<BottomNav />)
    tap('nav.plan')
    expect(scrolled).not.toHaveBeenCalled()
  })
})
