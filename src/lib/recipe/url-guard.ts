// Which addresses the importer may fetch from: only public ones. A link can be
// checked as it's written here, but what its host turns out to be, and where
// it redirects to, only while fetching: see fetch-html.ts.
import { BlockList, isIP } from 'node:net'

function ranges(family: 'ipv4' | 'ipv6', ...nets: string[]): BlockList {
  const list = new BlockList()
  for (const net of nets) {
    const [address, prefix] = net.split('/')
    list.addSubnet(address, Number(prefix), family)
  }
  return list
}

// This machine, private networks, the cloud's own services (169.254.169.254),
// addresses kept for tests and for documentation, multicast and up.
const NOT_PUBLIC = ranges('ipv4',
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
  '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/3')

// Of IPv6 only 2000::/3 is given out. That leaves out this machine, private
// networks and IPv4 addresses in IPv6 clothes; the ones within it that aren't
// anyone's, or wrap an IPv4 address, are the second list.
const PUBLIC_IPV6 = ranges('ipv6', '2000::/3')
const NOT_PUBLIC_IPV6 = ranges('ipv6', '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20')

// Anything that isn't an address isn't a public one.
export function isBlockedAddress(address: string): boolean {
  const ip = address.split('%')[0] // fe80::1%eth0
  if (isIP(ip) === 4) return NOT_PUBLIC.check(ip, 'ipv4')
  if (isIP(ip) === 6) return !PUBLIC_IPV6.check(ip, 'ipv6') || NOT_PUBLIC_IPV6.check(ip, 'ipv6')
  return true
}

// The longest address there is: past that it's something else that was pasted.
const MAX_LENGTH = 4000

export function isBlockedImportUrl(raw: string): boolean {
  if (raw.length > MAX_LENGTH) return true
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return true
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true
  // An address in the link, however it's written there (0x7f.1), has been put
  // the usual way by now; one of IPv6 is in brackets.
  const host = url.hostname.replace(/^\[|\]$|\.$/g, '')
  if (isIP(host)) return isBlockedAddress(host)
  return /(?:^|\.)(?:localhost|local|internal)$/.test(host)
}
