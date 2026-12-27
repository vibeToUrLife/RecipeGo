// Whether a cookie is (a piece of) the signed-in session: Supabase keeps it in
// sb-<project>-auth-token, in numbered pieces when it's long.
export const isSessionCookie = (name: string): boolean => /^sb-.+-auth-token(\.\d+)?$/.test(name)
