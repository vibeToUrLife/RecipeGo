import { beforeEach, describe, expect, it, vi } from 'vitest'
import { redirect } from 'next/navigation'
import { toast } from 'sonner'
import { attempt, type Answer } from '@/lib/attempt'
import { catchUp } from '@/lib/catch-up'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
beforeEach(() => {
  vi.mocked(toast.error).mockClear()
  vi.mocked(catchUp).mockClear()
})

describe('attempt', () => {
  it('hands back the answer when it worked, saying nothing', async () => {
    expect(await attempt(async (): Promise<Answer<{ meals: number }>> => ({ meals: 3 }), 'It failed')).toEqual({ meals: 3 })
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('says what the action says was wrong', async () => {
    expect(await attempt(async () => ({ error: 'That name is taken' }), 'It failed')).toBeNull()
    expect(toast.error).toHaveBeenCalledWith('That name is taken')
    expect(catchUp).not.toHaveBeenCalled()
  })

  it('says it failed when it threw, or there was no answer', async () => {
    expect(await attempt(() => Promise.reject(new TypeError('Failed to fetch')), 'It failed')).toBeNull()
    expect(toast.error).toHaveBeenCalledWith('It failed')
  })

  // The signal may have gone after it was saved: the page showed it undone, and
  // went on doing so.
  it('has the page catch up when there was no answer, as it may have been saved', async () => {
    await attempt(() => Promise.reject(new TypeError('Failed to fetch')), 'It failed')
    expect(catchUp).toHaveBeenCalledOnce()
  })

  // With the server in trouble, a page asked for anew would come back as the
  // error page, in place of the one they're on.
  it('leaves the page as it is when it was the server that failed', async () => {
    await attempt(() => Promise.reject(Object.assign(new Error('An error occurred'), { digest: '123' })), 'It failed')
    expect(toast.error).toHaveBeenCalledWith('It failed')
    expect(catchUp).not.toHaveBeenCalled()
  })

  it('leaves it to the page to say they’ve been signed out', async () => {
    expect(await attempt(() => Promise.reject(new Error('signed-out')), 'It failed')).toBeNull()
    expect(toast.error).not.toHaveBeenCalled()
    expect(catchUp).not.toHaveBeenCalled()
  })

  it('lets a move to another page through, which isn’t a failure', async () => {
    await expect(attempt(async () => redirect('/rooms'), 'It failed')).rejects.toThrow('NEXT_REDIRECT')
    expect(toast.error).not.toHaveBeenCalled()
  })
})
