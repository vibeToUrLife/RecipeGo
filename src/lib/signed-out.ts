// What the server answers a page that's still open when its session has ended
// and it asks for something (utils/supabase/middleware.ts). A server action
// fails with it as its message.
export const SIGNED_OUT = 'signed-out'

export const isSignedOut = (e: unknown): boolean => e instanceof Error && e.message === SIGNED_OUT
