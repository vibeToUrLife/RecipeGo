import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/push/send', () => ({ notifyRoom: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string) => k }))
vi.mock('@/lib/data/shopping', () => ({ addShoppingItem: vi.fn() }))

import { addShoppingItemAction } from '@/app/shopping-list/actions'
import { addShoppingItem } from '@/lib/data/shopping'

const eggs = { name: 'eggs', isFood: true, quantity: 6, unit: null }
const put = () => vi.mocked(addShoppingItem).mock.lastCall?.[0]

beforeEach(() => vi.mocked(addShoppingItem).mockClear())

describe('adding an item', () => {
  it('goes by the id the page has given it', async () => {
    const id = 'E3000000-0000-4000-8000-000000000001'
    expect(await addShoppingItemAction(null, { id, ...eggs })).toEqual({})
    expect(put()).toMatchObject({ id, name: 'eggs' })
  })

  // A page still open from before there was one, say; the database makes its own.
  it.each([undefined, '', 'tmp-1', 'e3000000-0000-4000-8000-00000000000'])('works without one that’s of any use (%s)', async (id) => {
    expect(await addShoppingItemAction(null, { id, ...eggs })).toEqual({})
    expect(put()?.id).toBeUndefined()
    expect(put()).toMatchObject({ name: 'eggs', quantity: 6 })
  })
})
