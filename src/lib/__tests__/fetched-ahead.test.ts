import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { callOffFor, fetchAhead, fetchPage, isAhead, isPage } from '@/lib/fetched-ahead'

// As Next.js asks: for what a link leads to, or (tree) for how that page is put together.
const ahead = { headers: { rsc: '1', 'next-router-prefetch': '1' } }
const tree = { headers: { ...ahead.headers, 'next-router-segment-prefetch': '/_tree' } }
// And for a page itself.
const page = { headers: { rsc: '1' } }

// A request that's answered when the test says so, and stops when told to.
const requests: { url: string; signal?: AbortSignal; answer: (res: Response) => void; fail: (e: unknown) => void }[] = []
const network = ((input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((answer, fail) => {
  requests.push({ url: String(input), signal: init!.signal ?? undefined, answer, fail })
})) as typeof fetch

const ask = (address: string, init = ahead) => {
  const asked = { state: 'waiting', response: null as Response | null }
  fetchAhead(network, new URL(address, location.href), init).then(
    (response) => Object.assign(asked, { state: 'came', response }),
    () => { asked.state = 'failed' },
  )
  return asked
}
const settle = () => new Promise((r) => setTimeout(r, 0))
// Next.js asks for the page at `address`, and is answered when the test says so.
const open = (address: string) => {
  const opened = fetchPage(network, new URL(address, location.href), page)
  opened.catch(() => {})
  const { answer } = requests.at(-1)!
  return async () => { answer(new Response('the page')); await opened }
}

const tap = (html: string, on = 'a', isTrusted = true) => {
  document.body.innerHTML = html
  callOffFor({ target: document.querySelector(on), isTrusted })
}

beforeEach(() => { requests.length = 0 })
afterEach(async () => {
  vi.useRealTimers()
  for (const { fail } of requests) fail(new TypeError('gone'))
  await settle()
})

it('tells what is fetched ahead from everything else', () => {
  expect(isAhead(ahead)).toBe(true)
  expect(isAhead(tree)).toBe(true)
  expect(isAhead({ headers: { rsc: '1' } })).toBe(false) // a tap
  expect(isAhead({ method: 'POST' })).toBe(false)
  expect(isAhead()).toBe(false)
  expect([page, ahead, tree, { method: 'POST' }, undefined].map(isPage)).toEqual([true, false, false, false, false])
})

describe('a tap on a link', () => {
  it('calls off what is still being fetched ahead for the page it leads to', async () => {
    const list = ask('/shopping-list?_rsc=1')
    tap('<a href="/shopping-list"><svg><path/></svg></a>', 'path')
    // Before anything else can run: Next.js hears of the tap right after.
    await Promise.resolve().then(() => {}).then(() => {})
    expect(list.state).toBe('failed')
    expect(requests[0].signal!.aborted).toBe(true)
  })

  it('calls off an answer that has only come in part, too', async () => {
    const plan = ask('/plan?_rsc=1')
    requests[0].answer(new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(3)) })))
    await settle()
    expect(plan.state).toBe('waiting')
    tap('<a href="/plan?week=2027-01-04">next week</a>')
    await settle()
    expect(plan.state).toBe('failed')
  })

  it('calls off that of the pages next to it, which bring what is around them all', async () => {
    const plan = ask('/rooms/r1/plan?_rsc=1')
    const mine = ask('/plan?_rsc=2')
    tap('<a href="/rooms/r1/members">Members</a>')
    await settle()
    expect(plan.state).toBe('failed')
    expect(mine.state).toBe('waiting')
  })

  it('leaves how the page is put together alone, as it doesn’t wait for that', async () => {
    const asked = ask('/cook?_rsc=1', tree)
    tap('<a href="/cook">Cook</a>')
    await settle()
    expect(asked.state).toBe('waiting')
  })

  it('is no reason to call anything off when it leads nowhere, or a script does it', async () => {
    const asked = ask('/cook?_rsc=1')
    tap('<button><a>no address</a></button>')
    tap('<a href="mailto:someone@lab.test">write</a>')
    tap('<a href="/cook">Cook</a>', 'a', false)
    callOffFor({ target: null, isTrusted: true })
    callOffFor({ target: document, isTrusted: true })
    await settle()
    expect(asked.state).toBe('waiting')
  })

  it('changes nothing once it has come', async () => {
    const cook = ask('/cook?_rsc=1')
    requests[0].answer(new Response('the page'))
    await settle()
    tap('<a href="/cook">Cook</a>')
    await settle()
    expect(cook.state).toBe('came')
    expect(requests[0].signal!.aborted).toBe(false)
    expect(await cook.response!.text()).toBe('the page')
  })
})

describe('what is fetched ahead', () => {
  it('is there as a whole or not at all', async () => {
    const cook = ask('/cook?_rsc=1')
    let body!: ReadableStreamDefaultController
    requests[0].answer(new Response(new ReadableStream({ start: (c) => { body = c } })))
    await settle()
    expect(cook.state).toBe('waiting')
    body.error(new TypeError('network error'))
    await settle()
    expect(cook.state).toBe('failed')
  })

  it('is given up when it takes too long', async () => {
    vi.useFakeTimers()
    const cook = ask('/cook?_rsc=1')
    const asked = ask('/plan?_rsc=2', tree)
    await vi.advanceTimersByTimeAsync(9999)
    expect(cook.state).toBe('waiting')
    await vi.advanceTimersByTimeAsync(1)
    expect([cook.state, asked.state]).toEqual(['failed', 'failed'])
    expect(requests.every(({ signal }) => signal!.aborted)).toBe(true)
  })

  it('leaves no timer behind once it has come, or failed', async () => {
    vi.useFakeTimers()
    ask('/cook?_rsc=1')
    ask('/plan?_rsc=2')
    requests[0].answer(new Response('the page'))
    requests[1].fail(new TypeError('no signal'))
    await vi.advanceTimersByTimeAsync(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})

// Someone who taps twice: what the first tap's page may be waiting for isn't
// the second tap's to call off.
describe('a tap while a page is on its way', () => {
  const plan = '<a href="/rooms/r1/plan">Plan</a>'
  beforeEach(async () => {
    window.history.replaceState(null, '', '/rooms/r1')
    await open('/rooms/r1?_rsc=0')()
    requests.length = 0
  })
  afterEach(() => { window.history.replaceState(null, '', '/') })

  it('leaves what was under way as Next.js asked for it', async () => {
    tap(plan)
    const parts = ask('/rooms/r1/plan?_rsc=1') // counted as under way before the tap, asked for after
    const elsewhere = ask('/cook?_rsc=2')
    open('/rooms/r1/plan?_rsc=3')
    tap(plan)
    tap('<a href="/cook">Cook</a>')
    await settle()
    expect(parts.state).toBe('waiting')
    expect(elsewhere.state).toBe('failed')
    requests[0].answer(new Response('its parts'))
    await settle()
    expect(parts.state).toBe('came')
  })

  it('leaves what was under way as the answer came, and since, until it’s on the screen', async () => {
    const answer = open('/rooms/r1/plan?week=2027-01-04&_rsc=1')
    const before = ask('/rooms/r1/plan?_rsc=2')
    await answer()
    const since = ask('/rooms/r1/plan?_rsc=3')
    tap(plan)
    await settle()
    expect([before.state, since.state]).toEqual(['waiting', 'waiting'])

    window.history.pushState(null, '', '/rooms/r1/plan?week=2027-01-04')
    const next = ask('/rooms/r1/members?_rsc=4')
    tap('<a href="/rooms/r1/members">Members</a>')
    await settle()
    expect(next.state).toBe('failed')
  })

  it('knows one week from the next', async () => {
    window.history.replaceState(null, '', '/rooms/r1/plan')
    await open('/rooms/r1/plan?week=2027-01-04&_rsc=1')()
    const parts = ask('/rooms/r1/plan?week=2027-01-04&_rsc=2')
    tap('<a href="/rooms/r1/plan?week=2027-01-04">next week</a>')
    await settle()
    expect(parts.state).toBe('waiting')
  })

  it('calls it off as ever while there’s no answer, as the first tap comes to nothing then', async () => {
    open('/rooms/r1/plan?_rsc=1')
    const parts = ask('/rooms/r1/plan?_rsc=2')
    tap(plan)
    await settle()
    expect(parts.state).toBe('failed')
  })

  it('calls it off as ever once a page that was on the screen already has its answer', async () => {
    window.history.replaceState(null, '', '/rooms/r1/plan')
    const answer = open('/rooms/r1/plan?_rsc=1')
    const members = ask('/rooms/r1/members?_rsc=2')
    await answer()
    tap('<a href="/rooms/r1/members">Members</a>')
    await settle()
    expect(members.state).toBe('failed')
  })

  it('calls it off as ever after going back from a page that had come', async () => {
    const answer = open('/rooms/r1/plan?_rsc=1')
    await answer()
    window.history.pushState(null, '', '/rooms/r1/plan')
    ask('/rooms/r1/cook?_rsc=2') // as its links come into view
    window.history.pushState(null, '', '/rooms/r1')
    const members = ask('/rooms/r1/members?_rsc=3')
    tap('<a href="/rooms/r1/members">Members</a>')
    await settle()
    expect(members.state).toBe('failed')
  })

  it('goes by the page asked for last', async () => {
    const first = open('/rooms/r1/plan?_rsc=1')
    const second = open('/rooms/r1/members?_rsc=2')
    window.history.pushState(null, '', '/rooms/r1/members')
    await second()
    await first() // which no one is waiting for any more
    const list = ask('/rooms/r1/shopping-list?_rsc=3')
    tap('<a href="/rooms/r1/shopping-list">List</a>')
    await settle()
    expect(list.state).toBe('failed')
  })

  it('waits no longer for a page that never gets there', async () => {
    vi.useFakeTimers()
    await open('/rooms/r1/plan?_rsc=1')()
    await vi.advanceTimersByTimeAsync(10_000)
    const members = ask('/rooms/r1/members?_rsc=2')
    tap('<a href="/rooms/r1/members">Members</a>')
    await vi.advanceTimersByTimeAsync(1)
    expect(members.state).toBe('failed')
  })
})
