import { afterEach, expect, it } from 'vitest'
import { pinnedFoot, pinnedHeight } from '@/lib/pinned-height'

// jsdom does no layout, so each element's height is set by hand.
function add(html: string, height: number) {
  document.body.insertAdjacentHTML('beforeend', html)
  Object.defineProperty(document.body.lastElementChild, 'offsetHeight', { value: height })
}

afterEach(() => { document.body.innerHTML = '' })

it('measures the header at the top of the screen, and a phone’s bar of pages at its foot', () => {
  add('<header></header>', 61)
  add('<nav data-bottom-nav></nav>', 91)
  expect(pinnedHeight()).toBe(61)
  expect(pinnedFoot()).toBe(91)
})

it('counts nothing for a bar that isn’t shown, or isn’t there', () => {
  add('<header></header>', 55)
  expect(pinnedFoot()).toBe(0)
  add('<nav data-bottom-nav></nav>', 0) // hidden from lg up
  expect(pinnedFoot()).toBe(0)
})
