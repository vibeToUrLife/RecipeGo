import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { toast } from 'sonner'
import { ImportBar } from '@/components/import-bar'

vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

// The line it's folded into, and what's in it once that's pressed.
const line = () => screen.getByRole('button', { name: /^form\.importLine/ })
const box = () => {
  if (line().getAttribute('aria-expanded') === 'false') fireEvent.click(line())
  return screen.getByRole('textbox', { name: 'form.importPlaceholder' })
}
const paste = (text: string) => fireEvent.change(box(), { target: { value: text } })

function typeUrlAndImport() {
  paste('https://example.com/pancakes')
  fireEvent.click(screen.getByRole('button', { name: 'form.import' }))
}

function jsonResponse(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return {
    ok: (init.status ?? 200) < 400,
    status: init.status ?? 200,
    headers: new Headers(init.headers ?? {}),
    json: async () => body,
  } as Response
}

describe('ImportBar', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.unstubAllGlobals())

  it('hands over a real import', async () => {
    const recipe = {
      name: 'Pancakes', servings: 4,
      ingredients: ['2 eggs'], instructions: ['Whisk'], sourceUrl: 'https://example.com/pancakes',
    }
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(recipe)))
    const onImported = vi.fn()

    render(<ImportBar onImported={onImported} />)
    typeUrlAndImport()

    await waitFor(() => expect(onImported).toHaveBeenCalledWith(recipe))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('asks once, however often Enter is pressed meanwhile', async () => {
    let answer!: (r: Response) => void
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { answer = resolve }))
    vi.stubGlobal('fetch', fetch)
    render(<ImportBar onImported={vi.fn()} />)
    typeUrlAndImport()
    fireEvent.keyDown(box(), { key: 'Enter' })
    fireEvent.keyDown(box(), { key: 'Enter' })
    answer(jsonResponse({}, { status: 500 }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('sends a text as it is, and leaves it there to check the form against', async () => {
    const text = '番茄炒蛋\n鸡蛋 3个\n番茄 2个\n炒熟即可'
    const recipe = { name: '番茄炒蛋', servings: null, ingredients: ['鸡蛋 3个', '番茄 2个'], instructions: ['炒熟即可'], sourceUrl: '', pasted: true }
    const fetch = vi.fn(async (_url: string, init: RequestInit) => { void init; return jsonResponse(recipe) })
    vi.stubGlobal('fetch', fetch)
    const onImported = vi.fn()
    render(<ImportBar onImported={onImported} />)
    paste(text)
    fireEvent.click(screen.getByRole('button', { name: 'form.import' }))
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(recipe))
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual({ text })
    // Out of the way of what it filled in, and still there.
    expect(line()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(box()).toHaveValue(text)
  })

  // As with a new ingredient: a phone's keyboard comes up within the tap, or not at all.
  it('opens with the cursor in its box while the tap is still going on, and closes again', () => {
    render(<ImportBar onImported={vi.fn()} />)
    expect(screen.queryByRole('textbox')).toBeNull()
    let during: Element | null = null
    document.addEventListener('click', () => { during = document.activeElement }, { once: true })
    fireEvent.click(line())
    expect(during).toBe(screen.getByRole('textbox'))
    fireEvent.click(line())
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('goes on Enter for a link, and in a text only with Ctrl or ⌘', async () => {
    const fetch = vi.fn(async () => jsonResponse({}, { status: 500 }))
    vi.stubGlobal('fetch', fetch)
    render(<ImportBar onImported={vi.fn()} />)
    const enter = (keys = {}) => fireEvent.keyDown(box(), { key: 'Enter', ...keys })
    const ready = () => waitFor(() => expect(screen.getByRole('button', { name: 'form.import' })).toBeEnabled())

    enter() // nothing there yet
    paste('番茄炒蛋\n鸡蛋 3个')
    expect(enter()).toBe(true) // a new line, as in any box
    expect(fetch).not.toHaveBeenCalled()
    expect(enter({ ctrlKey: true })).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
    await ready()
    enter({ metaKey: true })
    expect(fetch).toHaveBeenCalledTimes(2)
    await ready()
    paste('example.com/pancakes')
    enter({ isComposing: true }) // that only picks a word
    expect(fetch).toHaveBeenCalledTimes(2)
    enter()
    expect(fetch).toHaveBeenCalledTimes(3)
    await ready()
  })

  // fetch() resolves for 4xx/5xx, so an unchecked response used to be cast to a
  // recipe: the rate limiter fired, and the user saw a success toast and an
  // empty form.
  it('surfaces a rate limit instead of reporting a successful import', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(
      { error: 'Too many imports — please slow down.' },
      { status: 429, headers: { 'Retry-After': '42' } },
    )))
    const onImported = vi.fn()

    render(<ImportBar onImported={onImported} />)
    typeUrlAndImport()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('form.importRateLimited'))
    expect(onImported).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('explains a rejected URL rather than silently emptying the form', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'Invalid URL' }, { status: 400 })))
    const onImported = vi.fn()

    render(<ImportBar onImported={onImported} />)
    typeUrlAndImport()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('form.importBadUrl'))
    expect(onImported).not.toHaveBeenCalled()
  })

  it('says so when there’s no recipe in the text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'No recipe in it' }, { status: 422 })))
    const onImported = vi.fn()
    render(<ImportBar onImported={onImported} />)
    paste('今晚吃什么')
    fireEvent.click(screen.getByRole('button', { name: 'form.import' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('form.importNoRecipe'))
    expect(onImported).not.toHaveBeenCalled()
  })

  // They went back to their recipes, and were told there that it had failed.
  it('says nothing on another page, and doesn’t go on with it', async () => {
    let signal!: AbortSignal
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_, refuse) => {
      signal = init.signal!
      signal.addEventListener('abort', () => refuse(signal.reason))
    })))
    const onImported = vi.fn()
    const { unmount } = render(<ImportBar onImported={onImported} />)
    typeUrlAndImport()
    unmount()
    expect(signal.aborted).toBe(true)
    await new Promise((r) => setTimeout(r))
    expect(toast.error).not.toHaveBeenCalled()
    expect(onImported).not.toHaveBeenCalled()
  })

  it('says nothing there either if it stops half way through the answer', async () => {
    let stop!: (e: unknown) => void
    const answer = { ...jsonResponse(null), json: () => new Promise((_, refuse) => { stop = refuse }) } as Response
    vi.stubGlobal('fetch', vi.fn(async () => answer))
    const { unmount } = render(<ImportBar onImported={vi.fn()} />)
    typeUrlAndImport()
    await waitFor(() => expect(stop).toBeDefined())
    unmount()
    stop(new DOMException('gone', 'AbortError'))
    await new Promise((r) => setTimeout(r))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('leaves it to the page as a whole to say they’ve been signed out', async () => {
    const asked = vi.fn(async () => new Response('signed-out', { status: 401 }))
    vi.stubGlobal('fetch', asked)
    const onImported = vi.fn()

    render(<ImportBar onImported={onImported} />)
    typeUrlAndImport()

    await waitFor(() => expect(asked).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'form.import' })).toBeEnabled())
    expect(toast.error).not.toHaveBeenCalled()
    expect(onImported).not.toHaveBeenCalled()
  })

  it('rejects a 200 body that is not actually a recipe', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ unexpected: true })))
    const onImported = vi.fn()

    render(<ImportBar onImported={onImported} />)
    typeUrlAndImport()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('form.importFailed'))
    expect(onImported).not.toHaveBeenCalled()
  })

  it('still hands over a page it could not parse, for its link and title', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
      needsManualEntry: true, name: '', servings: null,
      ingredients: [], instructions: [], sourceUrl: 'https://example.com/pancakes',
    })))
    const onImported = vi.fn()

    render(<ImportBar onImported={onImported} />)
    typeUrlAndImport()

    await waitFor(() => expect(onImported).toHaveBeenCalledOnce())
    expect(toast.error).not.toHaveBeenCalled()
    // Its text is what's to be pasted next.
    expect(line()).toHaveAttribute('aria-expanded', 'true')
  })
})
