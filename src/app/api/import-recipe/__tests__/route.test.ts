// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))

vi.mock('@/lib/recipe/fetch-html', async (original) => ({ ...(await original<object>()), fetchHtml: vi.fn() }))

// The database, as it answers whoever is signed in: how long to wait before
// another import, and a recipe that's shared.
const turn = vi.fn()
const sharedRecipe = vi.fn()
const rpc = vi.fn(async (name: string) => (name === 'take_import_turn' ? turn() : sharedRecipe()))
vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn(async () => ({ rpc })) }))

import { POST } from '../route'
import { fetchHtml, PageProblem } from '@/lib/recipe/fetch-html'

const page = (recipe: object, head = '') => `<head><title>The page</title>${head}<script type="application/ld+json">${JSON.stringify(recipe)}</script></head>`
const pancakes = { '@type': 'Recipe', name: 'Pancakes', recipeIngredient: ['200g flour'], recipeInstructions: ['Mix'] }

function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost/api/import-recipe', {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  })
}

describe('POST /api/import-recipe', () => {
  beforeEach(() => {
    turn.mockReset().mockReturnValue({ data: 0, error: null })
    sharedRecipe.mockReset().mockReturnValue({ data: null, error: null })
    vi.mocked(fetchHtml).mockReset().mockResolvedValue(page(pancakes))
  })

  const imported = async (html: string) => {
    vi.mocked(fetchHtml).mockResolvedValue(html)
    return (await POST(req({ url: 'https://example.com/r' }))).json()
  }

  it('returns 400 for missing/invalid url', async () => {
    expect((await POST(req({}))).status).toBe(400)
    expect((await POST(req({ url: { href: 'https://example.com' } }))).status).toBe(400)
  })
  it('returns 400 for non-http url (SSRF guard)', async () => {
    const res = await POST(req({ url: 'file:///etc/passwd' }))
    expect(res.status).toBe(400)
  })
  it('returns normalized recipe for a valid url', async () => {
    const res = await POST(req({ url: 'https://example.com/r' }))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.name).toBe('Pancakes')
    expect(json.ingredients).toEqual(['200g flour'])
    expect(json.needsManualEntry).toBeUndefined()
  })
  it('fetches nothing when they’ve had their imports for now, and says how long to wait', async () => {
    turn.mockReturnValue({ data: 42, error: null })
    const blocked = await POST(req({ url: 'https://example.com/r' }))
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('Retry-After')).toBe('42')
    expect(fetchHtml).not.toHaveBeenCalled()
  })
  it('counts only what it would fetch', async () => {
    await POST(req({ url: 'file:///etc/passwd' }))
    expect(turn).not.toHaveBeenCalled()
  })
  it('fetches nothing without knowing who’s asking', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    turn.mockReturnValue({ data: null, error: { code: '42501' } })
    // Not that they're signed out: the proxy sees to that, before it gets here.
    expect((await POST(req({ url: 'https://example.com/r' }))).status).toBe(503)
    expect(fetchHtml).not.toHaveBeenCalled()
  })

  it('leaves a page without a recipe to be typed in, under its title', async () => {
    expect(await imported('<title>Our story</title>')).toMatchObject({ needsManualEntry: true, name: 'Our story', ingredients: [], instructions: [] })
  })
  it('reads a recipe that’s only in the page’s text, and says that it did', async () => {
    const written = '<title>Pancakes</title><h2>Ingredients</h2><p>200 g flour</p><p>2 eggs</p><h2>Method</h2><p>Whisk it all together, then fry it in butter, one at a time.</p>'
    expect(await imported(written)).toMatchObject({ name: 'Pancakes', ingredients: ['200 g flour', '2 eggs'], fromText: true })
  })
  it('takes a recipe with nothing but a name as none', async () => {
    expect(await imported(page({ '@type': 'Recipe', name: 'Stew' }))).toMatchObject({ needsManualEntry: true, name: 'Stew' })
    expect(await imported(page({ '@type': 'Recipe', recipeInstructions: ['Mix'] }))).toMatchObject({ name: 'The page', instructions: ['Mix'] })
  })
  it('says why a page couldn’t be had', async () => {
    vi.mocked(fetchHtml).mockRejectedValue(new PageProblem('refused', 'Fetch failed: 403'))
    expect(await (await POST(req({ url: 'https://example.com/r' }))).json()).toMatchObject({ needsManualEntry: true, problem: 'refused' })
    vi.mocked(fetchHtml).mockRejectedValue(new Error('Response too large'))
    expect((await (await POST(req({ url: 'https://example.com/r' }))).json()).problem).toBeUndefined()
  })

  describe('with a link to a recipe of this app', () => {
    const url = 'https://recipego.example/recipes/11111111-1111-4111-8111-111111111111'
    const share = () => POST(req({ url }, { 'x-forwarded-host': 'recipego.example' }))

    it('takes it as it is, without fetching the page', async () => {
      sharedRecipe.mockReturnValue({ data: { title: 'Laksa', servings: 2, ingredients: [{ name: 'prawns', quantity: 0.333, unit: 'kg' }], steps: ['Boil.'] }, error: null })
      expect(await (await share()).json()).toMatchObject({
        name: 'Laksa', servings: 2, structuredIngredients: [{ name: 'prawns', quantity: 0.333, unit: 'kg' }], instructions: ['Boil.'],
      })
      expect(fetchHtml).not.toHaveBeenCalled()
    })
    it('says so when it’s gone', async () => {
      expect(await (await share()).json()).toMatchObject({ needsManualEntry: true, problem: 'missing' })
    })
  })
})
