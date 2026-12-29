import { Tokenizer } from 'htmlparser2'

// Somebody else's HTML, read one tag after the next. Never built into a tree:
// one nested deep enough takes the whole server down, and fits in a few KB.
interface Reader {
  // The map is the tag's till the next one. It's at `at`, and what's in it starts at `from`.
  open: (tag: string, attributes: Map<string, string>, at: number, from: number) => void
  text: (text: string) => void
  close: (tag: string, at: number) => void
}

// What's never part of an icon: one that wasn't closed ends there, as in a browser.
const NOT_IN_ICON = /^(?:blockquote|body|br|center|code|dd|div|dl|dt|em|h[1-6]|head|hr|img|li|meta|ol|p|pre|span|strong|table|ul)$/

export function read(html: string, { open, text, close }: Reader) {
  const attributes = new Map<string, string>()
  let at = 0, tag = '', name = '', value = ''
  let icons = 0 // how many <svg> are open: a tag in one may end where it starts, <style/>
  const ignore = () => {}
  const leaveIcon = () => { if (NOT_IN_ICON.test(tag)) for (; icons; icons--) close('svg', at) }
  const tokenizer = new Tokenizer({}, {
    onopentagname(start, end) { at = start - 1; tag = html.slice(start, end).toLowerCase(); attributes.clear() },
    onattribname(start, end) { name = html.slice(start, end).toLowerCase(); value = '' },
    onattribdata(start, end) { value += html.slice(start, end) },
    onattribentity(code) { value += String.fromCodePoint(code) },
    onattribend() { if (!attributes.has(name)) attributes.set(name, value) },
    onopentagend(end) {
      leaveIcon()
      if (tag === 'svg') icons++
      open(tag, attributes, at, end + 1)
    },
    onselfclosingtag(end) {
      leaveIcon()
      open(tag, attributes, at, end + 1)
      if (icons || tag === 'svg') close(tag, end + 1)
    },
    isInForeignContext: () => icons > 0,
    ontext(start, end) { text(html.slice(start, end)) },
    ontextentity(code) { text(String.fromCodePoint(code)) },
    onclosetag(start, end) {
      const closed = html.slice(start, end).toLowerCase()
      if (closed === 'svg' && icons) icons--
      close(closed, start - 2)
    },
    oncdata: ignore, oncomment: ignore, ondeclaration: ignore, onend: ignore, onprocessinginstruction: ignore,
  })
  tokenizer.write(html)
  tokenizer.end()
}

export interface Page {
  title: string
  jsonLd: string[] // the page's JSON-LD blocks, as they stand
}

export function readPage(html: string): Page {
  const jsonLd: string[] = []
  let title: string | null = null // the first: icons in the page have titles of their own
  let shared = '' // the title it's shared under, mostly without the site's name
  let inside: 'title' | 'json' | null = null
  read(html, {
    open(tag, attributes) {
      if (tag === 'title' && title === null) {
        title = ''
        inside = 'title'
      } else if (tag === 'script' && /^\s*application\/ld\+json/i.test(attributes.get('type') ?? '')) {
        jsonLd.push('')
        inside = 'json'
      } else if (tag === 'meta' && attributes.get('property') === 'og:title') {
        shared ||= attributes.get('content') ?? ''
      }
    },
    text(text) {
      if (inside === 'title') title += text
      else if (inside === 'json') jsonLd[jsonLd.length - 1] += text
    },
    close() { inside = null },
  })
  return { title: (oneLine(shared) || oneLine(title ?? '')).slice(0, 200), jsonLd }
}

// Tags a browser starts a new line at.
const LINE = 'address|article|aside|blockquote|br|dd|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|li|main|ol|p|pre|section|table|tr|ul'
export const STARTS_LINE = new RegExp(`^(?:${LINE})$`)
const HAS_LINES = new RegExp(`<(?:${LINE})\\b`, 'i')
const MARKUP = /<\/?[a-z][^<>]*>|&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i

function plain(html: string): string {
  let out = '', hidden = false, apart = false
  // With tags for its lines, a line break in the source is only a space.
  read(HAS_LINES.test(html) ? html.replace(/\s+/g, ' ') : html, {
    open(tag) {
      hidden = tag === 'script' || tag === 'style'
      if (STARTS_LINE.test(tag)) out += '\n'
      // Set apart by nothing but their style: <span>2</span><span>eggs</span>.
      else if (tag === 'td' || (apart && tag === 'span')) out += ' '
      apart = false
    },
    text(text) {
      if (!hidden) out += text
      apart = false
    },
    close(tag) {
      hidden = false
      if (STARTS_LINE.test(tag)) out += '\n'
      if (tag === 'span') apart = true
    },
  })
  return out
}

// The lines of a text that may be HTML, as someone reading it would see them.
export function linesOf(text: string): string[] {
  let out = text
  // Twice, for sites that escape what's been escaped already.
  for (let i = 0; i < 2 && MARKUP.test(out); i++) out = plain(out)
  return out.split(/[\r\n\u2028\u2029]+/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

export const oneLine = (text: string) => linesOf(text).join(' ')
