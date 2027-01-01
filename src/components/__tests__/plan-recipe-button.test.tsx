import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { addPlanEntryAction } from '@/app/plan/actions'
import { PlanRecipeButton } from '@/components/plan-recipe-button'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), unstable_rethrow: () => {} }))
vi.mock('@/app/plan/actions', () => ({ addPlanEntryAction: vi.fn() }))
vi.mock('@/components/i18n-provider', async () => {
  const { translate } = await vi.importActual<typeof import('@/lib/i18n')>('@/lib/i18n')
  const t = (key: string, vars?: Record<string, string | number>) => translate('zh', key, vars)
  return { useT: () => t, useLocale: () => 'zh' }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const open = async (at: Date, roomId: string | null = null, servings = 2) => {
  vi.setSystemTime(at)
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const page = render(<PlanRecipeButton recipe={{ id: 'r1', room_id: roomId }} servings={servings} />)
  await user.click(screen.getByRole('button', { name: '加入计划' }))
  return { user, page, dialog: await screen.findByRole('dialog') }
}
const chosen = (dialog: HTMLElement) => within(dialog).getAllByRole('button', { pressed: true }).map((b) => b.getAttribute('aria-label') ?? b.textContent)
const add = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: '加入计划' })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.clearAllMocks()
  vi.mocked(addPlanEntryAction).mockResolvedValue({})
})
afterEach(() => vi.useRealTimers())

it('offers the next seven days, and starts at the meal that’s next', async () => {
  const { dialog, page } = await open(new Date(2026, 11, 29, 8))
  expect(within(within(dialog).getByRole('group', { name: '日期' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['今天29', '周三30', '周四31', '周五1', '周六2', '周日3', '周一4'])
  expect(chosen(dialog)).toEqual(['今天 12月29日周二', '早餐'])
  page.unmount()
  for (const [hour, meal] of [[9, '早餐'], [10, '午餐'], [13, '午餐'], [14, '晚餐'], [23, '晚餐']] as const) {
    const { dialog: later, page: next } = await open(new Date(2026, 11, 29, hour, 59))
    expect(chosen(later)[1], `${hour}:59`).toBe(meal)
    next.unmount()
  }
})

it('puts it on the plan of the room it’s in, for the day, meal and people chosen, and leads there', async () => {
  const { user, dialog } = await open(new Date(2026, 11, 29, 18), 'room-1', 3)
  await user.click(within(dialog).getByRole('button', { name: '1月2日周六' }))
  await user.click(within(dialog).getByRole('button', { name: '午餐' }))
  await user.click(within(dialog).getByRole('button', { name: '增加份量' }))
  await user.click(add(dialog))
  expect(addPlanEntryAction).toHaveBeenCalledExactlyOnceWith({ recipeId: 'r1', planDate: '2027-01-02', slot: 'lunch', servings: 4, roomId: 'room-1' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const [said, { action }] = vi.mocked(toast.success).mock.calls[0] as unknown as [string, { action: { label: string; onClick: () => void } }]
  expect([said, action.label]).toEqual(['已加入计划：1月2日周六 午餐', '去看看'])
  action.onClick()
  expect(push).toHaveBeenCalledExactlyOnceWith('/rooms/room-1/plan?week=2027-01-02')
})

it('goes on your own plan when it’s yours, and stays open when it couldn’t be added', async () => {
  vi.mocked(addPlanEntryAction).mockResolvedValueOnce({ error: '这个食谱已经不在了。' })
  const { user, dialog } = await open(new Date(2026, 11, 29, 18))
  await user.click(add(dialog))
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('这个食谱已经不在了。'))
  expect(dialog).toBeVisible()
  await user.click(add(dialog))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(addPlanEntryAction).toHaveBeenLastCalledWith({ recipeId: 'r1', planDate: '2026-12-29', slot: 'dinner', servings: 2, roomId: null })
})

it('can’t be added twice by tapping twice', async () => {
  let answer!: (a: object) => void
  vi.mocked(addPlanEntryAction).mockImplementation(() => new Promise((done) => { answer = done }))
  const { user, dialog } = await open(new Date(2026, 11, 29, 18))
  await user.click(add(dialog))
  await waitFor(() => expect(add(dialog)).toBeDisabled())
  await user.click(add(dialog))
  expect(addPlanEntryAction).toHaveBeenCalledTimes(1)
  await act(async () => answer({}))
})

// On a weak signal: closed, and opened again for another day, by the time the
// first has been added.
it('leaves the pop-up open that was opened since', async () => {
  let answer!: (a: object) => void
  vi.mocked(addPlanEntryAction).mockImplementation(() => new Promise((done) => { answer = done }))
  const { user, dialog } = await open(new Date(2026, 11, 29, 18))
  await user.click(add(dialog))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await user.click(screen.getByRole('button', { name: '加入计划' }))
  await screen.findByRole('dialog')
  await act(async () => answer({}))
  expect(toast.success).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('dialog')).toBeVisible()
})
