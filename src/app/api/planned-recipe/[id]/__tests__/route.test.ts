import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/data/recipes', () => ({ getRecipe: vi.fn() }))
vi.mock('@/lib/data/pantry', () => ({ atHomeOf: vi.fn() }))

import { GET } from '@/app/api/planned-recipe/[id]/route'
import { atHomeOf } from '@/lib/data/pantry'
import { getRecipe } from '@/lib/data/recipes'
import { getPlannedRecipe } from '@/lib/plan/planned-recipe'

const laksa = { id: 'r1', room_id: 'room-1', title: 'Laksa', ingredients: [], steps: [] } as unknown as NonNullable<Awaited<ReturnType<typeof getRecipe>>>
const atHome = new Map([['prawns', [{ name: 'Prawns', amount: '', foods: ['prawn'], keys: ['prawn'], names: ['prawns'] }]]])

// What the page asks for, answered by the server's own code.
const asked = vi.fn(async (path: string) => GET(new Request(new URL(path, 'http://app.test')), { params: Promise.resolve({ id: path.split('/').at(-1)! }) }))
vi.stubGlobal('fetch', asked)
afterEach(() => asked.mockClear())

describe('a planned meal’s recipe', () => {
  it('comes with what there is at home of its ingredients', async () => {
    vi.mocked(getRecipe).mockResolvedValue(laksa)
    vi.mocked(atHomeOf).mockResolvedValue(atHome)
    expect(await getPlannedRecipe('r1')).toEqual({ ...laksa, atHome })
    expect(getRecipe).toHaveBeenCalledExactlyOnceWith('r1')
    expect(atHomeOf).toHaveBeenCalledExactlyOnceWith(laksa)
    expect((await asked.mock.results[0].value).headers.get('cache-control')).toContain('no-store')
  })

  it('is nothing when it isn’t there, or isn’t theirs to see', async () => {
    vi.mocked(getRecipe).mockResolvedValue(null)
    expect(await getPlannedRecipe('r1')).toBeNull()
  })

  it('fails when the server does', async () => {
    asked.mockResolvedValueOnce(new Response('oh dear', { status: 500 }) as never)
    await expect(getPlannedRecipe('r1')).rejects.toThrow('500')
  })
})
