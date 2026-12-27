// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasRemoteMatch } from 'next/dist/shared/lib/match-remote-pattern'
import { publicImageUrl } from '@/lib/image-url'

// As Next.js decides whether to fetch and resize a picture.
async function resizes(url: string) {
  vi.resetModules()
  const { default: config } = await import('../../next.config')
  return hasRemoteMatch([], config.images?.remotePatterns ?? [], new URL(url))
}

describe('every page', () => {
  it('can’t be shown inside another site, where its buttons could be pressed unawares', async () => {
    const { default: config } = await import('../../next.config')
    const [{ source, headers }] = await config.headers!()
    expect(source).toBe('/:path*')
    expect(headers).toContainEqual({ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" })
  })
})

describe('the pictures resized', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('are the recipes’ own photos, and no one else’s', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abcdefghijklmnopqrst.supabase.co')
    expect(await resizes(publicImageUrl('11111111-2222-4333-8444-555555555555/0f8a4c2e.jpg')!)).toBe(true)

    expect(await resizes('https://someoneelses.supabase.co/storage/v1/object/public/recipe-images/a/b.jpg')).toBe(false)
    expect(await resizes('https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/other/a.jpg')).toBe(false)
    expect(await resizes(publicImageUrl('../../../../rest/v1/recipes')!)).toBe(false)
    expect(await resizes('https://example.com/a.jpg')).toBe(false)
  })

  it('are none, rather than the build failing, where Supabase isn’t set up', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    expect(await resizes('https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/recipe-images/a/b.jpg')).toBe(false)
  })
})
