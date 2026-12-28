// The page to go on to after signing in: the one that was asked for, signed
// out. It's read from the address bar, where anyone's link can put anything, so
// it only counts if it's a page of this app, and not the signing in itself. "/"
// counts for nothing either: that's where signing in goes anyway.
const HERE = 'http://here'

export function returnTo(next: unknown): string | null {
  if (typeof next !== 'string' || !next.startsWith('/')) return null
  try {
    const url = new URL(next, HERE)
    url.searchParams.delete('_rsc') // Next's own, on what it fetches for a link
    const page = url.pathname + url.search
    // Checked once worked out: "/x/..//else.where" comes to "//else.where",
    // which is another site.
    if (url.origin !== HERE || page.startsWith('//')) return null
    return /^\/($|\?|(login|auth|api)(\/|\?|$))/.test(page) ? null : page
  } catch {
    return null
  }
}

// The login page, to come back from to this one.
export function loginFor(page: string): string {
  const next = returnTo(page)
  return next ? `/login?next=${encodeURIComponent(next)}` : '/login'
}

// Where the link in a "forgot your password" email ends up.
export const NEW_PASSWORD = '/login/new-password'

// The cookie it waits in while they're away: signing in with Google, or opening
// the link in the email that confirms their account. Only /auth/callback sees it.
export const COME_BACK = 'come_back'
export const comeBack = (minutes: number) =>
  ({ path: '/auth/callback', maxAge: minutes * 60, httpOnly: true, sameSite: 'lax' }) as const

// The room's invite link that page is, if it's one: just the part that says which.
export const roomLinkIn = (page: string | null) => page?.match(/^\/join\/([0-9a-f-]{36})$/i)?.[1]
