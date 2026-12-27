// @vitest-environment node
//
// Redirect re-validation, response-size cap, and the happy path. A real loopback
// HTTP server is the fixture; url-guard is replaced with a controllable double
// that ALLOWS the loopback server (so it can be reached) but BLOCKS the private
// redirect target — the only way to exercise a real server without the real
// guard refusing the loopback connection outright.
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

const guard = vi.hoisted(() => ({
  // Block only the metadata target; allow the loopback fixture.
  isBlockedImportUrl: vi.fn((u: string) => u.includes('169.254.169.254')),
  isBlockedAddress: vi.fn((ip: string) => ip === '169.254.169.254'),
}))
vi.mock('@/lib/recipe/url-guard', () => guard)

import { fetchHtml } from '@/lib/recipe/fetch-html'

// A word in the encoding, what the server says of it, what the page does.
const encoded: Record<string, [string, string, string]> = {
  'GBK, said by the server': ['baecc9d5c8e2', 'text/html; charset=GBK', ''],
  'GB2312, said by the page': ['baecc9d5c8e2', 'text/html', '<meta http-equiv="Content-Type" content="text/html; charset=gb2312">'],
  'Big5, said by the page': ['acf5bf4ea6d7', 'text/html', "<meta charset='big5'>"],
  'ISO-8859-1': ['6372e86d65', 'text/html; charset="ISO-8859-1"', ''],
  'UTF-8, called something else': ['e7baa2e783a7e88289', 'text/html; charset=iso-8859-1', ''],
  'UTF-8, called nothing': ['e7baa2e783a7e88289', 'text/html', ''],
  'an encoding there isn’t': ['6372ff6d', 'text/html; charset=martian', ''],
}

let server: Server
let base: string
let hits: string[] = []

beforeAll(async () => {
  server = createServer((req, res: ServerResponse) => {
    res.on('error', () => {}) // swallow ECONNRESET when the client aborts an over-size read
    hits.push(req.url ?? '')
    if (req.url === '/ok') {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('<html><body><h1>ok</h1></body></html>')
    } else if (req.url === '/redirect') {
      res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data' })
      res.end()
    } else if (req.url === '/big') {
      res.writeHead(200, { 'content-type': 'text/html' })
      const chunk = 'a'.repeat(64 * 1024)
      const target = 4 * 1024 * 1024 // 4 MiB — over the 3 MiB cap
      let sent = 0
      const pump = () => {
        while (sent < target) {
          sent += chunk.length
          if (!res.write(chunk)) { res.once('drain', pump); return }
        }
        res.end()
      }
      pump()
    } else if (req.url === '/moved') {
      res.writeHead(301, { location: '/ok' })
      res.end('<a href="/ok">Moved</a>')
    } else if (req.url === '/round') {
      res.writeHead(302, { location: '/round' }); res.end()
    } else if (req.url === '/hangs') {
      req.socket.destroy()
    } else if (req.url?.startsWith('/status/')) {
      res.writeHead(Number(req.url.slice(8)), { 'content-type': 'text/html' }); res.end('No.')
    } else if (req.url === '/photo') {
      res.writeHead(200, { 'content-type': 'image/jpeg' }); res.end('jpeg')
    } else if (req.url?.startsWith('/in/')) {
      const [bytes, header, meta] = encoded[decodeURIComponent(req.url.slice(4))]
      res.writeHead(200, { 'content-type': header })
      res.end(Buffer.concat([Buffer.from(`<html><head>${meta}</head><body>`), Buffer.from(bytes, 'hex'), Buffer.from('</body></html>')]))
    } else {
      res.writeHead(404); res.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))
beforeEach(() => { hits = []; guard.isBlockedImportUrl.mockClear(); guard.isBlockedAddress.mockClear() })

describe('fetchHtml — redirects and size cap', () => {
  it('reads a normal small HTML page (happy path)', async () => {
    const html = await fetchHtml(`${base}/ok`)
    expect(html).toContain('<h1>ok</h1>')
  })

  it('rejects a redirect to a private address and re-validates every hop', async () => {
    await expect(fetchHtml(`${base}/redirect`)).rejects.toThrow()
    // The per-hop static guard ran on the redirect TARGET, not just the entry URL.
    expect(guard.isBlockedImportUrl).toHaveBeenCalledWith(
      expect.stringContaining('169.254.169.254'),
    )
    // The metadata endpoint itself was never fetched — the server only saw /redirect.
    expect(hits).toEqual(['/redirect'])
  })

  it('follows a page to where it has moved, but not round in circles', async () => {
    expect(await fetchHtml(`${base}/moved`)).toContain('<h1>ok</h1>')
    await expect(fetchHtml(`${base}/round`)).rejects.toThrow('Too many redirects')
  })

  it.each([
    ['/status/403', 'refused'], ['/status/429', 'refused'], ['/status/404', 'missing'], ['/status/410', 'missing'], ['/status/502', 'unreachable'],
    ['/hangs', 'unreachable'], ['/redirect', 'unreachable'], ['/photo', 'notAPage'],
  ])('says what’s wrong with %s: %s', async (path, problem) => {
    await expect(fetchHtml(base + path)).rejects.toMatchObject({ problem })
  })

  it.each([
    ['GBK, said by the server', '红烧肉'],
    ['GB2312, said by the page', '红烧肉'],
    ['Big5, said by the page', '紅燒肉'],
    ['ISO-8859-1', 'crème'],
    ['UTF-8, called something else', '红烧肉'],
    ['UTF-8, called nothing', '红烧肉'],
    ['an encoding there isn’t', 'cr\uFFFDm'],
  ])('reads a page in %s', async (encoding, word) => {
    expect(await fetchHtml(`${base}/in/${encodeURIComponent(encoding)}`)).toContain(`<body>${word}</body>`)
  })

  it('aborts an over-size response body instead of buffering it all', async () => {
    await expect(fetchHtml(`${base}/big`)).rejects.toThrow(/exceeded|too large/i)
  })
})
