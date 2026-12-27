import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
// after() runs its work once the response has gone; here, when told to.
let later: (() => Promise<unknown>)[]
vi.mock('next/server', () => ({ after: (work: () => Promise<unknown>) => { later.push(work) } }))
const gone = async () => { for (const work of later.splice(0)) await work() }

// The signed-in user's client, which looks recipes up, and the server's own.
let asked: string[]
let answer: { data: unknown; error: unknown }
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => ({
      select: (what: string) => ({
        eq: async (column: string, value: string) => { asked.push(`${table}(${what}) ${column}=${value}`); return answer },
      }),
    }),
  }),
}))
const rpc = vi.fn()
const remove = vi.fn()
const exists = vi.fn()
const createServerClient = vi.fn((_url: string, _key: string) => ({
  rpc,
  storage: { from: (bucket: string) => (bucket === 'recipe-images' ? { remove, exists } : {}) },
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: (url: string, key: string) => createServerClient(url, key) }))

import { clearUnusedPhotos, photosIn, photosOf, withoutLostPhotos } from '@/lib/data/photos'
import type { RecipeFormData } from '@/lib/db-types'

const photo = (n: number) => `a0000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-${String(n).padStart(12, '0')}.jpg`

beforeEach(() => {
  later = []
  asked = []
  answer = { data: [], error: null }
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.supabase.co')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key')
  createServerClient.mockClear()
  rpc.mockReset().mockResolvedValue({ data: [], error: null })
  remove.mockReset().mockResolvedValue({ data: [], error: null })
  exists.mockReset().mockResolvedValue({ data: true, error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('the photos of a recipe', () => {
  it('are its own and its steps’', () => {
    expect(photosIn({ image_path: 'a.jpg', steps: [{ image_path: null }, { image_path: 'b.jpg' }] })).toEqual(['a.jpg', 'b.jpg'])
    expect(photosIn({ image_path: null, steps: null })).toEqual([])
  })

  it('are looked up for one, or for all in a room', async () => {
    answer.data = [
      { image_path: 'a.jpg', steps: [{ image_path: 'b.jpg' }] },
      { image_path: null, steps: [{ image_path: null }, { image_path: 'c.jpg' }] },
    ]
    expect(await photosOf({ room: 'room-1' })).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
    await photosOf({ recipe: 'r1' })
    expect(asked).toEqual(['recipes(image_path, steps(image_path)) room_id=room-1', 'recipes(image_path, steps(image_path)) id=r1'])
  })

  it('that can’t be looked up don’t stop what’s being done', async () => {
    answer = { data: null, error: { message: 'down' } }
    expect(await photosOf({ recipe: 'r1' })).toEqual([])
  })
})

describe('clearUnusedPhotos', () => {
  it('takes out what the database says nothing uses, and nothing else', async () => {
    rpc.mockResolvedValue({ data: [photo(2), photo(9)], error: null })
    clearUnusedPhotos([photo(1), photo(2)])
    expect(rpc).not.toHaveBeenCalled() // the answer to the user doesn't wait for it
    await gone()
    expect(createServerClient).toHaveBeenCalledWith('https://db.example.supabase.co', 'service-role-key')
    expect(rpc.mock.calls).toEqual([['unused_photos', { p_left: [photo(1), photo(2)] }]])
    expect(remove.mock.calls).toEqual([[[photo(2), photo(9)]]])
  })

  it('has nothing to take out when all are in use', async () => {
    clearUnusedPhotos([photo(1)])
    await gone()
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(remove).not.toHaveBeenCalled()
  })

  it('goes on while there are more, but not for ever', async () => {
    const full = Array.from({ length: 100 }, (_, n) => photo(n))
    rpc.mockResolvedValueOnce({ data: full, error: null }).mockResolvedValueOnce({ data: [photo(500)], error: null })
    clearUnusedPhotos([])
    await gone()
    expect(remove.mock.calls).toEqual([[full], [[photo(500)]]])

    remove.mockClear()
    rpc.mockResolvedValue({ data: full, error: null })
    clearUnusedPhotos([])
    await gone()
    expect(remove).toHaveBeenCalledTimes(10)
  })

  it.each([
    ['the database', () => rpc.mockResolvedValue({ data: null, error: new Error('down') })],
    ['storage', () => { rpc.mockResolvedValue({ data: [photo(1)], error: null }); remove.mockResolvedValue({ data: null, error: new Error('down') }) }],
  ])('leaves them for another time when %s can’t be reached', async (_, breaks) => {
    breaks()
    clearUnusedPhotos([photo(1)])
    await expect(gone()).resolves.toBeUndefined()
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledWith(expect.any(String), new Error('down'))
  })

  it('does nothing without the server’s key', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    clearUnusedPhotos([photo(1)])
    await gone()
    expect(createServerClient).not.toHaveBeenCalled()
  })
})

describe('withoutLostPhotos', () => {
  const input = (image_path: string | null | undefined, steps: [string, string | null][]) => ({
    title: 'Soup', ...(image_path === undefined ? {} : { image_path }), ingredients: [],
    steps: steps.map(([text, image], i) => ({ step_number: i + 1, text, image_path: image })),
  }) as unknown as RecipeFormData
  const lose = (...ns: number[]) => exists.mockImplementation(async (p: string) => ({ data: !ns.map(photo).includes(p), error: null }))

  it('keeps the photos that are there', async () => {
    const form = input(photo(1), [['Chop', photo(2)], ['Fry', null]])
    expect(await withoutLostPhotos(form)).toEqual(form)
  })

  // Left out, a recipe that exists keeps the photo it has, and a new one has none.
  it('leaves out the recipe’s own when it’s gone', async () => {
    lose(1)
    const saved = await withoutLostPhotos(input(photo(1), [['Chop', photo(2)]]))
    expect('image_path' in saved).toBe(false)
    expect(saved.steps).toEqual([{ step_number: 1, text: 'Chop', image_path: photo(2) }])
  })

  it('takes one off a step, and the step away if that was all of it', async () => {
    lose(2, 3)
    const saved = await withoutLostPhotos(input(null, [['Chop', photo(2)], ['', photo(3)], ['Fry', photo(4)]]))
    expect(saved.image_path).toBeNull()
    expect(saved.steps).toEqual([{ step_number: 1, text: 'Chop', image_path: null }, { step_number: 2, text: 'Fry', image_path: photo(4) }])
  })

  it('doesn’t take a photo for gone when it can’t tell', async () => {
    exists.mockRejectedValue(new Error('down'))
    const form = input(photo(1), [['Chop', photo(2)]])
    expect(await withoutLostPhotos(form)).toEqual(form)
  })

  // The address is asked with the server's key, so it has to be a photo's.
  it('asks only for what’s named like a photo', async () => {
    const form = input('../../../rest/v1/profiles?x=.jpg', [['Chop', 'p.jpg']])
    expect(await withoutLostPhotos(form)).toEqual(form)
    expect(exists).not.toHaveBeenCalled()
  })

  it('leaves an untouched photo untouched, and without the server’s key everything', async () => {
    lose(1, 2)
    const form = input(undefined, [['Chop', null]])
    expect(await withoutLostPhotos(form)).toEqual(form)
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    expect(await withoutLostPhotos(input(photo(1), []))).toEqual(input(photo(1), []))
  })
})
