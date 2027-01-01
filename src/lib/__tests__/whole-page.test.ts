import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const page = vi.hoisted(() => ({ reload: vi.fn(), open: vi.fn(), replace: vi.fn() }))
vi.mock('@/lib/recover', () => ({ page }))

// It keeps count from when the page is opened: each test opens it anew.
let lib: typeof import('@/lib/whole-page')
beforeEach(async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.resetModules()
  lib = await import('@/lib/whole-page')
  on('/shopping-list')
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

// What's on the screen: the page at this address, or the loading screen of it.
const on = (address: string, loading = false) => {
  document.body.innerHTML = loading ? '<span data-loading-page></span>' : ''
  history.replaceState(null, '', address)
  lib.isShown(address)
}

const content = (body: BodyInit = 'what is on it') => new Response(body, { headers: { 'content-type': 'text/x-component' } })
const html = (status: number) => new Response('<p>', { status, headers: { 'content-type': 'text/html' } })

// Next.js asks for the page at `address`: what has come of it, for Next.js, and
// how the test answers, each time it's asked for.
const ask = (address: string) => {
  const times: { answer: (r: Response) => void; fail: () => void }[] = []
  const asked = { times, heard: 'nothing' as string | Response }
  lib.askForPage(() => new Promise((answer, fail) => {
    times.push({ answer, fail: () => fail(new TypeError('no signal')) })
  }), new URL(address, location.href)).then((r) => { asked.heard = r }, (e) => { asked.heard = e.message })
  return asked
}
// They tap what leads there, and Next.js asks for it.
const go = (address: string) => {
  lib.setOut(address)
  return ask(address)
}
const later = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
const nothingWhole = () => expect([page.open, page.reload].flatMap((f) => f.mock.calls)).toEqual([])

describe('a page that fails', () => {
  it('is for Next.js to see to while they wait for it', async () => {
    const plan = go('/plan')
    on('/plan', true)
    plan.times[0].fail()
    await later()
    expect(plan.heard).toBe('no signal')
  })

  it.each([404, 500, 200])('is that whatever else comes instead of it (%i)', async (status) => {
    const plan = go('/plan')
    const answer = html(status)
    plan.times[0].answer(answer)
    await later()
    expect(plan.heard).toBe(answer)
    // The browser is loading it now.
    lib.setOut('/cook')
    expect(page.open).toHaveBeenCalledTimes(1)
  })

  // They ticked something off just before, so it's asked for once more.
  it('isn’t that on its way, when only what brings it up to date fails', async () => {
    const plan = go('/plan')
    on('/plan', true)
    const again = ask('/plan')
    again.times[0].fail()
    await later(1000)
    plan.times[0].answer(content())
    on('/plan')
    await later(1000)
    again.times[1].fail()
    await later(4000)
    expect([again.heard, again.times.length]).toEqual(['nothing', 3])
    nothingWhole()
  })

  it('is, when that fails twice and the page itself isn’t in yet', async () => {
    go('/plan')
    on('/plan', true)
    const again = ask('/plan')
    again.times[0].fail()
    await later(2000)
    expect(again.heard).toBe('nothing')
    again.times[1].fail()
    await later()
    expect(again.heard).toBe('no signal')
  })

  it('is loaded whole when it’s in, but waits for what was to bring it up to date, which never comes', async () => {
    const plan = go('/plan')
    on('/plan', true)
    ask('/plan') // never answered
    await later(20_000)
    nothingWhole() // it isn't in itself
    plan.times[0].answer(content())
    await later(3999)
    nothingWhole()
    await later(1)
    expect(page.reload).toHaveBeenCalledTimes(1)
  })

  it('is let go of once they’ve gone on to another', async () => {
    const plan = go('/plan')
    on('/plan', true)
    const list = go('/shopping-list')
    list.times[0].answer(content())
    on('/shopping-list')
    plan.times[0].fail()
    await later(60_000)
    expect(plan.heard).toBe('nothing')
    nothingWhole()
  })

  it('is let go of before the other is there, too, which is waited for', async () => {
    const plan = go('/plan')
    on('/plan', true)
    const list = go('/shopping-list')
    plan.times[0].fail()
    await later(5000)
    nothingWhole()
    const answer = content()
    list.times[0].answer(answer)
    on('/shopping-list')
    await later(5000)
    expect([plan.heard, list.heard]).toEqual(['nothing', answer])
    nothingWhole()
  })

  it('is loaded whole when they come back to it', async () => {
    const plan = go('/plan')
    on('/plan', true)
    go('/shopping-list').times[0].answer(content())
    on('/shopping-list')
    plan.times[0].fail()
    await later(5000)
    // Back: Next.js has its loading screen still, and asks for nothing.
    history.replaceState(null, '', '/plan')
    lib.setOut(location.href)
    on('/plan', true)
    await later(5000)
    expect(page.reload).toHaveBeenCalledTimes(1)
    expect(page.open).not.toHaveBeenCalled()
  })

  it('is so as well when it only fails once they’re back', async () => {
    const plan = go('/plan')
    on('/plan', true)
    go('/shopping-list').times[0].answer(content())
    on('/shopping-list')
    await later(5000)
    history.replaceState(null, '', '/plan')
    lib.setOut(location.href)
    on('/plan', true)
    plan.times[0].fail()
    await later()
    expect(page.reload).toHaveBeenCalledTimes(1)
  })
})

describe('while the browser loads a page whole', () => {
  // "Plan" failed, and Next.js has the browser load it.
  const loading = async () => {
    const plan = go('/plan')
    on('/plan', true)
    plan.times[0].fail()
    await later()
  }

  it('the page they go to takes its place, and is in the history once', async () => {
    await loading()
    const list = go('/shopping-list?sort=1')
    expect(page.open.mock.calls).toEqual([['http://localhost:3000/shopping-list?sort=1']])
    // Next.js puts up its loading screen, and with it its address.
    on('/shopping-list?sort=1', true)
    expect(page.reload).toHaveBeenCalledTimes(1)
    on('/shopping-list?sort=1', true)
    expect([page.open.mock.calls.length, page.reload.mock.calls.length]).toEqual([1, 1])
    // It's not there for a moment first, to give way to the whole one.
    list.times[0].answer(content())
    await later(5000)
    expect(list.heard).toBe('nothing')
  })

  it('tapping the same once more doesn’t begin again', async () => {
    await loading()
    go('/plan')
    go('/plan')
    nothingWhole()
    go('/cook')
    go('/cook')
    expect(page.open).toHaveBeenCalledTimes(1)
  })

  it('so does the page they go back to', async () => {
    await loading()
    history.replaceState(null, '', '/shopping-list')
    lib.setOut(location.href)
    expect(page.reload).toHaveBeenCalledTimes(1)
    expect(page.open).not.toHaveBeenCalled()
  })
})

it('a page left for a whole one is loaded anew when Back brings it as it was', async () => {
  lib.cameBack()
  nothingWhole()
  const plan = go('/plan')
  on('/plan', true)
  plan.times[0].fail()
  await later()
  lib.cameBack()
  expect(page.reload).toHaveBeenCalledTimes(1)
})

describe('a page on the screen that’s brought up to date', () => {
  it('stays when that fails, and is asked for again, less and less often', async () => {
    const again = ask('/shopping-list')
    for (const [n, pause] of [2000, 4000, 8000, 16_000, 30_000, 30_000].entries()) {
      again.times[n][n % 2 ? 'fail' : 'answer'](html(503))
      await later(pause - 1)
      expect(again.times).toHaveLength(n + 1)
      await later(1)
      expect(again.times).toHaveLength(n + 2)
    }
    expect(again.heard).toBe('nothing')
    nothingWhole()
    const answer = content()
    again.times.at(-1)!.answer(answer)
    await later()
    expect(again.heard).toBe(answer)
  })

  it('stays as well when they tap the very page they’re on', async () => {
    const again = go('/shopping-list')
    again.times[0].fail()
    await later(2000)
    expect([again.heard, again.times.length]).toEqual(['nothing', 2])
  })

  it('goes when the answer is that it isn’t there any more', async () => {
    const again = ask('/recipes/r1')
    const gone = html(404)
    again.times[0].answer(gone)
    await later()
    expect(again.heard).toBe(gone)
  })

  it('is asked for again at once as they set out for another, which may wait for it', async () => {
    const again = ask('/shopping-list')
    again.times[0].fail()
    await later(10)
    const plan = go('/plan')
    await later()
    expect(again.times).toHaveLength(2)
    again.times[1].answer(content())
    plan.times[0].answer(content())
    await later(500)
    on('/plan')
    await later(60_000)
    nothingWhole()
  })

  it('doesn’t keep them from another: that’s loaded whole when it isn’t there with its own part in', async () => {
    ask('/shopping-list') // never answered
    const plan = go('/plan')
    await later(5000)
    nothingWhole() // it's on its way still
    let part!: ReadableStreamDefaultController
    plan.times[0].answer(content(new ReadableStream({ start: (c) => { part = c } })))
    await later(5000)
    nothingWhole() // and so is the rest of it
    part.close()
    await later(999)
    nothingWhole()
    await later(1)
    expect(page.open.mock.calls).toEqual([['http://localhost:3000/plan']])
    expect(page.reload).not.toHaveBeenCalled()
  })

  it('isn’t waited for any longer once it has failed', async () => {
    const again = ask('/shopping-list')
    const plan = go('/plan')
    plan.times[0].answer(content())
    await later(10)
    again.times[0].fail()
    await later()
    expect(page.open).toHaveBeenCalledTimes(1)
  })

  it('doesn’t keep them from going back either', async () => {
    ask('/shopping-list')
    history.replaceState(null, '', '/plan?week=2027-01-04')
    lib.setOut(location.href)
    await later(1000)
    expect(page.reload).toHaveBeenCalledTimes(1)
  })
})

it('leaves a slow phone its time, when nothing is missing', async () => {
  const plan = go('/plan')
  plan.times[0].answer(content())
  await later(60_000)
  nothingWhole()
})
