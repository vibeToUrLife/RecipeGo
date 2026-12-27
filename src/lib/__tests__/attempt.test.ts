import { beforeEach, describe, expect, it, vi } from 'vitest'
import { redirect } from 'next/navigation'
import { toast } from 'sonner'
import { attempt, type Answer } from '@/lib/attempt'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
beforeEach(() => vi.mocked(toast.error).mockClear())

describe('attempt', () => {
  it('hands back the answer when it worked, saying nothing', async () => {
    expect(await attempt(async (): Promise<Answer<{ meals: number }>> => ({ meals: 3 }), 'It failed')).toEqual({ meals: 3 })
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('says what the action says was wrong', async () => {
    expect(await attempt(async () => ({ error: 'That name is taken' }), 'It failed')).toBeNull()
    expect(toast.error).toHaveBeenCalledWith('That name is taken')
  })

  it('says it failed when it threw, or there was no answer', async () => {
    expect(await attempt(() => Promise.reject(new TypeError('Failed to fetch')), 'It failed')).toBeNull()
    expect(toast.error).toHaveBeenCalledWith('It failed')
  })

  it('leaves it to the page to say they’ve been signed out', async () => {
    expect(await attempt(() => Promise.reject(new Error('signed-out')), 'It failed')).toBeNull()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('lets a move to another page through, which isn’t a failure', async () => {
    await expect(attempt(async () => redirect('/rooms'), 'It failed')).rejects.toThrow('NEXT_REDIRECT')
    expect(toast.error).not.toHaveBeenCalled()
  })
})
