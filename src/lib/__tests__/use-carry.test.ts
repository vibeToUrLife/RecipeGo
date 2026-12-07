import { describe, expect, it } from 'vitest'
import { edgeRamp, edgeSpeed, flingSpeed, FLING_DECAY, FLING_MAX, FLING_SAMPLE_MS, FLING_STOP, SLOP_PX } from '@/lib/use-carry'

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

// A second finger swiping the page, let go of: how fast it glides on.
describe('flingSpeed', () => {
  // A finger going steadily from 600px down the screen at `speed` px a
  // millisecond (negative: up), seen every 16ms for `ms` ms.
  const swipe = (speed: number, ms: number) => {
    const trail = []
    for (let t = 0; t <= ms; t += 16) trail.push({ t, y: 600 + speed * t })
    return trail
  }

  it('glides on the way the finger went, as fast as it went at the end', () => {
    // Up the screen 1px a millisecond: the page goes on down, at that.
    const up = swipe(-1, 192)
    expect(flingSpeed(600, up, 600 - 192, 192)).toBeCloseTo(1, 5)
    const down = swipe(0.5, 192)
    expect(flingSpeed(600, down, 600 + 96, 192)).toBeCloseTo(-0.5, 5)
    // Slow at first and quick at the end: quick.
    const late = [{ t: 0, y: 600 }, { t: 400, y: 590 }, { t: 450, y: 540 }, { t: 500, y: 490 }]
    expect(flingSpeed(600, late, 490, 500)).toBeCloseTo(1, 1)
  })

  it('doesn’t glide after a tap, or a swipe that stopped first', () => {
    expect(flingSpeed(600, [{ t: 0, y: 600 }, { t: 30, y: 600 - SLOP_PX }], 600 - SLOP_PX, 40)).toBe(0)
    const stopped = swipe(-1, 192)
    expect(flingSpeed(600, stopped, 600 - 192, 192 + FLING_SAMPLE_MS + 1)).toBe(0)
  })

  it('doesn’t glide for a crawl', () => {
    // 20px in 2s: a swipe, but too slow to send the page anywhere.
    expect(flingSpeed(600, swipe(-FLING_STOP / 2, 2000), 600 - 20, 2000)).toBe(0)
  })

  it('makes out no fling from two moves close together, nor a wild one from a flick', () => {
    // 12px in 2ms is no 6px a millisecond.
    expect(flingSpeed(600, [{ t: 0, y: 600 }], 588, 2)).toBeCloseTo(12 / 16, 5)
    expect(flingSpeed(600, swipe(-20, 64), 600 - 20 * 64, 64)).toBe(FLING_MAX)
    expect(flingSpeed(600, swipe(20, 64), 600 + 20 * 64, 64)).toBe(-FLING_MAX)
  })

  it('glides a little way, not off down the week: under 900px at the fastest', () => {
    // The sum of a millisecond's worth at a time, slowing as it goes.
    let speed = FLING_MAX
    let gone = 0
    while (speed >= FLING_STOP) {
      gone += speed
      speed *= FLING_DECAY
    }
    expect(gone).toBeGreaterThan(500)
    expect(gone).toBeLessThan(900)
  })
})
