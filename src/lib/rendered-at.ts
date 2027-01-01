import 'server-only'

// When the server starts on a page, to go along with it: a copy kept for offline
// can tell how old it is, and an open page asks what has changed since.
export const renderedAt = (): number => Date.now()
