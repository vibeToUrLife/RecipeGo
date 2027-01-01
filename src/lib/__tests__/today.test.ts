// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const request = { cookie: undefined as string | undefined, header: null as string | null }
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === 'time_zone' && request.cookie ? { value: request.cookie } : undefined) }),
  headers: async () => ({ get: (name: string) => (name === 'x-vercel-ip-timezone' ? request.header : null) }),
}))
import { mealNow, thisWeekISO, todayISO } from '@/lib/today'

beforeEach(() => {
  request.cookie = undefined
  request.header = null
  vi.useFakeTimers()
  vi.setSystemTime('2026-12-27T23:30:00Z') // Sunday night; Monday morning, 7:30, in Kuala Lumpur
})
afterEach(() => vi.useRealTimers())

it('goes by the day it is where the person is', async () => {
  request.cookie = 'Asia/Kuala_Lumpur'
  expect([await todayISO(), await thisWeekISO(1)]).toEqual(['2026-12-28', '2026-12-28'])
  request.cookie = 'America/New_York'
  expect([await todayISO(), await thisWeekISO(1)]).toEqual(['2026-12-27', '2026-12-21'])
})

it('goes by where they seem to be until the phone has said', async () => {
  request.header = 'Asia/Kuala_Lumpur'
  expect(await thisWeekISO(1)).toBe('2026-12-28')
  request.cookie = 'America/New_York'
  expect(await thisWeekISO(1)).toBe('2026-12-21')
})

it('makes do with the server’s day when it can’t tell', async () => {
  expect(await thisWeekISO(1)).toBe('2026-12-21')
  request.cookie = 'Middle/Earth'
  expect(await thisWeekISO(1)).toBe('2026-12-21')
})

it('starts the week on the day they chose', async () => {
  request.cookie = 'Asia/Kuala_Lumpur'
  expect(await thisWeekISO(0)).toBe('2026-12-27')
})

it('knows which meal is next there', async () => {
  const at = async (zone: string) => { request.cookie = zone; return mealNow() }
  expect(await at('Asia/Kuala_Lumpur')).toBe('breakfast') // 7:30
  expect(await at('Pacific/Auckland')).toBe('lunch') // 12:30
  expect(await at('America/New_York')).toBe('dinner') // 18:30, the day before
  // Midnight is the start of a day, not the end of one.
  vi.setSystemTime('2026-12-27T16:10:00Z')
  expect([await at('Asia/Kuala_Lumpur'), await todayISO()]).toEqual(['breakfast', '2026-12-28'])
})
