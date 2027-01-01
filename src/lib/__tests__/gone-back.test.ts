import { afterEach, describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { isGoneBackTo, useGoneBack } from '@/lib/gone-back'

const navigation = Object.assign(new EventTarget(), { currentEntry: { index: 0 } })
const has = (api: boolean) => { (window as { navigation?: unknown }).navigation = api ? navigation : undefined }
// The address, and which page of the tab's history it is.
const at = (path: string, index: number) => {
  window.history.replaceState(null, '', path)
  navigation.currentEntry = { index }
}
const changed = (navigationType: string) => navigation.dispatchEvent(Object.assign(new Event('currententrychange'), { navigationType }))
const popped = () => window.dispatchEvent(new PopStateEvent('popstate'))
// Puts the page up, and tells whether it was known there and then to have been gone back to.
let page: { result: { current: boolean }; unmount: () => void }
const show = () => { page = renderHook(() => { useGoneBack(); return isGoneBackTo() }); return page.result.current }

afterEach(() => {
  page.unmount()
  delete (window as { navigation?: unknown }).navigation
})

describe('useGoneBack', () => {
  it('tells a page gone back to from one opened anew', () => {
    has(false)
    at('/spin', 1)
    expect(show()).toBe(false)
    page.unmount()
    at('/recipes/1', 2)
    at('/spin', 1)
    popped()
    expect(show()).toBe(true)
    page.unmount()
    at('/spin', 3)
    expect(show()).toBe(false)
  })

  // Chrome: the router, which listened first, has the page up before the rest of
  // those who wait for popstate get to hear of it.
  it('knows before popstate, where the browser tells sooner', () => {
    has(true)
    at('/spin', 1)
    show()
    page.unmount()
    at('/recipes/1', 2)
    changed('push')
    at('/spin', 1)
    changed('traverse')
    expect(show()).toBe(true)
    popped()
    page.unmount()

    // A link to it, from the page after that.
    at('/spin', 2)
    changed('push')
    expect(show()).toBe(false)
  })

  it('tells one visit to the same address from another', () => {
    has(true)
    at('/spin', 1)
    show()
    page.unmount()
    at('/spin', 4)
    changed('traverse')
    at('/spin', 5)
    changed('push')
    expect(show()).toBe(false)
  })
})
