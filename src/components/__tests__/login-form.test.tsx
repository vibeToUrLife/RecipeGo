import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { login, signup } from '@/app/login/actions'
import { signInWithGoogle } from '@/app/login/oauth'
import { LoginForm } from '@/components/login-form'

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/app/login/actions', () => ({ login: vi.fn(), signup: vi.fn() }))
vi.mock('@/app/login/oauth', () => ({ signInWithGoogle: vi.fn() }))
vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))

const email = () => screen.getByLabelText('login.email')
const password = () => screen.getByLabelText('login.password')
const fill = () => {
  fireEvent.change(email(), { target: { value: 'ana@example.com' } })
  fireEvent.change(password(), { target: { value: 'secret-1' } })
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const sent = (action: typeof login) => Object.fromEntries(vi.mocked(action).mock.calls[0][0])

beforeEach(() => vi.resetAllMocks())

describe('LoginForm', () => {
  it('sends what was typed, and the page to go on to', async () => {
    vi.mocked(login).mockResolvedValue({})
    render(<LoginForm next="/plan" />)
    fill()
    press('login.logIn')
    await waitFor(() => expect(login).toHaveBeenCalledTimes(1))
    expect(sent(login)).toMatchObject({ email: 'ana@example.com', password: 'secret-1', next: '/plan' })
    expect(signup).not.toHaveBeenCalled()
  })

  it.each([
    ['says what was wrong', () => vi.mocked(login).mockResolvedValue({ error: 'Wrong password' }), 'Wrong password'],
    ['says it failed when there was no answer', () => vi.mocked(login).mockRejectedValue(new TypeError('Failed to fetch')), 'login.failed'],
  ])('%s, keeping the email', async (_what, fail, said) => {
    fail()
    render(<LoginForm next={null} />)
    fill()
    press('login.logIn')
    expect(await screen.findByRole('alert')).toHaveTextContent(said)
    expect(email()).toHaveValue('ana@example.com')
    expect(screen.getByRole('button', { name: 'login.logIn' })).toBeEnabled()
  })

  it('holds every button until it’s answered, and says it’s busy', async () => {
    let answer!: (a: { message: string }) => void
    vi.mocked(signup).mockImplementation(() => new Promise((r) => { answer = r }))
    render(<LoginForm next={null} />)
    fill()
    press('login.signUp')
    const busy = await screen.findByRole('button', { name: 'login.wait' })
    expect(screen.getAllByRole('button').every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
    fireEvent.click(busy)
    expect(signup).toHaveBeenCalledTimes(1)
    await act(async () => answer({ message: 'Check your email' }))
    expect(screen.getByRole('status')).toHaveTextContent('Check your email')
  })

  it('goes to Google without an email or password', async () => {
    vi.mocked(signInWithGoogle).mockResolvedValue({})
    render(<LoginForm next="/plan" />)
    expect(screen.getByRole('button', { name: 'login.continueGoogle' })).toHaveAttribute('formnovalidate')
    fill() // jsdom doesn't know formnovalidate
    press('login.continueGoogle')
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalledTimes(1))
    expect(sent(signInWithGoogle).next).toBe('/plan')
  })

  it('starts with what there is to say, until something newer', async () => {
    vi.mocked(login).mockResolvedValue({ error: 'Wrong password' })
    render(<LoginForm next={null} notice="That link has expired" />)
    expect(screen.getByRole('status')).toHaveTextContent('That link has expired')
    fill()
    press('login.logIn')
    await screen.findByRole('alert')
    expect(screen.queryByRole('status')).toBeNull()
  })
})
