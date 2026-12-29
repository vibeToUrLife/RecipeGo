import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { InviteBanner } from '@/components/invite-banner'
import { InviteLink } from '@/components/invite-link'
import { JoinRoomButton } from '@/components/join-room-button'
import { acceptInviteAction, declineInviteAction, joinByLinkAction, roomLinkAction, stopRoomLinkAction } from '@/app/rooms/actions'

const at = vi.hoisted(() => ({ pathname: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => at.pathname, unstable_rethrow: () => {} }))
vi.mock('@/app/rooms/actions', () => ({
  acceptInviteAction: vi.fn(), declineInviteAction: vi.fn(), joinByLinkAction: vi.fn(), roomLinkAction: vi.fn(), stopRoomLinkAction: vi.fn(),
}))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string, vars?: object) => (vars ? `${k} ${Object.values(vars).join('|')}` : k) }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), message: vi.fn(), success: vi.fn() } }))

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
beforeEach(() => {
  vi.clearAllMocks()
  at.pathname = '/'
})
afterEach(() => vi.unstubAllGlobals())

describe('InviteBanner', () => {
  const invite = (id: string, by: string | null = 'Ana') => ({ id, room_id: `r-${id}`, room_name: 'Home', invited_by_name: by, created_at: '2026-12-01T00:00:00Z' })

  it('says who invites you where, to answer there and then', async () => {
    vi.mocked(acceptInviteAction).mockResolvedValue({})
    vi.mocked(declineInviteAction).mockResolvedValue({})
    render(<InviteBanner invites={[invite('i1')]} />)
    expect(screen.getByText('invite.from Ana|Home')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    press('invite.accept')
    await waitFor(() => expect(acceptInviteAction).toHaveBeenCalledWith('i1'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'invite.decline' })).toBeEnabled())
    press('invite.decline')
    await waitFor(() => expect(declineInviteAction).toHaveBeenCalledWith('i1'))
  })

  it('shows one of several, and where the rest are', () => {
    render(<InviteBanner invites={[invite('i1', null), invite('i2'), invite('i3')]} />)
    expect(screen.getByText('invite.from push.someone|Home')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'invite.more 2' })).toHaveAttribute('href', '/rooms')
  })

  it('keeps out of the way when there are none, and on the page that lists them', () => {
    const { container, rerender } = render(<InviteBanner invites={[]} />)
    expect(container).toBeEmptyDOMElement()
    at.pathname = '/rooms'
    rerender(<InviteBanner invites={[invite('i1')]} />)
    expect(container).toBeEmptyDOMElement()
  })

  // Accept leads to the room, and what was typed was gone.
  it('waits while a recipe is being written', () => {
    for (const [pathname, shown] of [['/recipes/new', false], ['/recipes/r1/edit', false], ['/recipes/r1', true], ['/recipes/r1/cook', true]] as const) {
      at.pathname = pathname
      const { unmount } = render(<InviteBanner invites={[invite('i1')]} />)
      expect(screen.queryByRole('button', { name: 'invite.accept' }) !== null, pathname).toBe(shown)
      unmount()
    }
  })
})

describe('InviteLink', () => {
  const room = { id: 'r1', name: 'Home' }
  const out = { token: 'old', expires_at: new Date(Date.now() + 60_000).toISOString() }
  const url = (token: string) => `${window.location.origin}/join/${token}`
  const share = vi.fn()
  const writeText = vi.fn()
  beforeEach(() => {
    share.mockReset().mockResolvedValue(undefined)
    writeText.mockReset().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } })
    vi.mocked(roomLinkAction).mockResolvedValue({ token: 'new' })
  })

  it('makes a link, and hands it to the phone’s share sheet', async () => {
    render(<InviteLink room={room} link={null} />)
    expect(screen.queryByRole('button', { name: 'invite.copyLink' })).toBeNull()
    press('invite.sendLink')
    await waitFor(() => expect(share).toHaveBeenCalledWith({ text: 'invite.linkText Home', url: url('new') }))
    expect(roomLinkAction).toHaveBeenCalledWith('r1')
    expect(writeText).not.toHaveBeenCalled()
  })

  // A share sheet only opens right after a tap: waiting for the server first
  // could be too long.
  it('hands over one that’s out at once, and gives it its new week meanwhile', async () => {
    vi.mocked(roomLinkAction).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<InviteLink room={room} link={out} />)
    press('invite.sendLink')
    expect(share).toHaveBeenCalledWith({ text: 'invite.linkText Home', url: url('old') })
    await waitFor(() => expect(roomLinkAction).toHaveBeenCalledWith('r1'))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('asks for another once that one has run out, on a page left open', async () => {
    render(<InviteLink room={room} link={{ ...out, expires_at: '2020-01-01T00:00:00Z' }} />)
    press('invite.sendLink')
    await waitFor(() => expect(share).toHaveBeenCalledWith({ text: 'invite.linkText Home', url: url('new') }))
  })

  it.each([
    ['there’s no share sheet', () => vi.stubGlobal('navigator', { clipboard: { writeText } })],
    ['the phone won’t open it', () => share.mockRejectedValue(new DOMException('', 'NotAllowedError'))],
  ])('copies the message when %s', async (_why, given) => {
    given()
    render(<InviteLink room={room} link={null} />)
    press('invite.sendLink')
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`invite.linkText Home\n${url('new')}`))
    expect(toast.success).toHaveBeenCalledWith('invite.linkCopied')
  })

  it('leaves it at that when they close the share sheet', async () => {
    share.mockRejectedValue(new DOMException('', 'AbortError'))
    render(<InviteLink room={room} link={out} />)
    press('invite.sendLink')
    await waitFor(() => expect(screen.getByRole('button', { name: 'invite.sendLink' })).toBeEnabled())
    expect(writeText).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows the link to copy by hand when nothing else works', async () => {
    writeText.mockRejectedValue(new DOMException('', 'NotAllowedError'))
    render(<InviteLink room={room} link={out} />)
    press('invite.copyLink')
    await waitFor(() => expect(toast.message).toHaveBeenCalledWith('detail.shareCopyManual', { description: url('old') }))
  })

  it('says so when no link could be made', async () => {
    vi.mocked(roomLinkAction).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<InviteLink room={room} link={null} />)
    press('invite.sendLink')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    expect(share).not.toHaveBeenCalled()
  })

  it('asks first, then stops it', async () => {
    vi.mocked(stopRoomLinkAction).mockResolvedValue({})
    render(<InviteLink room={room} link={out} />)
    press('invite.stopLink')
    expect(await screen.findByRole('dialog', { name: 'invite.stopTitle' })).toBeInTheDocument()
    expect(stopRoomLinkAction).not.toHaveBeenCalled()
    press('invite.stopLink') // the one in the pop-up: the page's own is behind it
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('invite.linkStopped'))
    expect(stopRoomLinkAction).toHaveBeenCalledWith('r1')
  })
})

describe('JoinRoomButton', () => {
  it('joins by the link, or says why it can’t', async () => {
    vi.mocked(joinByLinkAction).mockResolvedValue({ error: 'That link has had its day' })
    render(<JoinRoomButton token="t1" />)
    press('join.join')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('That link has had its day'))
    expect(joinByLinkAction).toHaveBeenCalledWith('t1')
    await waitFor(() => expect(screen.getByRole('button', { name: 'join.join' })).toBeEnabled())
  })
})
