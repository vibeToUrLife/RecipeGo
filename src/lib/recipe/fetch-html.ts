import { Agent, fetch as undiciFetch, type Response as UndiciResponse } from 'undici'
import { lookup as dnsLookup } from 'node:dns'
import type { LookupFunction } from 'node:net'
import { isBlockedImportUrl, isBlockedAddress } from '@/lib/recipe/url-guard'
import type { ImportProblem } from '@/lib/recipe/types'

const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 5 // a short link, then http to https, to www, to the page's present address
const MAX_BYTES = 3 * 1024 * 1024 // 3 MiB — ample for recipe HTML, bounds memory

// A page that can't be had, for a reason worth telling.
export class PageProblem extends Error {
  constructor(readonly problem: ImportProblem, message: string) {
    super(message)
  }
}

interface LookupAddress { address: string; family: number }

// DNS lookup used by the undici Agent's connector. It resolves every address a
// hostname points at, refuses the whole connection if ANY of them is a
// private/loopback/link-local/ULA address, and otherwise hands the vetted IP
// straight to the socket.
//
// Why validate *inside* the lookup (socket pinning) rather than "resolve, check,
// then fetch(url)"? Because a plain fetch re-resolves the hostname independently
// when it opens the socket. Between our check and that second resolution an
// attacker's DNS server can return a fresh answer — a public IP the first time
// (passes the check) and 169.254.169.254 the second time (the actual connect).
// That TOCTOU is exactly DNS rebinding. Here undici connects to precisely the
// address this function returns, so the IP we approved is the IP we talk to;
// there is no second, unchecked resolution.
function guardedLookup(
  hostname: string,
  options: { all?: boolean; family?: number },
  callback: (err: NodeJS.ErrnoException | null, address?: string | LookupAddress[], family?: number) => void,
): void {
  dnsLookup(hostname, { all: true }, (err, resolved) => {
    if (err) return callback(err)
    const addrs = resolved as unknown as LookupAddress[]
    if (addrs.length === 0) return callback(new Error(`No addresses for ${hostname}`))
    for (const a of addrs) {
      if (isBlockedAddress(a.address)) {
        return callback(new Error(`Blocked private address for ${hostname}: ${a.address}`))
      }
    }
    if (options.all) return callback(null, addrs)
    const pick = options.family ? addrs.find((a) => a.family === options.family) ?? addrs[0] : addrs[0]
    callback(null, pick.address, pick.family)
  })
}

// One shared agent: the validating connector is applied to every connection,
// including each redirect hop (a new connection through the same agent).
const safeAgent = new Agent({ connect: { lookup: guardedLookup as unknown as LookupFunction } })

// Read the body but never buffer more than MAX_BYTES. `res.text()` would buffer
// the whole response, so a malicious/huge page could exhaust memory. We stream,
// count bytes, and abort the moment the cap is crossed.
async function readCapped(res: UndiciResponse): Promise<Buffer> {
  const declared = Number(res.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    throw new Error(`Response too large: ${declared} bytes`)
  }
  if (!res.body) return Buffer.alloc(0)
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_BYTES) throw new Error(`Response exceeded ${MAX_BYTES} bytes`)
      chunks.push(value)
    }
    return Buffer.concat(chunks)
  } finally {
    // Release the socket if we bailed out early (over-size / abort).
    reader.cancel().catch(() => {})
  }
}

// Older sites, Chinese ones above all, are often not in UTF-8 but in GBK or
// Big5, which is said in the header or near the top of the page. Text that
// isn't UTF-8 is as good as never valid as it, so that's tried first, and a
// wrong word about it does no harm.
function decode(page: Buffer, contentType: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(page)
  } catch {}
  const charset = /charset\s*=\s*["']?([^\s"'/>;]+)/i
  const said = contentType.match(charset) ?? page.toString('latin1', 0, 4096).match(charset)
  try {
    return new TextDecoder(said?.[1]).decode(page)
  } catch {
    return new TextDecoder().decode(page) // not an encoding there is
  }
}

// What a site that won't give the page means by its answer. Many turn away
// anything that isn't a browser with a person at it, each with its own number.
function problemOf(status: number): ImportProblem {
  if (status === 404 || status === 410) return 'missing'
  return status < 500 ? 'refused' : 'unreachable'
}

export async function fetchHtml(url: string): Promise<string> {
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    let current = url
    for (let hop = 0; ; hop++) {
      // Re-run the full static guard on EVERY hop, not just the first URL — a
      // redirect can point at a new scheme or a literal private IP.
      if (isBlockedImportUrl(current)) throw new PageProblem('unreachable', `Blocked URL: ${current}`)

      const res = await undiciFetch(current, {
        redirect: 'manual', // we follow redirects ourselves so each hop is re-validated
        signal: controller.signal,
        dispatcher: safeAgent, // resolved-IP validation + socket pinning happen here
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
      }).catch((e: unknown) => {
        throw new PageProblem('unreachable', String((e as Error).cause ?? e))
      })

      const redirect = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
      const contentType = res.headers.get('content-type') ?? ''
      if (res.ok && /html/i.test(contentType)) return decode(await readCapped(res), contentType)

      // Not the page, so what more there is of it needn't be waited for.
      res.body?.cancel().catch(() => {})
      if (res.ok) throw new PageProblem('notAPage', `Not HTML: ${contentType}`)
      if (!redirect) throw new PageProblem(problemOf(res.status), `Fetch failed: ${res.status}`)
      if (hop >= MAX_REDIRECTS) throw new PageProblem('unreachable', 'Too many redirects')
      // Resolve relative redirects against the current URL; the next loop
      // iteration re-validates it (static guard + connect-time resolved-IP check).
      current = new URL(redirect, current).toString()
    }
  } catch (e) {
    throw controller.signal.aborted ? new PageProblem('unreachable', `Took over ${TIMEOUT_MS} ms`) : e
  } finally {
    clearTimeout(t)
  }
}
