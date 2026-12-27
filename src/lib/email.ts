export function normalizeEmail(raw: string): string { return raw.trim().toLowerCase() }
export function isValidEmail(raw: string): boolean {
  const email = raw.trim()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}
