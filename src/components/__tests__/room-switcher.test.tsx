import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { Room } from '@/lib/db-types'
import { RoomSwitcher } from '@/components/room-switcher'

const nav = vi.hoisted(() => ({ search: '' }))
vi.mock('next/navigation', () => ({ usePathname: () => '/rooms/r1/plan', useSearchParams: () => new URLSearchParams(nav.search) }))
vi.mock('@/lib/use-current-room-id', () => ({ useCurrentRoomId: () => 'r1' }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

it('cuts a long room name short in the header, and has the whole of it in its menu', async () => {
  const long = 'Everyone at number 14, second floor, and the neighbours'
  render(<RoomSwitcher rooms={[{ id: 'r1', name: long }, { id: 'r2', name: 'Lake House' }] as Room[]} />)
  // Uncut, it pushed the app's name out of the header.
  expect(screen.getByText(long)).toHaveClass('truncate')
  await userEvent.click(screen.getByRole('button', { name: long }))
  expect((await screen.findAllByRole('menuitem')).map((e) => e.textContent!.trim())).toEqual(['nav.mine', long, 'Lake House', 'nav.manageRooms'])
  expect(screen.getByRole('menuitem', { name: long })).not.toHaveClass('truncate')
})

it.each(['', '?week=2027-01-04'])('leads from a room’s plan to one’s own plan, and to another room’s, on the same week: %s', async (week) => {
  nav.search = week
  render(<RoomSwitcher rooms={[{ id: 'r1', name: 'Home' }, { id: 'r2', name: 'Lake House' }] as Room[]} />)
  await userEvent.click(screen.getByRole('button', { name: 'Home' }))
  expect((await screen.findAllByRole('menuitem')).map((e) => e.getAttribute('href'))).toEqual([`/plan${week}`, `/rooms/r1/plan${week}`, `/rooms/r2/plan${week}`, '/rooms'])
})
