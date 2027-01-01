import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'
import { describe, it, expect, vi } from 'vitest'
import RoomLayout from '../layout'
import { RememberCollection } from '@/components/remember-collection'
import { RoomRealtime } from '@/components/room-realtime'
import { getRoom } from '@/lib/data/rooms'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/data/rooms', () => ({ getRoom: vi.fn() }))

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

  // Opening the app leads to the room used last, which a link to somebody else's
  // used to make it forget.
  it('remembers the room as the last one used, if it’s theirs', async () => {
    const all = (node: ReactNode): ReactElement<{ children?: ReactNode }>[] =>
      Children.toArray(node).filter((n) => isValidElement<{ children?: ReactNode }>(n)).flatMap((n) => [n, ...all(n.props.children)])
    const own = all(await layout(ROOM)).find((e) => typeof e.type === 'function' && e.type.name === 'RememberRoom')!
    const remembers = () => (own.type as (props: object) => Promise<ReactElement | null>)(own.props)
    vi.mocked(getRoom).mockResolvedValueOnce({ id: ROOM } as never)
    expect(await remembers()).toMatchObject({ type: RememberCollection, props: { value: ROOM } })
    vi.mocked(getRoom).mockResolvedValueOnce(null)
    expect(await remembers()).toBeNull()
  })

  it('says there’s no such room for a link that lost a letter, rather than failing', async () => {
    for (const id of [ROOM.slice(0, -1), 'room', '']) await expect(layout(id)).rejects.toThrow('404')
  })
})
