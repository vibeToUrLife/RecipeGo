import { describe, expect, it } from 'vitest'
import { edgeBoost, edgeSpeed } from '@/lib/use-touch-drag'

// The page scrolls under a finger carrying something only near the top (below
// what's pinned there, here 100px) and the bottom (here 800px) of the screen:
// within a fifth of the 700px between them, 140px.
describe('edgeSpeed', () => {
  // px a frame, at 60 frames a second.
  const perFrame = (speed: number) => Math.abs(speed) * 16

  it('leaves the page alone with the finger well inside the screen', () => {
    expect(edgeSpeed(450, 100, 800)).toBe(0)
    expect(edgeSpeed(100 + 140, 100, 800)).toBe(0)
    expect(edgeSpeed(800 - 140, 100, 800)).toBe(0)
  })

  it('reaches a fifth of the way in from either edge, not just a strip at the very edge', () => {
    expect(edgeSpeed(100 + 139, 100, 800)).toBeLessThan(0)
    expect(edgeSpeed(800 - 139, 100, 800)).toBeGreaterThan(0)
    // And a fair way in even when there's little screen to scroll (a phone on
    // its side): 88px, more than a fifth of 300.
    expect(edgeSpeed(100 + 87, 100, 400)).toBeLessThan(0)
    expect(edgeSpeed(400 - 87, 100, 400)).toBeGreaterThan(0)
    expect(edgeSpeed(100 + 88, 100, 400)).toBe(0)
  })

  it('gets going at once, a few px a frame as soon as the finger is near, not one', () => {
    expect(perFrame(edgeSpeed(239, 100, 800))).toBeGreaterThanOrEqual(3)
    expect(perFrame(edgeSpeed(661, 100, 800))).toBeGreaterThanOrEqual(3)
  })

  it('scrolls up near the top, faster the nearer it gets, and fastest over what’s pinned there', () => {
    const slow = edgeSpeed(220, 100, 800)
    const fast = edgeSpeed(110, 100, 800)
    expect(slow).toBeLessThan(0)
    expect(fast).toBeLessThan(slow)
    expect(edgeSpeed(100, 100, 800)).toBeLessThan(fast)
    expect(edgeSpeed(40, 100, 800)).toBe(edgeSpeed(100, 100, 800))
  })

  it('scrolls down near the bottom the same way, no faster than at the very edge', () => {
    const slow = edgeSpeed(680, 100, 800)
    const fast = edgeSpeed(790, 100, 800)
    expect(slow).toBeGreaterThan(0)
    expect(fast).toBeGreaterThan(slow)
    expect(edgeSpeed(800, 100, 800)).toBeGreaterThan(fast)
    expect(edgeSpeed(900, 100, 800)).toBe(edgeSpeed(800, 100, 800))
    // Just as fast either way, the same distance from the edge.
    expect(edgeSpeed(680, 100, 800)).toBeCloseTo(-edgeSpeed(220, 100, 800))
    // Fast, but not so fast a day flies by unseen: under 25px a frame.
    expect(perFrame(edgeSpeed(800, 100, 800))).toBeLessThan(25)
  })
})

describe('edgeBoost', () => {
  it('speeds up the longer the finger stays at the edge, to twice as fast, and no more', () => {
    expect(edgeBoost(0)).toBe(1)
    expect(edgeBoost(500)).toBeGreaterThan(1)
    expect(edgeBoost(1000)).toBeGreaterThan(edgeBoost(500))
    expect(edgeBoost(1500)).toBe(2)
    expect(edgeBoost(60_000)).toBe(2)
  })

  it('never slows it below its own speed', () => {
    expect(edgeBoost(-16)).toBe(1)
  })
})
