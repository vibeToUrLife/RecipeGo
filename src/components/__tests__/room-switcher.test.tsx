import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { Room } from '@/lib/db-types'
import { RoomSwitcher } from '@/components/room-switcher'

vi.mock('@/lib/use-current-room-id', () => ({ useCurrentRoomId: () => 'r1' }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

it('cuts a long room name short in the header, and has the whole of it in its menu', async () => {
  const long = 'Everyone at number 14, second floor, and the neighbours'
  render(<RoomSwitcher rooms={[{ id: 'r1', name: long }, { id: 'r2', name: 'Lake House' }] as Room[]} />)
  // Uncut, it pushed the app's name out of the header.
  expect(screen.getByText(long)).toHaveClass('truncate')
  await userEvent.click(screen.getByRole('button', { name: long }))
  expect((await screen.findAllByRole('menuitem')).map((e) => e.textContent)).toEqual(['nav.myRecipes', long, 'Lake House', 'nav.manageRooms'])
  expect(screen.getByRole('menuitem', { name: long })).not.toHaveClass('truncate')
})
