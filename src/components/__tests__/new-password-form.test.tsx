import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const setNewPassword = vi.hoisted(() => vi.fn())
const forgetLastAccount = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/app/login/actions', () => ({ setNewPassword }))
vi.mock('@/components/signed-out-cleanup', () => ({ forgetLastAccount }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

const tokenOf = (email: string) => `e30.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.sig`
const keysOf = (email: string) => `#access_token=${tokenOf(email)}&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery`
const token = tokenOf('zoë@example.com')
const KEYS = keysOf('zoë@example.com')

// Opens the page as the link in the email does.
async function arrive(hash: string) {
  history.replaceState(null, '', `/login/new-password${hash}`)
  return load()
}
// A page load, of whatever the address is by now: the page as the server drew
// it, not knowing what's after the "#", which React then takes over.
async function load() {
  cleanup()
  vi.resetModules()
  const { page } = await import('@/lib/recover')
  const replace = vi.spyOn(page, 'replace').mockImplementation(() => {})
  const { NewPasswordForm } = await import('@/components/new-password-form')
  const container = document.body.appendChild(document.createElement('div'))
  container.innerHTML = renderToString(<NewPasswordForm />)
  expect(container).toBeEmptyDOMElement()
  render(<NewPasswordForm />, { container, hydrate: true })
  return replace
}
const save = (password: string) => {
  fireEvent.change(screen.getByLabelText('newPassword.label'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'newPassword.save' }))
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.useRealTimers())

it('says whose password it is, and takes the keys to the account out of the address', async () => {
  await arrive(KEYS)
  expect(screen.getByLabelText('login.email')).toHaveValue('zoë@example.com')
  expect(location.href).toMatch(/\/login\/new-password$/)
})

// They went to another app to think of one, and the phone let go of the page.
it('still has the form when the page is loaded anew, for an hour', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  await arrive(KEYS)
  vi.setSystemTime(Date.now() + 59 * 60 * 1000)
  for (let i = 0; i < 2; i++) {
    await load()
    expect(screen.getByLabelText('login.email')).toHaveValue('zoë@example.com')
    expect(location.href).toMatch(/\/login\/new-password$/)
  }
  setNewPassword.mockResolvedValue({ error: 'Choose another' })
  save('secret-1')
  expect(await screen.findByRole('alert')).toHaveTextContent('Choose another')
  expect(setNewPassword).toHaveBeenCalledWith({ access: token, refresh: 'r1', email: 'zoë@example.com' }, 'secret-1')

  vi.setSystemTime(Date.now() + 2 * 60 * 1000)
  await load()
  expect(screen.queryByLabelText('newPassword.label')).toBeNull()
  expect(screen.getByRole('alert')).toHaveTextContent('newPassword.noLink')
})

it('goes by a link opened just now rather than the one before it', async () => {
  await arrive(KEYS)
  location.hash = keysOf('ben@example.com')
  await load()
  expect(screen.getByLabelText('login.email')).toHaveValue('ben@example.com')
  await load()
  expect(screen.getByLabelText('login.email')).toHaveValue('ben@example.com')
})

it('sets it, and goes on to the app with nothing left of who was signed in here', async () => {
  setNewPassword.mockResolvedValue({ home: '/rooms/r1' })
  const goOn = await arrive(KEYS)
  save('secret-2')
  await waitFor(() => expect(goOn).toHaveBeenCalledWith('/rooms/r1'))
  expect(setNewPassword).toHaveBeenCalledWith({ access: token, refresh: 'r1', email: 'zoë@example.com' }, 'secret-2')
  expect(forgetLastAccount).toHaveBeenCalled()
  expect(await screen.findByRole('button', { name: 'login.wait' })).toBeDisabled()
})

it.each([
  ['what was wrong', () => setNewPassword.mockResolvedValue({ error: 'Choose another' }), 'Choose another'],
  ['that it failed when there was no answer', () => setNewPassword.mockRejectedValue(new TypeError('Failed to fetch')), 'common.errorRetry'],
])('says %s, and lets them try again', async (_what, fail, said) => {
  fail()
  const goOn = await arrive(KEYS)
  save('secret-1')
  expect(await screen.findByRole('alert')).toHaveTextContent(said)
  expect(screen.getByRole('button', { name: 'newPassword.save' })).toBeEnabled()
  expect(forgetLastAccount).not.toHaveBeenCalled()
  expect(goOn).not.toHaveBeenCalled()
})

it.each([
  ['used already, or too old', '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid', 'expired'],
  ['cut short', '#access_token=e30', 'noLink'],
  ['garbled', '#access_token=a.%25%25%25.b&refresh_token=r1', 'noLink'],
  ['not there: the page was opened by hand', '', 'noLink'],
])('has nothing to fill in with a link that’s %s, only the way back', async (_what, hash, said) => {
  await arrive(hash)
  for (let i = 0; i < 2; i++) {
    expect(screen.getByRole('alert')).toHaveTextContent(`newPassword.${said}`)
    expect(screen.queryByLabelText('newPassword.label')).toBeNull()
    expect(screen.getByRole('link', { name: 'newPassword.back' })).toHaveAttribute('href', '/login')
    await load()
  }
})
