import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SPLASH_STARTED_KEY, WELCOMED_KEY } from '@/lib/welcome'

// public/sw.js opening pages, run against a stand-in for the service worker's
// world: what it answers a navigation with, and what it asks the network for.
const source = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')
const ORIGIN = 'https://recipego.test'
// A page, down to its end.
const whole = (body: string) => (body.includes('</html>') ? body : `${body}</html>`)
const html = (body: string) => new Response(whole(body), { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
const never = () => new Promise<Response>(() => {})

type Req = string | { url: string }
const href = (r: Req) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).href

// Just enough of the Cache API for the worker's own use of it.
function cacheStorage() {
  const stores = new Map<string, Map<string, Response>>()
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map())
    const entries = stores.get(name)!
    return {
      put: async (r: Req, response: Response) => { entries.set(href(r), response) },
      match: async (r: Req) => entries.get(href(r))?.clone(),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
      delete: async (r: Req) => entries.delete(href(r)),
    }
  }
  return {
    stores,
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (r: Req, { cacheName }: { cacheName: string }) => (stores.has(cacheName) ? (await open(cacheName)).match(r) : undefined),
  }
}

function worker({ fetch = vi.fn(async (r: Req): Promise<Response> => html(`fetched ${href(r)}`)), preload = { enable: vi.fn(async () => {}) } as unknown } = {}) {
  const handlers: Record<string, (event: unknown) => void> = {}
  const self = {
    addEventListener: (type: string, handler: (event: unknown) => void) => { handlers[type] = handler },
    skipWaiting: vi.fn(),
    location: { origin: ORIGIN },
    registration: { navigationPreload: preload },
    clients: { claim: vi.fn(async () => {}) },
  }
  const caches = cacheStorage()
  new Function('self', 'caches', 'fetch', source)(self, caches, fetch)

  const activate = async () => {
    const waits: Promise<unknown>[] = []
    handlers.activate({ waitUntil: (p: Promise<unknown>) => waits.push(p) })
    await Promise.all(waits)
  }
  // Opens a page: what the worker answers with, and when it has finished with it. As
  // in a browser, it can't take longer over it (waitUntil) once it has nothing under way.
  const opening = (path: string, preloadResponse?: Promise<Response | undefined>) => {
    let answer: Promise<Response> | undefined
    const waits: Promise<unknown>[] = []
    let underWay = 1 // being told of it
    const over = () => { underWay-- }
    const take = (p: Promise<unknown>) => {
      if (!underWay) throw new DOMException('The event is over', 'InvalidStateError')
      underWay++
      p.then(over, over)
      waits.push(p)
    }
    handlers.fetch({
      request: { method: 'GET', mode: 'navigate', url: ORIGIN + path },
      preloadResponse,
      respondWith: (p: Promise<Response>) => { answer = p; take(p) },
      waitUntil: take,
    })
    over()
    return { answer: answer!, finished: async () => { while (waits.length) await waits.shift() } }
  }
  const open = async (path: string, preloadResponse?: Promise<Response | undefined>) => {
    const { answer, finished } = opening(path, preloadResponse)
    const response = await answer
    await finished()
    return response
  }
  // The same, for a page that may never come: what the worker answers with, as
  // soon as it does. With `headers`, what the app asks for itself when a link
  // to a page is tapped (RSC), or on show (a prefetch).
  const ask = (path: string, coming: Promise<Response>, headers?: Record<string, string>) => {
    let answer: Promise<Response> | undefined
    if (headers) fetch.mockImplementationOnce(() => coming)
    handlers.fetch({
      request: { method: 'GET', mode: headers ? 'cors' : 'navigate', url: ORIGIN + path, headers: new Headers(headers) },
      preloadResponse: headers ? undefined : coming,
      respondWith: (p: Promise<Response>) => { answer = p },
      waitUntil: () => {},
    })
    return answer
  }
  // One of the site's built files, as a page asks for it.
  const file = (path: string) => {
    let answer: Promise<Response>
    handlers.fetch({ request: { method: 'GET', mode: 'no-cors', url: ORIGIN + path }, respondWith: (p: Promise<Response>) => { answer = p } })
    return answer!
  }
  // Where the welcome animation goes on to: it asks, and waits for the answer.
  const launched = async () => (await file('/__launched')).headers.get('Location')
  const fire = async (type: string, event: object) => {
    const waits: Promise<unknown>[] = []
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) })
    await Promise.all(waits)
  }
  return { self, fetch, caches, activate, opening, open, ask, file, launched, fire }
}

describe('the service worker opening pages', () => {
  it('has the browser fetch a page while it starts up, from when it takes over', async () => {
    const { self, activate } = worker()
    await activate()
    expect(self.registration.navigationPreload).toMatchObject({ enable: expect.any(Function) })
    expect((self.registration.navigationPreload as { enable: ReturnType<typeof vi.fn> }).enable).toHaveBeenCalled()
    expect(self.clients.claim).toHaveBeenCalled()
  })

  it('still takes over where the browser can’t do that', async () => {
    const refused = worker({ preload: { enable: vi.fn(async () => { throw new DOMException('no', 'InvalidStateError') }) } })
    await refused.activate()
    expect(refused.self.clients.claim).toHaveBeenCalled()

    const older = worker({ preload: undefined })
    await older.activate()
    expect(older.self.clients.claim).toHaveBeenCalled()
  })

  it('opens a page with what the browser fetched ahead, asking the server nothing more', async () => {
    const { fetch, open } = worker()
    const page = await open('/rooms/r1', Promise.resolve(html('Southbay Kitchen')))
    expect(await page.text()).toBe(whole('Southbay Kitchen'))
    expect(fetch).not.toHaveBeenCalled()
  })

  it('fetches the page itself when nothing was fetched ahead (turned off, or not supported)', async () => {
    const off = worker()
    expect(await (await off.open('/rooms/r1', Promise.resolve(undefined))).text()).toBe(whole(`fetched ${ORIGIN}/rooms/r1`))
    expect(off.fetch).toHaveBeenCalledTimes(1)

    const unsupported = worker()
    expect(await (await unsupported.open('/plan')).text()).toBe(whole(`fetched ${ORIGIN}/plan`))
    expect(unsupported.fetch).toHaveBeenCalledTimes(1)
  })

  describe('the offline page', () => {
    // Opened, and its script run.
    const opened = async (fetch = vi.fn()) => {
      const page = await (await worker().open('/plan', Promise.reject(new TypeError('Failed to fetch')))).text()
      const heard: Record<string, (event?: unknown) => void> = {}
      const button: { onclick?: () => void } = {}
      const phone = { hidden: false, querySelector: () => button }
      const reload = vi.fn()
      const listen = (type: string, handler: (event?: unknown) => void) => { heard[type] = handler }
      new Function('addEventListener', 'location', 'document', 'fetch', page.match(/<script>([\s\S]*)<\/script>/)![1])(listen, { reload }, phone, fetch)
      expect(reload).not.toHaveBeenCalled()
      return { page, heard, button, phone, reload, fetch }
    }
    afterEach(() => { vi.useRealTimers() })

    // Next.js puts a page's address in place before it finds there's no signal,
    // so going back from the offline page may change only the address of that.
    it.each(['popstate', 'online'])('loads what’s at its address, on %s', async (what) => {
      const { heard, reload } = await opened()
      heard[what]()
      expect(reload).toHaveBeenCalledOnce()
    })

    it('has a button to try again, as an app on the home screen has none of the browser’s', async () => {
      const { page, button, reload } = await opened()
      expect(page).toContain('<button type="button">重试 · Try again</button>')
      button.onclick!()
      expect(reload).toHaveBeenCalledOnce()
    })

    // After a weak signal, rather than none, the phone never says it's back.
    it('finds out by itself that there’s a signal again, while it’s being looked at', async () => {
      vi.useFakeTimers()
      const { phone, reload, fetch } = await opened()
      fetch.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true })
      phone.hidden = true
      await vi.advanceTimersByTimeAsync(20_000)
      expect(fetch).not.toHaveBeenCalled()

      phone.hidden = false
      await vi.advanceTimersByTimeAsync(10_000)
      expect(fetch).toHaveBeenCalledTimes(2)
      expect(reload).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(5000)
      expect(reload).toHaveBeenCalledOnce()
    })

    // It used to load the page anew every five seconds, however far it had got:
    // one that takes longer was never there.
    describe('with a page on its way', () => {
      const online = () => {
        vi.useFakeTimers()
        return opened(vi.fn(async () => ({ ok: true })))
      }
      const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000)

      it('leaves it at that, for a minute', async () => {
        const { fetch, reload } = await online()
        await seconds(5)
        expect(reload).toHaveBeenCalledTimes(1)
        await seconds(55)
        expect(reload).toHaveBeenCalledTimes(1)
        expect(fetch).toHaveBeenCalledTimes(1) // nor asks for anything else on a weak signal
        await seconds(10)
        expect(reload).toHaveBeenCalledTimes(2)
      })

      it('doesn’t call off a list tapped, not even with a signal found just then', async () => {
        const { heard, fetch, reload } = await online()
        let found = (_: { ok: boolean }) => {}
        fetch.mockReturnValueOnce(new Promise((resolve) => { found = resolve }))
        await seconds(5)
        heard.click({ target: { closest: (what: string) => (what === 'a' ? {} : null) } })
        found({ ok: true })
        await seconds(50)
        expect(reload).not.toHaveBeenCalled()
      })

      it('goes on looking after a tap on anything else, and on coming back to it', async () => {
        const { heard, reload } = await online()
        heard.click({ target: { closest: () => null } })
        await seconds(5)
        expect(reload).toHaveBeenCalledTimes(1)
        heard.pageshow()
        await seconds(5)
        expect(reload).toHaveBeenCalledTimes(2)
      })

      it('tries again when asked to all the same', async () => {
        const { heard, button, reload } = await online()
        await seconds(5)
        button.onclick!()
        heard.online()
        expect(reload).toHaveBeenCalledTimes(3)
      })
    })
  })

  describe('a page that breaks off half way', () => {
    // What has come of it so far, and then the signal goes. Not every browser
    // says that it did: the page may just seem to end.
    const brokenOff = (soFar: string | string[], told = true) => {
      const pieces = [soFar].flat()
      return Promise.resolve(new Response(new ReadableStream({
        async pull(controller) {
          const piece = pieces.shift()
          if (piece !== undefined) return controller.enqueue(new TextEncoder().encode(piece))
          await new Promise((resolve) => setTimeout(resolve, 10))
          if (told) controller.error(new TypeError('network error'))
          else controller.close()
        },
      }), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Kept': 'yes' } }))
    }
    const WHOLE = '<!DOCTYPE html><html lang="zh"><head><title>计划</title><style>.a>b{color:red}</style><link rel=icon href=\'/a.png\'/></head>' +
      '<body class="a b"><!--$--><template id="B:0"></template><main><p title="a > b">Tom &amp; me</p><textarea name="x" class="y">1 < 2</textarea>' +
      '<select><option value="1">一</option></select><svg viewBox="0 0 1 1"><title>x</title><path d="M0"/></svg><table><tbody><tr><td>1</td></tr></tbody></table></main>' +
      '<script async="">self.__next_f.push([1,"a\\u003cb>"])</script></body>'
    // The last script of a page, as the browser would run it: not one that got
    // into something else, and is only part of its text.
    const lastScript = (page: string) => [...new DOMParser().parseFromString(page, 'text/html').querySelectorAll('script')].at(-1)?.textContent ?? ''
    afterEach(() => { vi.useRealTimers() })

    // Otherwise it stands there for good, with nothing to tell the page.
    const SOME = '<!DOCTYPE html><html lang="zh"><body><main><p>On its way</p><a href="/pl'
    it.each([
      ['the browser says so', SOME, true],
      ['it says so of one that never got under way', '', true],
      ['it seems to end there', SOME, false],
    ])('is ended there, and loads again if the app never got going: %s', async (_, soFar, told) => {
      for (const path of ['/plan', '/']) {
        const page = await worker().open(path, brokenOff(soFar, told))
        expect(page.status).toBe(200)
        expect(page.headers.get('X-Kept')).toBe('yes')
        const text = await page.text()
        expect(text.startsWith(soFar)).toBe(true)
        vi.useFakeTimers()
        const run = (window: object) => {
          const reload = vi.fn()
          new Function('window', 'location', lastScript(text))(window, { reload })
          vi.advanceTimersByTime(3000)
          return reload
        }
        expect(run({})).toHaveBeenCalledOnce()
        // Once it has, it sees to that (app/error.tsx).
        expect(run({ __recipegoRunning: true })).not.toHaveBeenCalled()
        vi.useRealTimers()
      }
    })

    it('does so wherever it breaks off', { timeout: 30_000 }, async () => {
      const [, added] = (await (await worker().open('/plan', brokenOff('…'))).text()).split('…')
      const script = lastScript(added)
      expect(script).toContain('location.reload()')
      const places = [...WHOLE].map((_, i) => WHOLE.slice(0, i + 1))
      expect(places.filter((soFar) => lastScript(soFar + added) !== script)).toEqual([])
    })

    it('is let be once all of it has come, in however many pieces', async () => {
      // With something of the host's after it, say.
      for (const page of [whole(WHOLE), `${whole(WHOLE)}\n<script src="/bar.js"></script>`]) {
        expect(await (await worker().ask('/plan', brokenOff([...page])))!.text()).toBe(page)
      }
    })

    // It goes on by itself, and loading it again would keep it from getting
    // anywhere on a slow server (app/auth/callback/route.ts).
    it('isn’t what a page that only leads on to another is', async () => {
      const on = '<!doctype html><title>RecipeGo</title><script>location.replace(\'/login/new-password\' + location.hash)</script>'
      expect(await (await worker().open('/auth/callback', brokenOff(on, false))).text()).toBe(on)
    })

    it.each([true, false])('leaves the list kept for the shop as it was', async (told) => {
      const list = '<h1>购物清单</h1><div data-shopping-list="true">milk</div>'
      const { open } = worker()
      await open('/shopping-list', Promise.resolve(html(list)))
      expect(await (await open('/shopping-list', brokenOff(list.slice(0, 50), told))).text()).toContain(list.slice(0, 50))
      expect(await (await open('/shopping-list', Promise.reject(new TypeError('Failed to fetch')))).text()).toBe(whole(list))
    })
  })

  it('passes on a redirect, an error of the server’s, or what isn’t a page, as it came', async () => {
    const { open } = worker()
    for (const answer of [Response.redirect(`${ORIGIN}/login`), new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/html' } }), new Response('a picture', { headers: { 'Content-Type': 'image/png' } })]) {
      expect(await open('/plan', Promise.resolve(answer))).toBe(answer)
    }
  })

  it('asks again for one of the app’s files that didn’t come: a page is dead without them', async () => {
    vi.useFakeTimers()
    const noSignal = () => new TypeError('Failed to fetch')
    const { fetch, file } = worker()
    fetch.mockRejectedValueOnce(noSignal()).mockRejectedValueOnce(noSignal())
    const came = file('/_next/static/chunks/main.js')
    await vi.advanceTimersByTimeAsync(2500)
    expect(await (await came).text()).toContain(`fetched ${ORIGIN}/_next/static/chunks/main.js`)
    expect(fetch).toHaveBeenCalledTimes(3)

    // Not for ever.
    fetch.mockClear()
    fetch.mockRejectedValue(noSignal())
    const never = expect(file('/_next/static/chunks/main.js')).rejects.toThrow('Failed to fetch')
    await vi.advanceTimersByTimeAsync(60_000)
    await never
    expect(fetch).toHaveBeenCalledTimes(3)
    vi.useRealTimers()
  })

  it('shows the offline page when the page can’t come, fetched ahead or not', async () => {
    const { fetch, open } = worker({ fetch: vi.fn(async () => { throw new TypeError('Failed to fetch') }) })
    expect(await (await open('/rooms/r1', Promise.reject(new TypeError('Failed to fetch')))).text()).toContain('没有网络，或信号太弱 · Offline')
    expect(await (await open('/plan')).text()).toContain('没有网络，或信号太弱 · Offline')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps a shopping list fetched ahead, with its files, and opens that copy when there’s no signal', async () => {
    const files: Record<string, string> = { [`${ORIGIN}/_next/static/chunks/list.js`]: 'list()' }
    const { fetch, caches, open } = worker({
      fetch: vi.fn(async (r: Req) => {
        if (href(r) in files) return new Response(files[href(r)])
        throw new TypeError('Failed to fetch')
      }),
    })
    const list = whole('<h1>Southbay Kitchen — 购物清单</h1><div data-shopping-list="true"></div><script src="/_next/static/chunks/list.js"></script>')
    expect(await (await open('/rooms/r1/shopping-list', Promise.resolve(html(list)))).text()).toBe(list)
    // The page itself wasn't fetched a second time: only the file it needs.
    expect(fetch.mock.calls.map(([r]) => href(r))).toEqual([`${ORIGIN}/_next/static/chunks/list.js`])
    expect([...caches.stores.get('pages-v1')!.keys()]).toEqual([`${ORIGIN}/rooms/r1/shopping-list`])
    expect([...caches.stores.get('files-v1')!.keys()]).toEqual([`${ORIGIN}/_next/static/chunks/list.js`])

    expect(await (await open('/rooms/r1/shopping-list', Promise.reject(new TypeError('Failed to fetch')))).text()).toBe(list)
    // The server failing is as good as no signal, and leaves the copy as it is.
    const failing = () => Promise.resolve(new Response('Service Unavailable', { status: 503, headers: { 'Content-Type': 'text/html' } }))
    expect(await (await open('/rooms/r1/shopping-list', failing())).text()).toBe(list)
    expect(await (await open('/rooms/r1/shopping-list', failing())).text()).toBe(list)
    // Not so its saying the list is gone, or they've been signed out.
    const gone = Promise.resolve(new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/html' } }))
    expect((await open('/rooms/r1/shopping-list', gone)).status).toBe(404)
  })

  it('marks the copy it keeps of a list, for the list to know it may be behind', async () => {
    const list = '<!DOCTYPE html><html lang="zh"><h1>购物清单</h1><div data-shopping-list="true"></div></html>\n'
    const { open } = worker()
    expect(await (await open('/shopping-list', Promise.resolve(html(list)))).text()).toBe(list)
    expect(await (await open('/shopping-list', Promise.reject(new TypeError('Failed to fetch')))).text()).toBe(list.replace('<html', '<html data-kept'))
  })

  // Both come as an ordinary answer: the page was on its way before the list
  // was asked for.
  const FAILED = whole('<main>…</main><template data-dgst="757380000"></template>')
  const NO_SUCH_ROOM = '<main>…</main><meta name="robots" content="noindex"/>'
  const list = (what: string, file: string) => `<h1>${what}</h1><ul data-shopping-list="true"></ul><script src="/_next/static/chunks/${file}.js"></script>`
  const noSignal = () => Promise.reject(new TypeError('Failed to fetch'))
  const phone = async () => {
    const w = worker({ fetch: vi.fn(async () => new Response('file()')) })
    await w.open('/shopping-list', Promise.resolve(html(list('购物清单', 'mine'))))
    await w.open('/rooms/r1/shopping-list', Promise.resolve(html(list('Southbay Kitchen — 购物清单', 'room'))))
    return { ...w, pages: () => [...w.caches.stores.get('pages-v1')!.keys()], files: () => [...w.caches.stores.get('files-v1')!.keys()] }
  }

  it('still has the list for the shop when loading it failed since', async () => {
    const { open, fire, fetch } = await phone()
    expect(await (await open('/rooms/r1/shopping-list', Promise.resolve(html(FAILED)))).text()).toBe(FAILED)
    fetch.mockResolvedValueOnce(html(FAILED))
    await fire('message', { data: { type: 'keep', path: '/shopping-list' } })
    expect(await (await open('/rooms/r1/shopping-list', noSignal())).text()).toContain('Southbay Kitchen')
    expect(await (await open('/shopping-list', noSignal())).text()).toContain('购物清单')
  })

  // One added to it a moment ago, and another right after: the copy under way was
  // from before that.
  it('fetches a list once more when it has changed again meanwhile', async () => {
    const { fetch, fire, open } = await phone()
    fetch.mockClear()
    let answer = (_: Response) => {}
    fetch.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    const keep = () => fire('message', { data: { type: 'keep', path: '/shopping-list' } })
    const first = keep()
    const second = keep(), third = keep()
    fetch.mockResolvedValueOnce(html(list('and butter', 'mine')))
    answer(html(list('bread', 'mine')))
    await Promise.all([first, second, third])
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(await (await open('/shopping-list', noSignal())).text()).toContain('and butter')

    fetch.mockResolvedValueOnce(html(list('nothing left', 'mine')))
    await keep()
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(await (await open('/shopping-list', noSignal())).text()).toContain('nothing left')
  })

  // A new version of the app has other files. With the signal gone before they
  // had come, the list opened bare and dead in the shop.
  describe('a list after a new version', () => {
    const gone = async () => { throw new TypeError('Failed to fetch') }
    const newer = () => Promise.resolve(html(list('购物清单 anew', 'new')))

    it('stays as it was, with its files, till the new ones are here', async () => {
      const { fetch, open, files } = await phone()
      fetch.mockImplementationOnce(gone)
      await open('/shopping-list', newer())
      expect(await (await open('/shopping-list', noSignal())).text()).not.toContain('anew')
      expect(files()).toContain(`${ORIGIN}/_next/static/chunks/mine.js`)

      await open('/shopping-list', newer())
      expect(await (await open('/shopping-list', noSignal())).text()).toContain('anew')
      expect(files()).toEqual([`${ORIGIN}/_next/static/chunks/room.js`, `${ORIGIN}/_next/static/chunks/new.js`])
    })

    it('is kept all the same where one of its files isn’t there at all', async () => {
      const { fetch, open } = await phone()
      fetch.mockImplementation(async () => new Response('Not found', { status: 404 }))
      await open('/shopping-list', newer())
      expect(await (await open('/shopping-list', noSignal())).text()).toContain('anew')
    })

    it('is kept without them where there’s no other: bare, it can still be read', async () => {
      const { open, files } = worker({ fetch: vi.fn(gone) }) as unknown as Awaited<ReturnType<typeof phone>>
      void files
      await open('/shopping-list', newer())
      expect(await (await open('/shopping-list', noSignal())).text()).toContain('anew')
    })
  })

  // Signed out: the next one to use the phone may be someone else.
  it('forgets the lists at once, whatever is still being fetched, and what that brings', async () => {
    const { fetch, fire, open, pages } = await phone()
    let come = (_: Response) => {}
    fetch.mockReturnValueOnce(new Promise((resolve) => { come = resolve }))
    const opening = open('/shopping-list', Promise.resolve(html(list('购物清单 anew', 'new'))))
    await vi.waitFor(() => expect(fetch).toHaveBeenLastCalledWith(`${ORIGIN}/_next/static/chunks/new.js`))
    const forgotten = fire('message', { data: { type: 'forget' } })
    await vi.waitFor(() => expect(pagesLeft()).toEqual([]))
    come(new Response('new()'))
    await Promise.all([opening, forgotten])
    expect(pagesLeft()).toEqual([])
    function pagesLeft() {
      try { return pages() } catch { return [] } // no cache at all any more
    }
  })

  it('forgets a list too that was still arriving then', async () => {
    const { caches, fire, open } = await phone()
    const [start, end] = whole(list('购物清单 anew', 'mine')).split(/(?= anew)/).map((part) => new TextEncoder().encode(part))
    let body!: ReadableStreamDefaultController
    const arriving = new Response(new ReadableStream({ start: (c) => { body = c; c.enqueue(start) } }), { headers: { 'Content-Type': 'text/html' } })
    const opening = open('/shopping-list', Promise.resolve(arriving))
    await new Promise((resolve) => setTimeout(resolve)) // the worker is reading it by now
    const forgotten = fire('message', { data: { type: 'forget' } })
    await vi.waitFor(() => expect(caches.stores.size).toBe(0))
    body.enqueue(end)
    body.close()
    await Promise.all([opening, forgotten])
    expect(caches.stores.size).toBe(0)
  })

  it('lets go of the list of a room that’s gone, once told so', async () => {
    const { open, pages, files } = await phone()
    await open('/rooms/r1/shopping-list', Promise.resolve(html(NO_SUCH_ROOM)))
    expect(pages()).toEqual([`${ORIGIN}/shopping-list`])
    expect(files()).toEqual([`${ORIGIN}/_next/static/chunks/mine.js`])
    expect(await (await open('/rooms/r1/shopping-list', noSignal())).text()).not.toContain('Southbay Kitchen')
  })

  // The phone has a signal, and nothing gets through: a page neither comes nor
  // fails, for as long as a minute.
  describe('a signal too weak for anything to come', () => {
    const TAPPED = { RSC: '1' }
    // What has been answered by now, if anything has.
    const soFar = async (answer: Promise<Response> | undefined) => {
      let come: Response | undefined
      answer!.then((response) => { come = response })
      await vi.advanceTimersByTimeAsync(0)
      return !come ? 'waiting' : come.type === 'error' ? 'failed' : come.clone().text()
    }
    const inShop = async () => {
      const w = await phone()
      vi.useFakeTimers({ now: Date.now() })
      return w
    }
    const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000)
    afterEach(() => { vi.useRealTimers() })

    it('opens the copy of a list after a few seconds, and at once from then on', async () => {
      const { ask } = await inShop()
      const first = ask('/shopping-list', never())
      await seconds(5)
      expect(await soFar(first)).toBe('waiting')
      await seconds(1)
      expect(await soFar(first)).toContain('购物清单')
      expect(await soFar(ask('/rooms/r1/shopping-list', never()))).toContain('Southbay Kitchen')

      // It may be better by now.
      await seconds(60)
      expect(await soFar(ask('/shopping-list', never()))).toBe('waiting')
    })

    // The app then loads the page itself, which gets the copy.
    it('has the app give up on a list tapped to after as long', async () => {
      const { ask } = await inShop()
      const tapped = ask('/shopping-list', never(), TAPPED)
      await seconds(5)
      expect(await soFar(tapped)).toBe('waiting')
      await seconds(1)
      expect(await soFar(tapped)).toBe('failed')
      expect(await soFar(ask('/shopping-list', never()))).toContain('购物清单')
    })

    it('leaves alone what comes in time, a list there’s no copy of, and what’s fetched ahead', async () => {
      const { ask } = await inShop()
      expect(await soFar(ask('/shopping-list', Promise.resolve(html('what’s on it')), TAPPED))).toBe(whole('what’s on it'))
      await seconds(60)
      expect(await soFar(ask('/shopping-list', Promise.resolve(html('what’s on it')), TAPPED))).toBe(whole('what’s on it'))

      const none = ask('/rooms/r2/shopping-list', never(), TAPPED)
      await seconds(60)
      expect(await soFar(none)).toBe('waiting')
      for (const ahead of ['Next-Router-Prefetch', 'Next-Router-Segment-Prefetch']) {
        expect(ask('/shopping-list', never(), { ...TAPPED, [ahead]: '1' })).toBeUndefined()
      }
      expect(ask('/plan', never(), TAPPED)).toBeUndefined()
    })

    it('opens the copy of a list that last broke off half way', async () => {
      const { ask, open } = await phone()
      const broken = new Response(new ReadableStream({ pull: (controller) => controller.error(new TypeError('network error')) }), { headers: { 'Content-Type': 'text/html' } })
      await (await open('/shopping-list', Promise.resolve(broken))).text()
      expect(await (await ask('/shopping-list', never()))!.text()).toContain('购物清单')
    })

    it('waits for a list after a page they left before all of it had come', async () => {
      const { ask } = await inShop()
      const coming = new ReadableStream({ start: (controller) => controller.enqueue(new TextEncoder().encode('<html><h1>计划</h1>')) })
      const page = (await ask('/plan', Promise.resolve(new Response(coming, { headers: { 'Content-Type': 'text/html' } }))))!.body!.getReader()
      await page.read()
      await seconds(1)
      page.cancel()
      await seconds(1)
      expect(await soFar(ask('/shopping-list', never()))).toBe('waiting')
    })

    it('shows the lists there are in place of any other page, and goes on trying for that one', async () => {
      const { ask } = await inShop()
      const opening = ask('/?launch', never())
      await seconds(9)
      expect(await soFar(opening)).toBe('waiting')
      await seconds(1)
      expect(await soFar(opening)).toContain('<a href="/rooms/r1/shopping-list">Southbay Kitchen — 购物清单</a>')
      // Tapped there, it's opened at once: it's known by now what the signal's like.
      expect(await soFar(ask('/rooms/r1/shopping-list', never()))).toContain('Southbay Kitchen')

      // Which it does from there, for as long as it takes.
      const again = ask('/?launch', new Promise((come) => setTimeout(() => come(html('the recipes')), 30_000)))
      await seconds(29)
      expect(await soFar(again)).toBe('waiting')
      await seconds(1)
      expect(await soFar(again)).toBe(whole('the recipes'))

      // Opened anew after that, it's as the first time.
      const anew = ask('/?launch', never())
      await seconds(10)
      expect(await soFar(anew)).toContain('<a href="/rooms/r1/shopping-list">')
    })

    it('waits for the page when there’s no list to show', async () => {
      vi.useFakeTimers()
      const opening = worker().ask('/?launch', never())
      await seconds(60)
      expect(await soFar(opening)).toBe('waiting')
    })
  })

  // Its storage full, say. The app is in the worker's hands, so what it can't
  // read must never be what keeps the app from opening.
  describe.each([
    ['can’t be read', async () => { throw new DOMException('Failed to read from disk', 'UnknownError') }],
    ['neither comes nor fails', () => new Promise<never>(() => {})],
  ])('what’s kept on the phone %s', (_, broken) => {
    const unreadable = (fetch?: ReturnType<typeof vi.fn<(r: Req) => Promise<Response>>>) => {
      vi.useFakeTimers({ now: Date.now() })
      const w = worker({ fetch })
      Object.assign(w.caches, { open: broken, match: broken, keys: broken, delete: broken })
      return w
    }
    const text = async (answer: Promise<Response> | undefined) => {
      const response = answer!.then((r) => r.text())
      await vi.advanceTimersByTimeAsync(20_000)
      return response
    }
    afterEach(() => { vi.useRealTimers() })

    it('opens everything from the network', async () => {
      const { ask, file } = unreadable()
      for (const path of ['/', '/?launch', '/recipes/1', '/shopping-list']) {
        expect(await text(ask(path, Promise.resolve(html(`the page ${path}`))))).toBe(whole(`the page ${path}`))
      }
      expect(await text(ask('/shopping-list', Promise.resolve(html('what’s on it')), { RSC: '1' }))).toBe(whole('what’s on it'))
      expect(await text(file('/_next/static/app.js'))).toContain(`fetched ${ORIGIN}/_next/static/app.js`)
    })

    it('says so when there’s no signal either', async () => {
      const { ask } = unreadable(vi.fn(async () => { throw new TypeError('Failed to fetch') }))
      for (const path of ['/', '/recipes/1', '/shopping-list']) {
        expect(await text(ask(path, Promise.resolve(undefined as unknown as Response)))).toContain('Offline')
      }
    })

    it('still takes over', async () => {
      const { self, activate } = unreadable()
      const active = activate()
      await vi.advanceTimersByTimeAsync(20_000)
      await active
      expect(self.clients.claim).toHaveBeenCalled()
    })
  })

  it('keeps the lists of the rooms they’re in now, and their own', async () => {
    const { fire, pages } = await phone()
    await fire('message', { data: { type: 'rooms', ids: ['r1', 'r2'] } })
    expect(pages()).toHaveLength(2)
    await fire('message', { data: { type: 'rooms', ids: ['r2'] } })
    expect(pages()).toEqual([`${ORIGIN}/shopping-list`])
  })
})

// A page as the server draws it, cut down: the welcome animation first in its
// body, then the page itself and its scripts.
const PAGE = '<!DOCTYPE html><html lang="zh" class="inter_v"><head><meta charSet="utf-8"/>' +
  '<link rel="stylesheet" href="/_next/static/chunks/app.css" data-precedence="next"/>' +
  '<script src="/_next/static/chunks/main.js" async=""></script>' +
  '<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)"/></head>' +
  '<body class="font-sans antialiased"><div hidden=""><!--$--><!--/$--></div><script>early()</script>' +
  '<div aria-hidden="true" data-testid="splash" class="splash"><script>theirDishes()</script>' +
  '<div class="splash-table"><div class="splash-turn"><div class="splash-dish" style="--i:0"><div class="splash-plate"><svg></svg></div></div></div></div>' +
  '<div class="splash-middle"><svg class="splash-egg"></svg><p class="splash-name">RecipeGo</p><p class="splash-tagline">把菜谱变成购物清单</p></div></div>' +
  '<main><h1>Southbay Kitchen</h1></main><script>self.__next_f.push([1,"room"])</script></body></html>'
const CSS = '@font-face{font-family:Inter;src:url(../media/inter.woff2)format("woff2")}.splash{background:#f2f2f6}'

// The site's built files, and its pages; no signal for anything else.
function site(pages: Record<string, string> = {}) {
  const files: Record<string, string> = {
    [`${ORIGIN}/_next/static/chunks/app.css`]: CSS,
    [`${ORIGIN}/_next/static/media/inter.woff2`]: 'font',
    [`${ORIGIN}/_next/static/chunks/list.js`]: 'list()',
    [`${ORIGIN}/_next/static/chunks/list2.js`]: 'list2()',
  }
  return vi.fn(async (r: Req) => {
    if (href(r) in files) return new Response(files[href(r)])
    const page = pages[new URL(href(r)).pathname]
    if (page) return html(page)
    throw new TypeError('Failed to fetch')
  })
}
const kept = async (caches: ReturnType<typeof cacheStorage>, name: string) => [...(caches.stores.get(name)?.keys() ?? [])]
const keptWelcome = async (caches: ReturnType<typeof cacheStorage>) => (await caches.match('/__welcome', { cacheName: 'shell-v3' }))?.text()

describe('the welcome animation, from the service worker', () => {
  it('keeps a copy of it from a page opened: the animation alone, with the page’s stylesheet and fonts', async () => {
    const { caches, open } = worker({ fetch: site() })
    await open('/rooms/r1', Promise.resolve(html(PAGE)))
    const welcome = (await keptWelcome(caches))!
    expect(welcome).toMatch(/^<!doctype html><html lang="zh" class="inter_v"><head>/)
    expect(welcome).toContain('<link rel="stylesheet" href="/_next/static/chunks/app.css" data-precedence="next"/>')
    expect(welcome).toContain('<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)"/>')
    expect(welcome).toContain('<body class="font-sans antialiased">')
    // Laid out over the whole of a phone's screen, as the page is (app/layout.tsx),
    // or the picture would jump as that takes over.
    expect(welcome).toContain('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
    // Held: with no React here to time it, it stays until the page takes over.
    expect(welcome).toContain('<div aria-hidden="true" data-testid="splash" class="splash splash--held">')
    // With the script that puts their own dishes on its table (lib/dishes.ts).
    expect(welcome).toContain('splash--held"><script>theirDishes()</script><div class="splash-table">')
    expect(welcome).toContain('<p class="splash-tagline">把菜谱变成购物清单</p></div></div>')
    // And the one that goes on to the page proper at the end.
    expect(welcome).toMatch(/<\/div><script>[^<]*location\.replace\([^<]*<\/script><\/body><\/html>$/)
    // Nothing of the page itself, nor its scripts.
    for (const left of ['Southbay Kitchen', 'main.js', '__next_f', 'early()']) expect(welcome).not.toContain(left)
    expect(await kept(caches, 'files-v1')).toEqual(expect.arrayContaining([`${ORIGIN}/_next/static/chunks/app.css`, `${ORIGIN}/_next/static/media/inter.woff2`]))
  })

  // An iPhone that has the app closed meanwhile has the new version in charge the
  // next time without an "activate".
  describe('before this takes over from the version before it', () => {
    const SHEET = `${ORIGIN}/_next/static/chunks/app.css`
    const FONT = `${ORIGIN}/_next/static/media/inter.woff2`

    it('is kept already, with its stylesheet and fonts, and opens the app', async () => {
      const { self, caches, open, fire } = worker({ fetch: site({ '/login/new-password': PAGE }) })
      await fire('install', {})
      expect(self.skipWaiting).toHaveBeenCalled()
      expect((await kept(caches, 'files-v1')).sort()).toEqual([SHEET, FONT])
      expect(await keptWelcome(caches)).toContain('splash--held')
      expect(await (await open('/', never())).text()).toBe(await keptWelcome(caches))
    })

    it('leaves alone the files that one still needs', async () => {
      const { caches, activate, open, fire } = worker({ fetch: site({ '/login/new-password': PAGE }) })
      const before = `${ORIGIN}/_next/static/chunks/before.css`
      await (await caches.open('files-v1')).put(before, new Response('.splash{background:#c65d3b}'))
      await fire('install', {})
      expect((await kept(caches, 'files-v1')).sort()).toEqual([SHEET, before, FONT])

      await activate()
      await open('/rooms/r1', Promise.resolve(html(PAGE.replace('把菜谱变成购物清单', '一起买菜'))))
      expect((await kept(caches, 'files-v1')).sort()).toEqual([SHEET, FONT])
    })

    it('isn’t waited for for long, where it doesn’t come', async () => {
      const failing = worker({ fetch: site() })
      await failing.fire('install', {})
      expect(await keptWelcome(failing.caches)).toBeUndefined()

      vi.useFakeTimers()
      const done = vi.fn()
      worker({ fetch: vi.fn(never) }).fire('install', {}).then(done)
      await vi.advanceTimersByTimeAsync(9_000)
      expect(done).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1_000)
      expect(done).toHaveBeenCalled()
      vi.useRealTimers()
    })
  })

  it('opens the app with it at once, and the page the browser fetched ahead goes unused', async () => {
    const { fetch, caches, open } = worker({ fetch: site() })
    await open('/rooms/r1', Promise.resolve(html(PAGE)))
    fetch.mockClear()
    const opened = await open('/', Promise.resolve(html('the room, from the server')))
    expect(await opened.text()).toBe(await keptWelcome(caches))
    // The page proper's fetched meanwhile.
    expect(fetch.mock.calls.map(([asked]) => asked)).toEqual(['/?launch'])
  })

  it('opens the page itself without a copy, or with its stylesheet gone; and has one from then on', async () => {
    const none = worker({ fetch: site() })
    expect(await (await none.open('/', Promise.resolve(html(PAGE)))).text()).toBe(PAGE)
    expect(await (await none.open('/', Promise.resolve(html(PAGE)))).text()).toBe(await keptWelcome(none.caches))

    const unstyled = worker({ fetch: site() })
    await unstyled.open('/rooms/r1', Promise.resolve(html(PAGE)))
    unstyled.caches.stores.get('files-v1')!.delete(`${ORIGIN}/_next/static/chunks/app.css`)
    expect(await (await unstyled.open('/', Promise.resolve(html(PAGE)))).text()).toBe(PAGE)
    expect(await (await unstyled.open('/', Promise.resolve(html(PAGE)))).text()).toBe(await keptWelcome(unstyled.caches))
  })

  it('answers nothing but opening the app with it', async () => {
    const { open } = worker({ fetch: site() })
    await open('/rooms/r1', Promise.resolve(html(PAGE)))
    for (const path of ['/?launch', '/?home', '/rooms/r1', '/plan']) {
      expect(await (await open(path, Promise.resolve(html(`page ${path}`)))).text()).toBe(whole(`page ${path}`))
    }
  })

  it('leaves the copy be for a page without the animation', async () => {
    const { caches, open } = worker({ fetch: site() })
    await open('/rooms/r1', Promise.resolve(html(PAGE)))
    const before = await keptWelcome(caches)
    await open('/plan', Promise.resolve(html('<h1>not found</h1>')))
    expect(await keptWelcome(caches)).toBe(before)
  })

  it('keeps its files when a kept list’s old files are cleared away', async () => {
    const { caches, open } = worker({ fetch: site() })
    await open('/rooms/r1', Promise.resolve(html(PAGE)))
    await open('/shopping-list', Promise.resolve(html('<h1>购物清单</h1><div data-shopping-list="true"></div><script src="/_next/static/chunks/list.js"></script>')))
    await open('/shopping-list', Promise.resolve(html('<h1>购物清单</h1><div data-shopping-list="true"></div><script src="/_next/static/chunks/list2.js"></script>')))
    expect((await kept(caches, 'files-v1')).sort()).toEqual([
      `${ORIGIN}/_next/static/chunks/app.css`,
      `${ORIGIN}/_next/static/chunks/list2.js`,
      `${ORIGIN}/_next/static/media/inter.woff2`,
    ])
  })

  it('isn’t listed with the kept lists offline', async () => {
    const { open } = worker({ fetch: site() })
    await open('/rooms/r1', Promise.resolve(html(PAGE)))
    await open('/shopping-list', Promise.resolve(html('<h1>购物清单</h1><div data-shopping-list="true"></div>')))
    const offline = await (await open('/plan', Promise.reject(new TypeError('Failed to fetch')))).text()
    expect(offline).toContain('href="/shopping-list"')
    expect(offline).not.toContain('__welcome')
  })

  // The login page says so each time it's opened. Signing in from there loads no page
  // to take a copy from, and the app would open without one the next time.
  it('is taken anew on signing out, with all else gone; or, with no signal, goes too', async () => {
    const signedOut = async (fetch: ReturnType<typeof site>) => {
      const { caches, open, fire } = worker({ fetch })
      await open('/rooms/r1', Promise.resolve(html(PAGE.replace('把菜谱变成购物清单', '一起买菜'))))
      await open('/shopping-list', Promise.resolve(html('<h1>购物清单</h1><div data-shopping-list="true"></div><script src="/_next/static/chunks/list.js"></script>')))
      await fire('message', { data: { type: 'forget' } })
      expect(await kept(caches, 'pages-v1')).toEqual([])
      return caches
    }
    const anew = await signedOut(site({ '/login/new-password': PAGE }))
    expect(await keptWelcome(anew)).toContain('把菜谱变成购物清单')
    expect((await kept(anew, 'files-v1')).sort()).toEqual([`${ORIGIN}/_next/static/chunks/app.css`, `${ORIGIN}/_next/static/media/inter.woff2`])

    const gone = await signedOut(site())
    expect(await keptWelcome(gone)).toBeUndefined()
    expect(await kept(gone, 'files-v1')).toEqual([])
  })
})

// An iPhone stops drawing a page once it's told to go on to another. So the
// animation isn't, until this has the other.
describe('the page the welcome animation goes on to', () => {
  // The app opened, with this to come from the server when it's asked for the page.
  const opened = async (coming: Promise<Response>, lists = false) => {
    const files = site()
    const w = worker({ fetch: vi.fn(async (r: Req) => (r === '/?launch' ? coming : files(r))) })
    await w.open('/rooms/r1', Promise.resolve(html(PAGE)))
    if (lists) await w.open('/shopping-list', Promise.resolve(html('<h1>购物清单</h1><div data-shopping-list="true"></div>')))
    await w.opening('/', Promise.resolve(html('the page the browser fetched ahead'))).answer
    w.fetch.mockClear()
    return w
  }
  // A page of the server's, and the address it turned out to have.
  const from = (path: string, body: string) => {
    const response = html(body)
    Object.defineProperties(response, { url: { value: ORIGIN + path }, redirected: { value: path !== '/?launch' } })
    return response
  }
  const soFar = async <T,>(answer: Promise<T>) => {
    let come = 'waiting' as T | 'waiting'
    answer.then((value) => { come = value })
    await vi.advanceTimersByTimeAsync(0)
    return come
  }
  const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000)
  const again = () => Promise.resolve(html('asked for again'))
  beforeEach(() => { vi.useFakeTimers({ now: Date.now() }) })
  afterEach(() => { vi.useRealTimers() })

  it('is waited for, and is there as it’s gone on to, asking the server nothing more', async () => {
    let come: (page: Response) => void
    const { fetch, open, launched } = await opened(new Promise((resolve) => { come = resolve }))
    const to = launched()
    await seconds(2)
    expect(await soFar(to)).toBe('waiting')
    come!(from('/?launch', 'their recipes'))
    expect(await soFar(to)).toBe(`${ORIGIN}/?launch`)
    expect(await (await open('/?launch', again())).text()).toBe(whole('their recipes'))
    expect(fetch).not.toHaveBeenCalled()
  })

  // An iPhone drops a page it fetched ahead itself when that isn't used, and never
  // says so. Waiting for it, this would be busy for good, and the next version of it
  // couldn't take over.
  it('leaves this with nothing more to do, though what the browser fetched ahead never comes', async () => {
    const files = site({ '/login/new-password': PAGE })
    const { open, launched, fire } = worker({ fetch: vi.fn(async (r: Req) => (r === '/?launch' ? from('/?launch', 'their recipes') : files(r))) })
    await fire('install', {})
    await open('/', never())
    await launched()
    expect(await (await open('/?launch', never())).text()).toBe(whole('their recipes'))
  })

  // With nothing under way, a browser may stop this at any time, and the page with it.
  it('has this at work till it’s here, for as long as it’s worth waiting for', async () => {
    const files = site({ '/login/new-password': PAGE })
    let come = (_: Response) => {}
    const { opening, fire } = worker({ fetch: vi.fn((r: Req) => (r === '/?launch' ? new Promise<Response>((resolve) => { come = resolve }) : files(r))) })
    await fire('install', {})
    const open = async () => {
      const { answer, finished } = opening('/', Promise.resolve(undefined))
      expect(await (await answer).text()).toContain('splash')
      return finished()
    }
    const soon = open()
    expect(await soFar(soon)).toBe('waiting')
    come(from('/?launch', 'their recipes'))
    await soon

    const late = open()
    await seconds(9)
    expect(await soFar(late)).toBe('waiting')
    await seconds(1)
    await late
  })

  it('may be another than the one asked for: the room used last, say', async () => {
    const { open, launched } = await opened(Promise.resolve(from('/rooms/r9', 'the room used last')))
    expect(await launched()).toBe(`${ORIGIN}/rooms/r9`)
    const page = await open('/rooms/r9', again())
    expect(page.redirected).toBe(false) // a browser won't have one that was
    expect(await page.text()).toBe(whole('the room used last'))
  })

  it('is given once, and only to who goes on to it at once', async () => {
    const first = await opened(Promise.resolve(from('/rooms/r9', 'the room used last')))
    await first.launched()
    expect(await (await first.open('/rooms/r1', again())).text()).toBe(whole('asked for again'))
    expect(await (await first.open('/rooms/r9', again())).text()).toBe(whole('the room used last'))
    expect(await (await first.open('/rooms/r9', again())).text()).toBe(whole('asked for again'))

    // The phone put away in between, say.
    const later = await opened(Promise.resolve(from('/rooms/r9', 'the room used last')))
    await later.launched()
    await seconds(11)
    expect(await (await later.open('/rooms/r9', again())).text()).toBe(whole('asked for again'))

    const signedOut = await opened(Promise.resolve(from('/rooms/r9', 'the room used last')))
    await signedOut.launched()
    await signedOut.fire('message', { data: { type: 'forget' } })
    expect(await (await signedOut.open('/rooms/r9', again())).text()).toBe(whole('asked for again'))
  })

  it('keeps the animation’s copy like any page, and is loaded again if it breaks off', async () => {
    const { caches, open, launched } = await opened(Promise.resolve(from('/rooms/r9', PAGE.replace('把菜谱变成购物清单', '一起买菜'))))
    await launched()
    await open('/rooms/r9', again())
    expect(await keptWelcome(caches)).toContain('一起买菜')

    const half = await opened(Promise.resolve(Object.defineProperty(new Response('<html><h1>half', { headers: { 'Content-Type': 'text/html' } }), 'url', { value: `${ORIGIN}/?launch` })))
    await half.launched()
    expect(await (await half.open('/?launch', again())).text()).toContain('location.reload()')
  })

  it('is left to be asked for the usual way with no signal, or this started anew meanwhile', async () => {
    const { open, launched } = await opened(Promise.reject(new TypeError('Failed to fetch')))
    expect(await launched()).toBe('/?launch')
    expect(await (await open('/?launch', Promise.reject(new TypeError('Failed to fetch')))).text()).toContain('Offline')
    // The signal's back: nothing of that is left.
    expect(await (await open('/?launch', again())).text()).toBe(whole('asked for again'))

    expect(await worker({ fetch: site() }).launched()).toBe('/?launch')
  })

  it('gives way to the lists kept here when it’s as long in coming as any page', async () => {
    const { ask, launched } = await opened(new Promise(() => {}), true)
    const to = launched()
    await seconds(9)
    expect(await soFar(to)).toBe('waiting')
    await seconds(1)
    expect(await soFar(to)).toBe('/?launch')
    // At once: it's been waited for.
    const page = ask('/?launch', new Promise(() => {}))!
    expect(await (await soFar(page) as Response).text()).toContain('<a href="/shopping-list">购物清单</a>')

    // From there it's tried again, for as long as that takes; and opened anew after
    // that, it's as the first time.
    const retried = ask('/?launch', new Promise(() => {}))!
    await seconds(30)
    expect(await soFar(retried)).toBe('waiting')
    const anew = ask('/?launch', new Promise(() => {}))!
    await seconds(9)
    expect(await soFar(anew)).toBe('waiting')
  })

  it('is waited for when there’s no list to show', async () => {
    let come: (page: Response) => void
    const { launched } = await opened(new Promise((resolve) => { come = resolve }))
    const to = launched()
    await seconds(40)
    expect(await soFar(to)).toBe('waiting')
    come!(from('/rooms/r9', 'the room used last'))
    expect(await soFar(to)).toBe(`${ORIGIN}/rooms/r9`)
  })
})

describe('the welcome animation’s copy, opened', () => {
  // Its first script, run as the copy opens.
  const firstScript = async () => {
    const { caches, open } = worker({ fetch: site() })
    await open('/rooms/r1', Promise.resolve(html(PAGE)))
    return /<script>([\s\S]*?)<\/script><\/head>/.exec((await keptWelcome(caches))!)![1]
  }
  afterEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.removeAttribute('style')
    document.documentElement.removeAttribute('data-welcomed')
  })

  it('takes the theme the app keeps, and notes when it started, for the page to carry it on from', async () => {
    localStorage.setItem('theme', 'dark')
    const before = Date.now()
    new Function(await firstScript())()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(Number(sessionStorage.getItem(SPLASH_STARTED_KEY))).toBeGreaterThanOrEqual(before)
  })

  describe('goes on', () => {
    // Its last script run, with this for an answer to where to go on to.
    const goOn = async (answer: () => Promise<Response>) => {
      const { caches, open } = worker({ fetch: site() })
      await open('/rooms/r1', Promise.resolve(html(PAGE)))
      const script = /<script>([^<]*)<\/script><\/body><\/html>$/.exec((await keptWelcome(caches))!)![1]
      vi.useFakeTimers()
      const replace = vi.fn()
      const fetch = vi.fn(answer)
      new Function('location', 'fetch', script)({ hash: '#key=1', replace }, fetch)
      expect(fetch.mock.calls).toEqual([['/__launched']])
      return replace
    }
    const room = async () => new Response(null, { headers: { Location: `${ORIGIN}/rooms/r9` } })
    const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
    beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false })) })
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    })

    // With what's after the "#": the keys a link in an email brings along, if it
    // could only lead to the site's own address.
    it('to where the worker says; or, not hearing from it, to ask for the page', async () => {
      for (const [answer, to] of [
        [room, `${ORIGIN}/rooms/r9`],
        [async () => html('not found'), '/?launch'],
        [async () => { throw new TypeError('Failed to fetch') }, '/?launch'],
      ] as const) {
        const replace = await goOn(answer)
        await wait(1000)
        expect(replace.mock.calls).toEqual([[`${to}#key=1`]])
        vi.useRealTimers()
      }
    })

    // An iPhone begins nothing in a page that's been told to go on to another.
    it('only when every part of it has begun, however soon the page is there', async () => {
      const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
      const last = Math.max(...[...css.matchAll(/calc\((\d+)ms - var\(--splash-skip, 0ms\)\)/g)].map(([, ms]) => Number(ms)))
      expect(last).toBeGreaterThan(100)
      const replace = await goOn(room)
      await wait(last + 50) // and its photos have been read
      expect(replace).not.toHaveBeenCalled()
      await wait(100)
      expect(replace).toHaveBeenCalledTimes(1)

      // The page takes longer than that.
      const later = await goOn(() => new Promise((resolve) => setTimeout(async () => resolve(await room()), 900)))
      await wait(899)
      expect(later).not.toHaveBeenCalled()
      await wait(10)
      expect(later).toHaveBeenCalledTimes(1)
    })

    it('at once where nothing moves: in a session that has seen it, or asked for less of that', async () => {
      document.documentElement.setAttribute('data-welcomed', '')
      const seen = await goOn(room)
      await wait(0)
      expect(seen).toHaveBeenCalledTimes(1)
      document.documentElement.removeAttribute('data-welcomed')
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
      const less = await goOn(room)
      await wait(0)
      expect(less).toHaveBeenCalledTimes(1)
    })
  })

  it('shows no animation in a session that has seen it', async () => {
    sessionStorage.setItem(WELCOMED_KEY, '1')
    new Function(await firstScript())()
    expect(document.documentElement.hasAttribute('data-welcomed')).toBe(true)
    expect(sessionStorage.getItem(SPLASH_STARTED_KEY)).toBeNull()
  })
})
