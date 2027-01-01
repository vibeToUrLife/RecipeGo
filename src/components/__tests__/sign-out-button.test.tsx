import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { SignOutButton } from '@/components/sign-out-button'
import { page } from '@/lib/recover'
import { drafts, keepDraft } from '@/lib/recipe/drafts'
import { blankValues } from '@/lib/recipe/form-values'

vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
const forgetLastAccount = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/components/signed-out-cleanup', () => ({ forgetLastAccount }))

const open = vi.spyOn(page, 'open').mockImplementation(() => {})
const asked = vi.fn<typeof fetch>()
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', asked)
  localStorage.clear()
  keepDraft('u1', null, blankValues(null), null)
  render(<SignOutButton />)
})
afterEach(() => vi.unstubAllGlobals())
const press = () => fireEvent.click(screen.getByRole('button', { name: 'nav.signOut' }))

it('signs out, leaving nothing they were writing for whoever’s next', async () => {
  asked.mockResolvedValue(new Response(null, { status: 204 }))
  press()
  await waitFor(() => expect(open).toHaveBeenCalledWith('/login'))
  expect(asked).toHaveBeenCalledWith('/auth/sign-out', { method: 'POST' })
  expect(drafts('u1', null)).toEqual([])
  // The lists kept on the phone too, and its notifications: the login page does
  // that as well, but with the signal gone it never comes.
  expect(forgetLastAccount).toHaveBeenCalledOnce()
  expect(forgetLastAccount.mock.invocationCallOrder[0]).toBeLessThan(open.mock.invocationCallOrder[0])
})

it.each([
  ['there’s no signal', () => asked.mockRejectedValue(new TypeError('Failed to fetch'))],
  ['the server fails', () => asked.mockResolvedValue(new Response('', { status: 500 }))],
])('says so when %s, and changes nothing', async (_why, fail) => {
  fail()
  press()
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('common.errorRetry'))
  expect(open).not.toHaveBeenCalled()
  expect(drafts('u1', null)).toHaveLength(1)
  expect(forgetLastAccount).not.toHaveBeenCalled()
})
