import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getWeekPlan } from '@/lib/data/meal-plan'

vi.mock('@/lib/data/meal-plan', () => ({ getWeekPlan: vi.fn(async () => []) }))
vi.mock('@/lib/data/recipes', () => ({ listLibraryRecipes: async () => [] }))
vi.mock('@/lib/data/pantry', () => ({ isAnyToUseUp: async () => false }))
vi.mock('@/lib/data/profile', () => ({ getWeekStartsOn: async () => 1 }))
vi.mock('@/lib/data/rooms', () => ({ getRoom: async (id: string) => ({ id, name: 'Home' }) }))
vi.mock('@/lib/today', () => ({ thisWeekISO: async () => '2026-12-28' }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (key: string) => key }))
vi.mock('@/components/app-nav', () => ({ AppNav: () => null }))
vi.mock('@/components/week-planner', () => ({
  WeekPlanner: ({ weekStartISO, todayWeekISO }: { weekStartISO: string; todayWeekISO: string }) => <p>{`${weekStartISO}, this week ${todayWeekISO}`}</p>,
}))
import RoomPlanPage from '@/app/rooms/[roomId]/plan/page'
import PlanPage from '../page'

beforeEach(() => vi.mocked(getWeekPlan).mockClear())

// It opened on the week last looked at, for a week after: on next week's, every
// time, once they'd had a look at that. And it went there by way of a page with
// nothing on it, black in dark mode.
describe.each([['your own', null], ['a room’s', 'r1']])('the plan, %s', (_whose, roomId) => {
  const open = async (week?: string) => {
    const searchParams = Promise.resolve({ week })
    render(roomId ? await RoomPlanPage({ params: Promise.resolve({ roomId }), searchParams }) : await PlanPage({ searchParams }))
    return screen.getByText(/this week/).textContent
  }

  it('opens on this week', async () => {
    expect(await open()).toBe('2026-12-28, this week 2026-12-28')
    expect(vi.mocked(getWeekPlan).mock.calls[0].slice(0, 2).filter(Boolean)).toEqual(['2026-12-28', roomId].filter(Boolean))
  })

  it('opens on the week its address asks for, by any of its days', async () => {
    expect(await open('2027-01-07')).toBe('2027-01-04, this week 2026-12-28')
    expect(vi.mocked(getWeekPlan).mock.calls[0][0]).toBe('2027-01-04')
  })
})
