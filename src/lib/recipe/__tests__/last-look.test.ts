import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EVERYTHING, keepLook, lastLook } from '@/lib/recipe/last-look'
import { NO_FILTER } from '@/lib/recipe/filter'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const soups = { q: 'miso', filter: { ...NO_FILTER, category: 'soup' as const } }

it('keeps how each list was looked at, your own and every room’s apart', () => {
  expect(lastLook('room-1')).toEqual(EVERYTHING)
  keepLook('room-1', soups)
  expect(lastLook('room-1')).toEqual(soups)
  expect(lastLook('room-2')).toEqual(EVERYTHING)
  expect(lastLook(null)).toEqual(EVERYTHING)
})

it('but only for half an hour', () => {
  keepLook(null, soups)
  vi.advanceTimersByTime(29 * 60_000)
  expect(lastLook(null)).toEqual(soups)
  vi.advanceTimersByTime(60_000)
  expect(lastLook(null)).toEqual(EVERYTHING)
})
