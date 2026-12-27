import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { toast } from 'sonner'
import { InviteActions } from '@/components/invite-actions'
import { InviteForm } from '@/components/invite-form'
import { MemberRow } from '@/components/member-row'
import { RoomExitButton } from '@/components/room-exit-button'
import { RoomNameForm } from '@/components/room-name-form'
import { acceptInviteAction, createRoomAction, deleteRoomAction, inviteAction, leaveRoomAction, removeMemberAction, renameRoomAction } from '@/app/rooms/actions'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/app/rooms/actions', () => ({
  acceptInviteAction: vi.fn(), createRoomAction: vi.fn(), declineInviteAction: vi.fn(), deleteRoomAction: vi.fn(),
  inviteAction: vi.fn(), leaveRoomAction: vi.fn(), removeMemberAction: vi.fn(), renameRoomAction: vi.fn(),
}))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const room = { id: 'room-1', name: 'Southbay' }
const noSignal = () => new TypeError('Failed to fetch')
beforeEach(() => vi.clearAllMocks())

describe('RoomNameForm', () => {
  const box = () => screen.getByRole('textbox', { name: 'rooms.roomName' })
  const type = (value: string) => fireEvent.change(box(), { target: { value } })

  it('makes a room, once, however often the button is pressed', async () => {
    let done!: () => void
    vi.mocked(createRoomAction).mockImplementation(() => new Promise((res) => { done = () => res({}) }))
    render(<RoomNameForm />)
    type('Southbay')
    fireEvent.click(screen.getByRole('button', { name: 'rooms.createBtn' }))
    const busy = await screen.findByRole('button', { name: 'common.saving' })
    expect(busy).toBeDisabled()
    fireEvent.click(busy)
    expect(vi.mocked(createRoomAction).mock.calls).toEqual([['Southbay']])
    await act(async () => done())
  })

  it('renames one', async () => {
    vi.mocked(renameRoomAction).mockResolvedValue({})
    render(<RoomNameForm room={room} />)
    expect(box()).toHaveValue('Southbay')
    type('Northbay')
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('rooms.renamed'))
    expect(renameRoomAction).toHaveBeenCalledWith('room-1', 'Northbay')
  })

  it('keeps the name typed when there’s no signal, and says so', async () => {
    vi.mocked(createRoomAction).mockRejectedValue(noSignal())
    render(<RoomNameForm />)
    type('Southbay')
    fireEvent.click(screen.getByRole('button', { name: 'rooms.createBtn' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    expect(box()).toHaveValue('Southbay')
  })
})

describe('InviteForm', () => {
  const box = () => screen.getByRole('textbox', { name: 'invite.emailLabel' })
  const invite = () => {
    render(<InviteForm roomId="room-1" />)
    fireEvent.change(box(), { target: { value: 'ana@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'invite.invite' }))
  }

  it('sends the invite, and is ready for the next', async () => {
    vi.mocked(inviteAction).mockResolvedValue({})
    invite()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('invite.sent'))
    expect(inviteAction).toHaveBeenCalledWith('room-1', 'ana@example.com')
    expect(box()).toHaveValue('')
  })

  it.each([
    ['the server says why not', () => vi.mocked(inviteAction).mockResolvedValue({ error: 'They’re in it' }), 'They’re in it'],
    ['there’s no signal', () => vi.mocked(inviteAction).mockRejectedValue(noSignal()), 'invite.failed'],
  ])('keeps the address when %s', async (_why, fail, said) => {
    fail()
    invite()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(said))
    expect(box()).toHaveValue('ana@example.com')
  })
})

describe('RoomExitButton', () => {
  it.each([
    ['deletes it, for its owner', true, 'rooms.deleteRoom', deleteRoomAction, leaveRoomAction],
    ['leaves it, for anyone else', false, 'rooms.leaveRoom', leaveRoomAction, deleteRoomAction],
  ])('asks first, then %s', async (_what, isOwner, name, action, other) => {
    vi.mocked(action).mockRejectedValue(noSignal())
    render(<RoomExitButton room={room} isOwner={isOwner} />)
    fireEvent.click(screen.getByRole('button', { name }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(action).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name })) // the one in the pop-up: the page's own is behind it
    await waitFor(() => expect(action).toHaveBeenCalledWith('room-1'))
    expect(other).not.toHaveBeenCalled()
    // With no signal the page stays, and says so.
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
    await waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled())
  })
})

describe('MemberRow', () => {
  const show = (canRemove = true) => render(<MemberRow roomId="room-1" userId="user-2" name="Bo" role="member" canRemove={canRemove} />)
  const remove = () => screen.getByRole('button', { name: 'rooms.removeMember' })

  it('asks in a pop-up, then removes them', async () => {
    vi.mocked(removeMemberAction).mockResolvedValue({})
    show()
    fireEvent.click(remove())
    expect(await screen.findByRole('dialog', { name: 'rooms.removeTitle' })).toBeInTheDocument()
    expect(removeMemberAction).not.toHaveBeenCalled()

    fireEvent.click(remove()) // the one in the pop-up: the row's own is behind it
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('rooms.memberRemoved'))
    expect(removeMemberAction).toHaveBeenCalledWith('room-1', 'user-2')
  })

  it.each([
    ['the server says why not', () => vi.mocked(removeMemberAction).mockResolvedValue({ error: 'Not yours' }), 'Not yours'],
    ['there’s no signal', () => vi.mocked(removeMemberAction).mockRejectedValue(noSignal()), 'common.errorRetry'],
  ])('keeps them, and says so, when %s', async (_why, fail, said) => {
    fail()
    show()
    fireEvent.click(remove())
    fireEvent.click(await screen.findByRole('dialog').then(remove))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(said))
    expect(toast.success).not.toHaveBeenCalled()
    await waitFor(() => expect(remove()).toBeEnabled())
  })

  it('is only offered to who may', () => {
    show(false)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('InviteActions', () => {
  it('says when the invite is gone', async () => {
    vi.mocked(acceptInviteAction).mockResolvedValue({ error: 'It’s gone' })
    render(<InviteActions inviteId="i1" />)
    fireEvent.click(screen.getByRole('button', { name: 'invite.accept' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('It’s gone'))
    expect(toast.success).not.toHaveBeenCalled()
  })
})
