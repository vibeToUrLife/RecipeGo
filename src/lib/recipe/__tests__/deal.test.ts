import { describe, expect, it } from 'vitest'
import { CARDS, deal } from '@/lib/recipe/deal'

const some = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`)

// The same chances every time: a small generator of its own.
function chances(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

describe('deal', () => {
  it('deals three different ones, or as many as there are', () => {
    for (const n of [0, 1, 2, 3, 4, 300]) {
      const cards = deal(some(n))
      expect(cards).toHaveLength(Math.min(CARDS, n))
      expect(new Set(cards).size).toBe(cards.length)
      expect(some(n)).toEqual(expect.arrayContaining(cards))
    }
  })

  it('leaves out what’s been seen while there are others', () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(deal(some(6), ['r1', 'r4', 'r0'], chances(seed)).sort()).toEqual(['r2', 'r3', 'r5'])
    }
  })

  it('makes up the number with what was seen longest ago', () => {
    expect(deal(some(4), ['r3', 'r0', 'r2']).sort()).toEqual(['r0', 'r1', 'r3'])
    expect(deal(some(3), ['r2', 'r1', 'r0']).sort()).toEqual(['r0', 'r1', 'r2'])
    // One that isn't there any more, or isn't among those chosen, is no card.
    expect(deal(some(2), ['gone', 'r1'])).toHaveLength(2)
  })

  it('shows every recipe once before any of them twice, whichever card is turned over', () => {
    for (const n of [3, 4, 5, 7, 60]) {
      const random = chances(n), ids = some(n)
      let seen: string[] = []
      const shown: string[] = []
      for (let draw = 0; draw < n * 2; draw++) {
        const cards = deal(ids, seen, random)
        const turned = cards[Math.floor(random() * cards.length)]
        shown.push(turned)
        seen = [...seen.filter((id) => id !== turned), turned]
      }
      // With three on the table and only one turned over, the last two of a round
      // can have company, and that may be picked instead.
      expect(new Set(shown.slice(0, n - 2)).size, `${n} recipes`).toBe(n - 2)
    }
  })

  it('gives each the same chance, and in any place', () => {
    const random = chances(7), times = new Map<string, number[]>(some(10).map((id) => [id, [0, 0, 0]]))
    for (let i = 0; i < 30_000; i++) deal(some(10), [], random).forEach((id, place) => { times.get(id)![place]++ })
    for (const [id, places] of times) for (const n of places) expect(Math.abs(n - 3000), id).toBeLessThan(250)
  })

  it('takes a chance of exactly 1', () => {
    expect(deal(some(5), [], () => 1).every((id) => some(5).includes(id))).toBe(true)
  })
})
