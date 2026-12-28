import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string) => k }))
vi.mock('@/lib/data/rooms', () => ({
  createRoom: vi.fn(async () => 'new-room'), renameRoom: vi.fn(), deleteRoom: vi.fn(), leaveRoom: vi.fn(),
  inviteToRoom: vi.fn(), acceptInvite: vi.fn(async () => 'room-1'), declineInvite: vi.fn(),
  renewRoomLink: vi.fn(async () => 'token-1'), stopRoomLink: vi.fn(), joinByLink: vi.fn(async () => 'room-1'),
}))
vi.mock('@/lib/push/send', () => ({ notifyInvitee: vi.fn(), notifyRoom: vi.fn() }))
vi.mock('@/lib/data/photos', () => ({ photosOf: vi.fn(async () => ['u1/a.jpg', 'u2/b.jpg']), clearUnusedPhotos: vi.fn() }))
import { revalidatePath } from 'next/cache'
import { clearUnusedPhotos, photosOf } from '@/lib/data/photos'
import { acceptInvite, createRoom, deleteRoom, inviteToRoom, joinByLink, leaveRoom, renameRoom, renewRoomLink, stopRoomLink } from '@/lib/data/rooms'
import { notifyInvitee, notifyRoom } from '@/lib/push/send'
import {
  acceptInviteAction, createRoomAction, declineInviteAction, deleteRoomAction, inviteAction, joinByLinkAction, leaveRoomAction, renameRoomAction,
  roomLinkAction, stopRoomLinkAction,
} from '@/app/rooms/actions'

beforeEach(() => vi.clearAllMocks())
// Where a redirect is off to, and whether in place of the page it was on.
const goesTo = async (action: Promise<unknown>) => {
  const { digest = '' } = await action.then(() => ({ digest: undefined }), (e: { digest?: string }) => e)
  return digest.split(';').slice(1, 3)
}

describe('naming a room', () => {
  it('makes one, and opens it', async () => {
    expect((await goesTo(createRoomAction('  Southbay  ')))[1]).toBe('/rooms/new-room')
    expect(createRoom).toHaveBeenCalledWith('Southbay')
  })

  it.each([['nothing but spaces', '   ', 'rooms.nameNeeded'], ['far too much', 'x'.repeat(101), 'rooms.nameTooLong']])(
    'won’t have %s for a name', async (_what, name, error) => {
      expect(await createRoomAction(name)).toEqual({ error })
      expect(await renameRoomAction('room-1', name)).toEqual({ error })
      expect(createRoom).not.toHaveBeenCalled()
      expect(renameRoom).not.toHaveBeenCalled()
    })
})

describe('the way out of a room', () => {
  it('goes to the list of rooms in place of the room, for Back not to find it gone', async () => {
    expect(await goesTo(leaveRoomAction('room-1'))).toEqual(['replace', '/rooms'])
    expect(leaveRoom).toHaveBeenCalledWith('room-1')
    expect(await goesTo(deleteRoomAction('room-1'))).toEqual(['replace', '/rooms'])
    expect(deleteRoom).toHaveBeenCalledWith('room-1')
  })

  // Its recipes go with it, so they have to be asked for their photos before.
  it('deletes the photos of a deleted room’s recipes', async () => {
    await goesTo(leaveRoomAction('room-1'))
    expect(clearUnusedPhotos).not.toHaveBeenCalled()
    await goesTo(deleteRoomAction('room-1'))
    expect(photosOf).toHaveBeenCalledWith({ room: 'room-1' })
    expect(vi.mocked(photosOf).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(deleteRoom).mock.invocationCallOrder[0])
    expect(vi.mocked(clearUnusedPhotos).mock.calls).toEqual([[['u1/a.jpg', 'u2/b.jpg']]])
    vi.mocked(deleteRoom).mockRejectedValueOnce(new Error('down'))
    await expect(deleteRoomAction('room-1')).rejects.toThrow('down')
    expect(clearUnusedPhotos).toHaveBeenCalledTimes(1)
  })
})

describe('invites', () => {
  it('says when they’re in the room already, rather than that one was sent', async () => {
    vi.mocked(inviteToRoom).mockResolvedValue('member')
    expect(await inviteAction('room-1', 'ana@example.com')).toEqual({ error: 'invite.alreadyMember' })
    expect(notifyInvitee).not.toHaveBeenCalled()
    vi.mocked(inviteToRoom).mockResolvedValue('invited')
    expect(await inviteAction('room-1', 'ana@example.com')).toEqual({})
  })

  it('tells the phone of whoever is invited', async () => {
    vi.mocked(inviteToRoom).mockResolvedValue('invited')
    await inviteAction('room-1', 'ana@example.com')
    expect(vi.mocked(notifyInvitee).mock.calls).toEqual([['room-1', 'ana@example.com']])
  })

  it('goes into the room once accepted, and tells the others there', async () => {
    expect((await goesTo(acceptInviteAction('i1')))[1]).toBe('/rooms/room-1')
    expect(acceptInvite).toHaveBeenCalledWith('i1')
    expect(vi.mocked(notifyRoom).mock.calls).toEqual([[{ roomId: 'room-1', change: { kind: 'joined' } }]])
  })

  // It's counted in every page's menu, not just on the page of rooms.
  it('takes a declined one off every page', async () => {
    expect(await declineInviteAction('i1')).toEqual({})
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('refuses what isn’t an address', async () => {
    expect(await inviteAction('room-1', 'ana')).toEqual({ error: 'invite.badEmail' })
    expect(inviteToRoom).not.toHaveBeenCalled()
  })

  // Withdrawn since the page was opened: "please try again" never helped.
  it('says an invite is gone, and shows the page without it', async () => {
    vi.mocked(acceptInvite).mockRejectedValue(Object.assign(new Error('invite not found or already handled'), { code: 'P0001' }))
    expect(await acceptInviteAction('i1')).toEqual({ error: 'invite.gone' })
    expect(revalidatePath).toHaveBeenCalled()
    expect(notifyRoom).not.toHaveBeenCalled()
  })

  it('leaves anything else that goes wrong for the page to report', async () => {
    vi.mocked(acceptInvite).mockRejectedValue(new Error('the database had a moment'))
    await expect(acceptInviteAction('i1')).rejects.toThrow('the database had a moment')
  })
})

describe('a room’s invite link', () => {
  it('is made to send, and stopped', async () => {
    expect(await roomLinkAction('room-1')).toEqual({ token: 'token-1' })
    expect(renewRoomLink).toHaveBeenCalledWith('room-1')
    expect(await stopRoomLinkAction('room-1')).toEqual({})
    expect(stopRoomLink).toHaveBeenCalledWith('room-1')
  })

  it('lets in whoever has it, and tells the others there', async () => {
    expect((await goesTo(joinByLinkAction('token-1')))[1]).toBe('/rooms/room-1')
    expect(joinByLink).toHaveBeenCalledWith('token-1')
    expect(vi.mocked(notifyRoom).mock.calls).toEqual([[{ roomId: 'room-1', change: { kind: 'joined' } }]])
  })

  it('says so when it no longer works', async () => {
    vi.mocked(joinByLink).mockRejectedValueOnce(Object.assign(new Error('this link no longer works'), { code: 'P0001' }))
    expect(await joinByLinkAction('token-1')).toEqual({ error: 'join.over' })
    vi.mocked(joinByLink).mockRejectedValueOnce(new Error('the database had a moment'))
    await expect(joinByLinkAction('token-1')).rejects.toThrow('the database had a moment')
    expect(notifyRoom).not.toHaveBeenCalled()
  })
})
