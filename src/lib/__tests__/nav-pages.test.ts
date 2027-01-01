import { describe, expect, it } from 'vitest'
import { isPage, navPages, samePage } from '@/lib/nav-pages'

describe('samePage', () => {
  it.each(['/plan', '/cook', '/shopping-list', '/spin'])('leads from one’s %s to the other’s', (page) => {
    expect(samePage(page, 'r1')).toBe(`/rooms/r1${page}`)
    expect(samePage(`/rooms/r1${page}`, 'r2')).toBe(`/rooms/r2${page}`)
    expect(samePage(`/rooms/r1${page}`, null)).toBe(page)
  })

  it('leads from the plan to the plan on the same week', () => {
    expect(samePage('/plan', 'r1', '2027-01-04')).toBe('/rooms/r1/plan?week=2027-01-04')
    expect(samePage('/rooms/r1/plan', 'r2', '2027-01-04')).toBe('/rooms/r2/plan?week=2027-01-04')
    expect(samePage('/rooms/r1/plan', null, '2027-01-04')).toBe('/plan?week=2027-01-04')
    expect(samePage('/plan', 'r1', null)).toBe('/rooms/r1/plan')
    expect(samePage('/plan', 'r1', 'a&b=#')).toBe('/rooms/r1/plan?week=a%26b%3D%23') // whatever's in the address
    for (const page of ['/cook', '/shopping-list', '/', '/recipes/9']) expect(samePage(page, 'r1', '2027-01-04'), page).not.toContain('week')
  })

  it('leads from the recipes to the recipes', () => {
    expect(samePage('/', 'r1')).toBe('/rooms/r1')
    expect(samePage('/rooms/r1', 'r2')).toBe('/rooms/r2')
    expect(samePage('/rooms/r1', null)).toBe('/?home=1') // "/" alone would go to the room used last
  })

  it('leads from members to members, which only rooms have', () => {
    expect(samePage('/rooms/r1/members', 'r2')).toBe('/rooms/r2/members')
    expect(samePage('/rooms/r1/members', null)).toBe('/?home=1')
  })

  it.each(['/recipes/9', '/recipes/9/edit', '/recipes/new', '/recipes/9/cook', '/rooms', '/plan/', '/planning', '/rooms/r1/nothing'])('leads to its recipes from a page the others don’t have: %s', (page) => {
    expect(samePage(page, 'r2')).toBe('/rooms/r2')
    expect(samePage(page, null)).toBe('/?home=1')
  })

  it('stays where it is for the one they’re in', () => {
    for (const room of ['r1', null]) {
      for (const page of navPages(room)) expect(isPage(page, samePage(page.href.split('?')[0], room).split('?')[0])).toBe(true)
    }
  })
})
