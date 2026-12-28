// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { loginFor, returnTo, roomLinkIn } from '@/lib/return-to'

describe('returnTo', () => {
  it.each(['/plan', '/plan?week=2026-07-06', '/rooms/r1/shopping-list', '/recipes/new?room=r1', '/loginesque'])('goes back to %s', (page) => {
    expect(returnTo(page)).toBe(page)
  })

  it('leaves out what Next adds when it fetches a page for a link', () => {
    expect(returnTo('/plan?week=2026-07-06&_rsc=1a2b3')).toBe('/plan?week=2026-07-06')
    expect(returnTo('/plan?_rsc=1a2b3')).toBe('/plan')
  })

  it.each([
    'https://else.where/', '//else.where', '/\\else.where', '/\t/else.where', '\\\\else.where', '/x/..//else.where', '/.//else.where',
    'javascript:alert(1)', 'plan', '', null, undefined, ['/plan'],
  ])('won’t be sent to %j', (elsewhere) => {
    expect(returnTo(elsewhere)).toBeNull()
  })

  it.each(['/', '/?launch', '/login', '/login?next=/plan', '/auth/callback?code=1', '/api/import-recipe'])('has nothing to go back to at %s', (page) => {
    expect(returnTo(page)).toBeNull()
    expect(loginFor(page)).toBe('/login')
  })
})

describe('roomLinkIn', () => {
  const token = '22222222-2222-4222-8222-222222222222'
  it('picks out a room’s invite link, and nothing else', () => {
    expect(roomLinkIn(returnTo(`/join/${token}`))).toBe(token)
    for (const page of ['/plan', `/rooms/${token}`, `/join/${token}/x`, '/join/me', null]) expect(roomLinkIn(page)).toBeUndefined()
  })
})
