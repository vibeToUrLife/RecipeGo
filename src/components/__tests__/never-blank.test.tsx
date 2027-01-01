import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const recover = vi.hoisted(() => ({ reload: vi.fn(() => true) }))
vi.mock('@/lib/recover', () => ({ reloadToRecover: recover.reload }))

import { NeverBlank } from '@/components/never-blank'

let shown: ReturnType<typeof render>
const page = (html: string) => { document.getElementById('page')!.innerHTML = html }
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  document.body.innerHTML = '<div id="page"><main>Plan</main></div>'
  shown = render(<NeverBlank />)
})
afterEach(() => { vi.useRealTimers() })

it('loads a page again that opened with nothing on it', async () => {
  page('<!--$--><!--/$-->')
  await pass(1999)
  expect(recover.reload).not.toHaveBeenCalled()
  await pass(1)
  expect(recover.reload).toHaveBeenCalledTimes(1)
})

it('counts from when it went blank, however much goes on around it', async () => {
  page('')
  await pass(1500)
  document.body.append(document.createElement('div')) // a message at the foot, say
  await pass(500)
  expect(recover.reload).toHaveBeenCalledTimes(1)
})

it('leaves one page passing on to another alone', async () => {
  page('')
  await pass(1500)
  page('<main>Shopping list</main>')
  await pass(20_000)
  expect(recover.reload).not.toHaveBeenCalled()
  page('') // and starts afresh the next time
  await pass(1999)
  expect(recover.reload).not.toHaveBeenCalled()
})

it('keeps trying when it has been loaded again too often just now', async () => {
  recover.reload.mockReturnValue(false)
  page('')
  await pass(2000)
  recover.reload.mockReturnValue(true)
  await pass(9999)
  expect(recover.reload).toHaveBeenCalledTimes(1)
  await pass(1)
  expect(recover.reload).toHaveBeenCalledTimes(2)
  await pass(60_000)
  expect(recover.reload).toHaveBeenCalledTimes(2)
})

it('stops with the app', async () => {
  page('')
  await pass(100)
  shown.unmount()
  await pass(20_000)
  page('<p></p>')
  await pass(20_000)
  expect(recover.reload).not.toHaveBeenCalled()
})

// Without one, a page would be taken for a blank one, and loaded again and again.
it('has a <main> on every page, and wherever one loads or fails', () => {
  const files = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
    .filter((file) => /(^|\/)(page|loading|error|global-error|not-found)\.tsx$/.test(file))
  expect(files.length).toBeGreaterThan(30)
  const source = (...file: string[]) => readFileSync(join('src', ...file), 'utf8')
  const inside = { '<LoginCard': 'login-card.tsx', '<CookMode': 'cook-mode.tsx', '<PageSkeleton': 'skeletons.tsx' }
  for (const file of Object.values(inside)) expect(source('components', file)).toContain('<main')
  const ones = ['<main', ...Object.keys(inside)]
  expect(files.filter((file) => !ones.some((one) => source('app', file).includes(one)))).toEqual([])
})

// It leaves the screen empty until the next page is there, under a loading
// screen: <GoOn> doesn't. From an action, and in the proxy, it's all right.
it('has no page that leads on to another with redirect()', () => {
  const pages = readdirSync('src/app', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'))
  expect(pages.length).toBeGreaterThan(30)
  expect(pages.filter((file) => /redirect\(/i.test(readFileSync(join('src/app', file), 'utf8')))).toEqual([])
})
