import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { roomOfLink } from '@/lib/data/rooms'

const router = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/lib/data/rooms', () => ({ roomOfLink: vi.fn() }))
vi.mock('@/app/rooms/actions', () => ({ joinByLinkAction: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (key: string) => key }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (key: string) => key }))
vi.mock('@/components/header-bar', () => ({ HeaderBar: () => null }))
vi.mock('@/components/mobile-menu', () => ({ MobileMenu: () => null }))
vi.mock('@/components/login-card', () => ({ LoginCard: ({ children }: { children: ReactNode }) => <main>{children}</main> }))
import JoinPage from '../[token]/page'

const token = 'b6c1f0de-4d0b-4b7c-9f43-0a6b5f1f2a11'
const room = { room_id: 'r1', room_name: 'Home', owner_name: 'Ann', joined: false }
const open = async (link = token) => render(await JoinPage({ params: Promise.resolve({ token: link }) }))

describe('a room’s invite link', () => {
  beforeEach(() => {
    router.replace.mockClear()
    vi.mocked(roomOfLink).mockReset().mockResolvedValue(null)
  })

  it('asks first', async () => {
    vi.mocked(roomOfLink).mockResolvedValue(room)
    await open()
    expect(screen.getByRole('button', { name: 'join.join' })).toBeInTheDocument()
    expect(router.replace).not.toHaveBeenCalled()
  })

  // There was nothing on the screen on the way.
  it('leads on to the room who’s in it already, with the loading screen on the way', async () => {
    vi.mocked(roomOfLink).mockResolvedValue({ ...room, joined: true })
    await open()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/rooms/r1')
    expect(screen.getByRole('status')).toHaveAttribute('data-loading-page')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([token, 'nonsense'])('says so when it’s no good any more: %s', async (link) => {
    await open(link)
    expect(screen.getByText('join.over')).toBeInTheDocument()
    expect(router.replace).not.toHaveBeenCalled()
  })
})
