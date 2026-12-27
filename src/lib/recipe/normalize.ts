import type { ImportedRecipe } from '@/lib/recipe/types'
import { linesOf, oneLine } from '@/lib/recipe/html'
import { ingredientsIn, isNode, type JsonLdNode } from '@/lib/recipe/json-ld'
import { MAX_MINUTES, MAX_SERVINGS } from '@/lib/recipe/limits'

// Past what any recipe has: thousands of rows stop the browser the form is in,
// and a text of a million digits stops the server.
const MAX_ROWS = 200
const MAX_NAME = 200
const MAX_INGREDIENT = 500
const MAX_STEP = 5000
const MAX_FIGURE = 100 // a time, or how many it serves

const capped = (rows: string[], length: number) => rows.slice(0, MAX_ROWS).map((row) => row.slice(0, length))

function textOf(value: unknown): string {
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
  const rows = listOf(raw).map((value) => {
    const amount = isNode(value) ? [value.value ?? value.amount, value.unitText ?? value.unit] : []
    return [...amount, value].map(textOf).filter(Boolean).join(' ')
  }).filter(Boolean)
  // All of them in one text are one to a line.
  return rows.length === 1 ? linesOf(rows[0]) : rows.map(oneLine).filter(Boolean)
}

// The number a site has put in front of a step itself; the app has its own.
const NUMBER = /^(?:step\s*\d{1,2}\b|第\s*[\d一二三四五六七八九十]{1,3}\s*步|步骤\s*[\d一二三四五六七八九十]{1,3}|\d{1,2}(?=\s*[.)、．:：](?!\d))|[①-⑳])\s*[.)、．:：,，–—-]?\s*/i

export function normalizeInstructions(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.flatMap(normalizeInstructions)
  if (!isNode(raw)) return linesOf(textOf(raw)).map((step) => step.replace(NUMBER, '')).filter(Boolean)
  // A section or a list has steps of its own; a step has its text, or, when
  // that's not there, only a name.
  for (const part of [raw.itemListElement, raw.item, raw.text, raw.name]) {
    const steps = normalizeInstructions(part)
    if (steps.length) return steps
  }
  return []
}

export function normalizeRecipe(node: JsonLdNode, url: string, pageTitle = ''): ImportedRecipe {
  return {
    name: (oneLine(textOf(node.name)) || pageTitle).slice(0, MAX_NAME),
    servings: parseServings(node.recipeYield),
    prepMinutes: parseDurationToMinutes(node.prepTime),
    cookMinutes: parseDurationToMinutes(node.cookTime),
    ingredients: capped(parseIngredients(ingredientsIn(node)), MAX_INGREDIENT),
    instructions: capped(normalizeInstructions(node.recipeInstructions), MAX_STEP),
    sourceUrl: url,
  }
}
