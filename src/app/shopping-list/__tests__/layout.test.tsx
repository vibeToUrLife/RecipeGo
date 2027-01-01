import { describe, it, expect, vi } from 'vitest'
import ShoppingListLayout from '../layout'
import { OwnRealtime } from '@/components/room-realtime'

vi.mock('server-only', () => ({}))

describe('ShoppingListLayout', () => {
  it('mounts OwnRealtime and renders its children', () => {
    const element = ShoppingListLayout({ children: <div data-testid="child">hi</div> })

    // The layout returns a fragment: [<OwnRealtime/>, children]
    const kids = (element as { props: { children: unknown[] } }).props.children
    expect(kids.some((c) => (c as { type?: unknown } | null)?.type === OwnRealtime)).toBe(true)

    const child = kids.find(
      (c) => (c as { props?: Record<string, unknown> } | null)?.props?.['data-testid'] === 'child',
    )
    expect(child).toBeDefined()
  })
})
