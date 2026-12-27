import { describe, it, expect } from 'vitest'
import RoomLayout from '../layout'
import { RoomRealtime } from '@/components/room-realtime'

const ROOM = '3f0c1b2a-7d4e-4c5f-8a9b-0c1d2e3f4a5b'
const layout = (roomId: string) => RoomLayout({ children: <div data-testid="child">hi</div>, params: Promise.resolve({ roomId }) })

describe('RoomLayout', () => {
  it('mounts RoomRealtime for the room and renders its children', async () => {
    const element = await layout(ROOM)

    // The layout returns a fragment: [<RoomRealtime/>, children]
    const kids = (element as { props: { children: unknown[] } }).props.children
    const realtime = kids.find(
      (c) => (c as { type?: unknown } | null)?.type === RoomRealtime,
    ) as { props: { roomId: string } } | undefined
    expect(realtime).toBeDefined()
    expect(realtime!.props.roomId).toBe(ROOM)

    const child = kids.find(
      (c) => (c as { props?: Record<string, unknown> } | null)?.props?.['data-testid'] === 'child',
    )
    expect(child).toBeDefined()
  })

  it('says there’s no such room for a link that lost a letter, rather than failing', async () => {
    for (const id of [ROOM.slice(0, -1), 'room', '']) await expect(layout(id)).rejects.toThrow('404')
  })
})
