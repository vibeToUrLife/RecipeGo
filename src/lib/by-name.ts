import type { Locale } from '@/lib/i18n'

// Names in the order of the page's language, and in the same one wherever it's
// drawn. Left to itself, sorting goes by the language of the machine: a page drawn
// by the server came out in another order in a Chinese browser, which then drew it
// all over again. Nor do any two agree on where a Chinese name goes among others in
// an English page; so there they come after the rest, in the order they have in
// Chinese, on which all do.
export function byName(locale: Locale): (a: string, b: string) => number {
  const { compare } = new Intl.Collator('zh')
  if (locale === 'zh') return compare
  const isHan = (name: string) => Number(/^\P{L}*\p{Script=Han}/u.test(name))
  return (a, b) => isHan(a) - isHan(b) || compare(a, b)
}
