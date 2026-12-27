import { Tokenizer } from 'htmlparser2'

// Somebody else's HTML, read one tag after the next. Never built into a tree:
// one nested deep enough takes the whole server down, and fits in a few KB.
interface Reader {
  open: (tag: string, attributes: Map<string, string>) => void // the map is the tag's till the next one
  text: (text: string) => void
  close: (tag: string) => void
}

function read(html: string, { open, text, close }: Reader) {
  const attributes = new Map<string, string>()
  let tag = '', name = '', value = ''
  const ignore = () => {}
  const tokenizer = new Tokenizer({}, {
    onopentagname(start, end) { tag = html.slice(start, end).toLowerCase(); attributes.clear() },
    onattribname(start, end) { name = html.slice(start, end).toLowerCase(); value = '' },
    onattribdata(start, end) { value += html.slice(start, end) },
    onattribentity(code) { value += String.fromCodePoint(code) },
    onattribend() { if (!attributes.has(name)) attributes.set(name, value) },
    onopentagend() { open(tag, attributes) },
    onselfclosingtag() { open(tag, attributes) },
    ontext(start, end) { text(html.slice(start, end)) },
    ontextentity(code) { text(String.fromCodePoint(code)) },
    onclosetag(start, end) { close(html.slice(start, end).toLowerCase()) },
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
const STARTS_LINE = new RegExp(`^(?:${LINE})$`)
const HAS_LINES = new RegExp(`<(?:${LINE})\\b`, 'i')
const MARKUP = /<\/?[a-z][^<>]*>|&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i

function plain(html: string): string {
  let out = '', hidden = false
  // With tags for its lines, a line break in the source is only a space.
  read(HAS_LINES.test(html) ? html.replace(/\s+/g, ' ') : html, {
    open(tag) {
      hidden = tag === 'script' || tag === 'style'
      if (STARTS_LINE.test(tag)) out += '\n'
    },
    text(text) { if (!hidden) out += text },
    close(tag) {
      hidden = false
      if (STARTS_LINE.test(tag)) out += '\n'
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
