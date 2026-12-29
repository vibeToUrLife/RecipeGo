import { render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { RememberCollection } from '@/components/remember-collection'

const collection = () => document.cookie.match(/last_collection=([^;]*)/)?.[1]
// Next's own listener, there since the app was opened, before any of these: what's
// remembered by the time it asks for the page gone back to.
const asked: (string | undefined)[] = []
window.addEventListener('popstate', () => asked.push(collection()))
const back = (path: string) => {
  history.replaceState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

describe('RememberCollection', () => {
  afterEach(() => {
    history.replaceState(null, '', '/')
    document.cookie = 'last_collection=; path=/; max-age=0'
  })

  it('remembers what’s on show, for the next time the app is opened', () => {
    const { rerender } = render(<RememberCollection value="personal" />)
    expect(collection()).toBe('personal')
    rerender(<RememberCollection value="room-1" />)
    expect(collection()).toBe('room-1')
  })

  // "/" leads to the room used last. So Back from a room to your own recipes, if
  // they had to be asked for again, led to the room once more.
  it('has it be your own recipes before Back to them asks for them', () => {
    const { unmount } = render(<RememberCollection value="room-1" />)
    back('/rooms/room-1/plan')
    back('/')
    expect(asked).toEqual(['room-1', 'personal'])
    // The room's page goes as it's left, which can come first.
    render(<RememberCollection value="room-1" />).unmount()
    unmount()
    back('/')
    expect(collection()).toBe('personal')
  })
})
