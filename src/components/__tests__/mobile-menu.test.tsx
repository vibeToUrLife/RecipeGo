import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Room } from '@/lib/db-types'
import { MobileMenu } from '@/components/mobile-menu'

const nav = vi.hoisted(() => ({ pathname: '/', roomId: 'r1' as string | null, leave: vi.fn(), leaving: false }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname, useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/use-current-room-id', () => ({ useCurrentRoomId: () => nav.roomId }))
vi.mock('@/components/sign-out-button', () => ({ useSignOut: () => ({ leave: nav.leave, leaving: nav.leaving }) }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

const rooms = [{ id: 'r1', name: 'Southbay Kitchen' }, { id: 'r2', name: 'Lake House' }] as Room[]
const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: /nav\.menu/ }))
  await screen.findByRole('menu')
}
const item = (name: string) => screen.getByRole('menuitem', { name })

beforeEach(() => Object.assign(nav, { pathname: '/', roomId: 'r1', leave: vi.fn(), leaving: false }))

describe('MobileMenu', () => {
  it('has your own recipes, your rooms, the page to manage them, and signing out', async () => {
    render(<MobileMenu rooms={rooms} />)
    await open()
    // The pages themselves are at the foot of the screen (BottomNav).
    expect(screen.getAllByRole('menuitem').map((e) => `${e.textContent} ${e.getAttribute('href')}`)).toEqual([
      'nav.mine /?home=1', // "/" alone would go to the room used last
      'Southbay Kitchen /rooms/r1',
      'Lake House /rooms/r2',
      'nav.manageRooms /rooms',
      'nav.signOut null',
    ])
  })

  // It used to lead to the recipes, whatever page they were on.
  it('leads from your shopping list to a room’s', async () => {
    nav.pathname = '/shopping-list'
    render(<MobileMenu rooms={rooms} roomId={null} />)
    await open()
    expect([item('nav.mine'), item('Southbay Kitchen'), item('Lake House')].map((e) => e.getAttribute('href'))).toEqual([
      '/shopping-list', '/rooms/r1/shopping-list', '/rooms/r2/shopping-list',
    ])
  })

  it.each([
    ['the room in the URL', 'r1', undefined, 'Southbay Kitchen'],
    ['your own when it has none', null, undefined, 'nav.mine'],
    // The URL of a recipe has none, but its page knows.
    ['the room the page says', null, 'r2', 'Lake House'],
    ['your own when the page says so', 'r1', null, 'nav.mine'],
  ])('marks where they are: %s', async (_what, inUrl, roomId, where) => {
    nav.roomId = inUrl
    render(<MobileMenu rooms={rooms} roomId={roomId} />)
    await open()
    expect(screen.getAllByRole('menuitem').filter((e) => e.classList.contains('text-primary')).map((e) => e.textContent)).toEqual([where])
    expect(item(where).querySelector('svg')).not.toBeNull()
  })

  it('marks the button, and the page to manage rooms, while invites wait', async () => {
    const { rerender } = render(<MobileMenu rooms={rooms} />)
    expect(screen.getByRole('button', { name: 'nav.menu' })).toBeInTheDocument()
    expect(screen.queryByRole('img')).toBeNull()

    rerender(<MobileMenu rooms={rooms} invites={2} />)
    expect(screen.getByRole('button', { name: 'nav.menu (invite.waiting)' }).querySelector('[role="img"]')).not.toBeNull()
    await open()
    const mark = screen.getByRole('img', { name: 'invite.waiting' })
    expect(mark).toHaveTextContent('2')
    expect(mark.closest('a')).toHaveAttribute('href', '/rooms')
  })

  // It used to stay open, and the tap went through to what was under it.
  it('closes on a tap elsewhere, and on Esc', async () => {
    render(<><MobileMenu rooms={rooms} /><p>elsewhere</p></>)
    await open()
    await userEvent.click(screen.getByText('elsewhere'))
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await open()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })

  it('signs out, and stays till that’s done, to be pressed only once', async () => {
    const { rerender } = render(<MobileMenu rooms={rooms} />)
    await open()
    await userEvent.click(item('nav.signOut'))
    expect(nav.leave).toHaveBeenCalledOnce()
    nav.leaving = true
    rerender(<MobileMenu rooms={[...rooms]} />)
    expect(item('nav.signOut')).toHaveAttribute('aria-disabled', 'true')
  })
})
