// Links to recipes, as people paste them: on their own, or in the middle of a
// message, where Chinese goes on right after one without a space.
export const LINKS = /https?:\/\/[^\s"'<>\p{Script=Han}\u3000-\u303f\uff00-\uffef]+/giu

// The link that this is, with https:// or without, or null if it's anything
// more. Whether it's one to follow is for url-guard.ts to say.
export function asLink(text: string): string | null {
  const whole = text.trim()
  if (/^[a-z][a-z\d+.-]*:\/\/\S+$/i.test(whole)) return whole
  return /^(?:[a-z\d-]+\.)+[a-z]{2,}(?:[/?#]\S*)?$/i.test(whole) ? `https://${whole}` : null
}

// The first one there is, without the full stop, or the bracket, that ends its sentence.
export function linkIn(text: string): string | null {
  return text.match(LINKS)?.map((link) => /^https?:\/\/.*[^.,;:!?)\]]/i.exec(link)?.[0]).find(Boolean) ?? null
}
