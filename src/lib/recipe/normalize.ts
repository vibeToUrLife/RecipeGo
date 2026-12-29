import type { ImportedRecipe } from '@/lib/recipe/types'
import { linesOf, oneLine } from '@/lib/recipe/html'
import { ingredientsIn, isNode, type JsonLdNode } from '@/lib/recipe/json-ld'
import { MAX_MINUTES, MAX_SERVINGS } from '@/lib/recipe/limits'
import { parseIngredientLine } from '@/lib/recipe/parse-ingredient'

// Past what any recipe has: thousands of rows stop the browser the form is in,
// and a text of a million digits stops the server.
const MAX_ROWS = 200
const MAX_NAME = 200
const MAX_INGREDIENT = 500
const MAX_STEP = 5000
const MAX_FIGURE = 100 // a time, or how many it serves

const capped = (rows: string[], length: number) => rows.slice(0, MAX_ROWS).map((row) => row.slice(0, length))

function textOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(textOf).find(Boolean) ?? ''
  if (isNode(value)) return textOf(value['@value'] ?? value.text ?? value.name)
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

// A time as the standard has it (PT1H30M, P0DT0H35M), and as sites write it
// anyway: P1H30M, PT90, "1 hour 30 minutes", 1:30.
const MINUTES: Record<string, number> = { w: 10080, d: 1440, h: 60, m: 1, s: 1 / 60, 天: 1440, 小: 60, 时: 60, 分: 1, 秒: 1 / 60 }

export function parseDurationToMinutes(value: unknown): number | undefined {
  if (Array.isArray(value)) return parseDurationToMinutes(value[0])
  if (isNode(value)) return parseDurationToMinutes(value['@value'] ?? value.name)
  if (typeof value !== 'string' || value.trim().startsWith('-')) return undefined
  const text = value.trim().slice(0, MAX_FIGURE).replace(/^(\d+):(\d\d)(:\d\d)?$/, '$1h$2')
  // Up to its T it's days, and an M there is months.
  const [, date, time] = text.match(/^P([^T]*)T(.*)$/i) ?? [text, '', text]
  let total = 0
  for (const [, n, unit] of `${date.replace(/[\d.,]+\s*[YM]/gi, '')} ${time}`.matchAll(/(\d+(?:[.,]\d+)?)\s*(\p{L}|$)/gu)) {
    total += Number(n.replace(',', '.')) * (MINUTES[unit.toLowerCase() || 'm'] ?? 0)
  }
  return total > 0 && total <= MAX_MINUTES ? Math.max(1, Math.round(total)) : undefined
}

// How many it serves: "4", "4 servings", ["", "6 servings"], "24 cookies, 12
// servings", 3人份.
function parseServings(value: unknown): number | null {
  if (Array.isArray(value)) return value.map(parseServings).find((n) => n !== null) ?? null
  const text = (isNode(value) ? textOf(value.value ?? value) : textOf(value)).slice(0, MAX_FIGURE)
  const [, n] = text.match(/(\d+)(?:\s*[-–]\s*\d+)?\s*(?:serving|portion|people|person|人)/i) ?? text.match(/(?:serves|servings?)\D{0,3}(\d+)/i) ?? text.match(/(\d+)/) ?? []
  const servings = Number(n)
  return servings >= 1 && servings <= MAX_SERVINGS ? servings : null
}

// One of these or a list, or a list of lists, in one row of values.
const listOf = (value: unknown): unknown[] => [value].flat(Infinity)

function parseIngredients(raw: unknown): string[] {
  const values = listOf(raw).map((value) => {
    const amount = isNode(value) ? [value.value ?? value.amount, value.unitText ?? value.unit] : []
    return [...amount, value].map(textOf).filter(Boolean).join(' ')
  }).filter(Boolean)
  // All of them in one text are one to a line, or have commas between them.
  let rows = values.length === 1 ? linesOf(values[0]) : values.map(oneLine)
  if (rows.length === 1) rows = rows[0].slice(0, MAX_STEP).split(BETWEEN).map((row) => row.trim())
  // Not what a group of them is for: "For the sauce:".
  rows = capped(rows.filter((row) => LETTER.test(row) && !/[:：]$/.test(row)), MAX_INGREDIENT)
  const parsed = rows.map(parseIngredientLine)
  return once(rows, (a, b) => rows[a] === rows[b]
    || (parsed[a].quantity !== null && parsed[b].quantity !== null && parsed[a].unit !== parsed[b].unit && (parsed[a].name.endsWith(parsed[b].name) || parsed[b].name.endsWith(parsed[a].name))))
}

const LETTER = /\p{L}/u
// A comma that isn't in the middle of one (1 onion, sliced), nor in brackets.
const BETWEEN = /(?:[、；;]|，|,(?=\s*(?:\d|[¼-¾⅐-⅞])))(?![^(（]*[)）])/

// Some pages have it all twice: for a wide screen and a narrow one, or in other
// units, when it's the metric ones that are kept. That's all of it, or a long
// piece line by line: two parts of a recipe may have a few of them in common, as
// a cake and its frosting do, and a step may be there to do again.
const METRIC = /\d\s*(?:g|kg|ml|l|克|毫升)\b/i
const wordsOf = (row: string) => new Set(row.toLowerCase().match(/\p{Script=Han}|\p{L}+/gu))
function alike(a: string, b: string): boolean {
  const [one, other] = [wordsOf(a), wordsOf(b)]
  const both = [...one].filter((word) => other.has(word)).length
  return both * 2 > one.size + other.size - both
}
function once(rows: string[], same = (a: number, b: number) => rows[a] === rows[b]): string[] {
  for (let n = 2; n <= rows.length / 2; n++) {
    const copies = rows.flatMap((_, i) => (i >= n && same(i - n, i) ? [i] : []))
    const alikes = copies.length < (rows.length - n) * 0.7 ? [] : rows.flatMap((row, i) => (i >= n && (copies.includes(i) || alike(rows[i - n], row)) ? [i] : []))
    const all = alikes.length > 0 && alikes.length >= (rows.length - n) * 0.9
    const [first, last] = all ? [n, alikes.at(-1)!] : [copies[0], copies.at(-1)!]
    if (!all && (n < 5 || copies.length < n || last - first >= copies.length)) continue
    const [kept, other] = [rows.slice(first - n, first), rows.slice(first, first + n)]
    const metric = (block: string[]) => block.filter((row) => METRIC.test(row)).length
    return [...rows.slice(0, first - n), ...(metric(other) > metric(kept) ? other : kept), ...rows.slice(last + 1)]
  }
  return rows
}

// The number a site has put in front of a step itself; the app has its own.
const NUMBER = /^(?:step\s*\d{1,2}\b|第\s*[\d一二三四五六七八九十]{1,3}\s*步|步骤\s*[\d一二三四五六七八九十]{1,3}|\d{1,2}(?=\s*[.)）、．:：](?!\d))|[①-⑳])\s*[.)）、．:：,，–—-]?\s*/i

// Steps that are all on one line, "1. Mix. 2. Bake." or ①拌匀②烤熟, one by one.
const STEP = /[①-⑳]|(?<!\d|\d[.,/])(\d{1,2})\s*[.、．)）](?!\d)/g
export function stepsOn(line: string): string[] {
  const starts: number[] = []
  if (/^\P{L}*[1①]/u.test(line)) {
    for (const { 0: mark, 1: digits, index } of line.matchAll(STEP)) {
      const number = Number(digits ?? mark.charCodeAt(0) - '①'.charCodeAt(0) + 1)
      if (number === starts.length + 1) starts.push(index)
    }
  }
  return starts.length > 1 ? starts.map((from, i) => line.slice(i && from, starts[i + 1])) : [line]
}

export function normalizeInstructions(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.flatMap(normalizeInstructions)
  if (!isNode(raw)) {
    const lines = linesOf(textOf(raw))
    return (lines.length === 1 ? stepsOn(lines[0]) : lines).map((step) => step.trim().replace(NUMBER, '')).filter((step) => LETTER.test(step))
  }
  // A section or a list has steps of its own; a step has its text, or, when
  // that's not there, only a name.
  for (const part of [raw.itemListElement, raw.item, raw.text, raw.name]) {
    const steps = normalizeInstructions(part)
    if (steps.length) return steps
  }
  return []
}

export function normalizeRecipe(node: JsonLdNode, url: string): ImportedRecipe {
  return {
    name: oneLine(textOf(node.name)).slice(0, MAX_NAME),
    servings: parseServings(node.recipeYield),
    prepMinutes: parseDurationToMinutes(node.prepTime),
    cookMinutes: parseDurationToMinutes(node.cookTime),
    ingredients: parseIngredients(ingredientsIn(node)),
    instructions: once(capped(normalizeInstructions(node.recipeInstructions), MAX_STEP)),
    sourceUrl: url,
  }
}
