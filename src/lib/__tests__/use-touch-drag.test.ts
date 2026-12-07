import { describe, expect, it } from 'vitest'
import { edgeRamp, edgeSpeed } from '@/lib/use-touch-drag'

// The page scrolls under a finger carrying something only near the top (below
// what's pinned there, here 100px) and the bottom (here 700px) of the screen:
// within 15% of the 600px between them, 90px.
describe('edgeSpeed', () => {
  // px a frame, at 60 frames a second.
  const perFrame = (speed: number) => Math.abs(speed) * 16

  it('leaves the page alone with the finger well inside the screen', () => {
    expect(edgeSpeed(400, 100, 700)).toBe(0)
    expect(edgeSpeed(100 + 90, 100, 700)).toBe(0)
    expect(edgeSpeed(700 - 90, 100, 700)).toBe(0)
  })

  it('reaches a finger’s width or so in from either edge, and leaves the slots inside that alone', () => {
    expect(edgeSpeed(100 + 89, 100, 700)).toBeLessThan(0)
    expect(edgeSpeed(700 - 89, 100, 700)).toBeGreaterThan(0)
    // Never so far in that it covers the slots, on a tall screen…
    expect(edgeSpeed(100 + 97, 100, 1100)).toBe(0)
    expect(edgeSpeed(1100 - 97, 100, 1100)).toBe(0)
    expect(edgeSpeed(100 + 95, 100, 1100)).toBeLessThan(0)
    // …nor too thin to get a finger into, on a phone on its side.
    expect(edgeSpeed(100 + 55, 100, 350)).toBeLessThan(0)
    expect(edgeSpeed(350 - 55, 100, 350)).toBeGreaterThan(0)
    expect(edgeSpeed(100 + 57, 100, 350)).toBe(0)
  })

  it('heads for a slow speed where the edge begins, and faster the nearer it gets', () => {
    const start = edgeSpeed(100 + 89, 100, 700)
    expect(perFrame(start)).toBeGreaterThan(2)
    expect(perFrame(start)).toBeLessThan(6)
    const nearer = edgeSpeed(130, 100, 700)
    expect(nearer).toBeLessThan(start)
    expect(edgeSpeed(100, 100, 700)).toBeLessThan(nearer)
    // Fastest over what's pinned there, and no faster beyond.
    expect(edgeSpeed(40, 100, 700)).toBe(edgeSpeed(100, 100, 700))
  })

  it('scrolls down near the bottom the same way, no faster than at the very edge', () => {
    const slow = edgeSpeed(620, 100, 700)
    const fast = edgeSpeed(690, 100, 700)
    expect(slow).toBeGreaterThan(0)
    expect(fast).toBeGreaterThan(slow)
    expect(edgeSpeed(700, 100, 700)).toBeGreaterThan(fast)
    expect(edgeSpeed(800, 100, 700)).toBe(edgeSpeed(700, 100, 700))
    // Just as fast either way, the same distance from the edge.
    expect(edgeSpeed(620, 100, 700)).toBeCloseTo(-edgeSpeed(180, 100, 700))
    // Fast, but not so fast a day flies by unseen: under 25px a frame.
    expect(perFrame(edgeSpeed(700, 100, 700))).toBeLessThan(25)
  })
})

describe('edgeRamp', () => {
  it('gets going from standing, gently', () => {
    expect(edgeRamp(0)).toBe(0)
    expect(edgeRamp(1)).toBeGreaterThan(0)
    expect(edgeRamp(150)).toBeLessThan(0.1)
    expect(edgeRamp(300)).toBeLessThan(0.4)
    expect(edgeRamp(300)).toBeGreaterThan(edgeRamp(150))
    expect(edgeRamp(500)).toBe(1)
  })

  it('goes on speeding up the longer the finger stays, to twice as fast, and no more', () => {
    expect(edgeRamp(1000)).toBeGreaterThan(1)
    expect(edgeRamp(1500)).toBeGreaterThan(edgeRamp(1000))
    expect(edgeRamp(2000)).toBe(2)
    expect(edgeRamp(60_000)).toBe(2)
  })

  it('never runs backward', () => {
    expect(edgeRamp(-16)).toBe(0)
  })
})
