import { formatQuantity } from '@/lib/fraction'
import { MEASURES, WHAT, andMore, isAmount, parseIngredientLine } from '@/lib/recipe/parse-ingredient'
import type { Unit } from '@/lib/types'
import { unitDimension } from '@/lib/units'

// An ingredient as it's read and typed: what it is, and how much of it, in one
// piece of text each. 鸡胸 and 200 克.
export interface Typed { name: string; amount: string }
// And as the recipe form keeps and sends it, all of it text.
export interface Stored { name: string; qty: string; unit: string }

type Translate = (key: string) => string

// What isn't a unit of the app is kept with the name, in brackets
// (lib/recipe/parse-ingredient.ts): 牛奶（盒）, tomatoes (can). Here it goes back
// to the number it belongs to.
const LATIN_MEASURES = '(?:can|tin|jar|bottle|pack|packet|bag|carton|tub|block|head|stick|sprig|stalk|sheet|handful|fillet|knob|dash|drop|strip|cube|ear|rasher)s?|(?:box|bunch|dash)(?:es)?|lea(?:f|ves)|loa(?:f|ves)'
const COUNTED = new RegExp(String.raw`^(.+?)(?:（(${MEASURES})）|\s\((${LATIN_MEASURES})\))(.*)$`, 'iu')
const MANY = new Set(['cup', 'piece', 'clove', 'pinch', 'slice'])

// How much, in words: 200 克, ½ tsp, 2 cups, 适量.
export function amountText(quantity: number | null, unit: Unit | '', t: Translate): string {
  const word = !unit ? '' : quantity !== null && quantity > 1 && MANY.has(unit) ? t(`units.${unit}`) : t(`unit.${unit}`)
  return [formatQuantity(quantity), word].filter(Boolean).join(' ')
}

// What one of so many is counted in, where that's kept with its name, and the
// name without it. withMeasure puts the two together again.
export function countedIn({ name, quantity, unit }: { name: string; quantity: number | null; unit: Unit | '' }): { name: string; measure: string } | null {
  const [, what, han, latin, more] = (!unit && quantity !== null && name.match(COUNTED)) || []
  return what ? { name: (what + more).trim(), measure: han ?? latin } : null
}
export const withMeasure = (name: string, measure: string) => name + inBrackets(measure)

export function shownIngredient(ingredient: { name: string; quantity: number | null; unit: Unit | '' }, t: Translate): Typed {
  const { name, quantity, unit } = ingredient, counted = countedIn(ingredient)
  if (counted) return { name: counted.name, amount: `${formatQuantity(quantity)} ${counted.measure}` }
  const amount = amountText(quantity, unit, t), two = quantity !== null && unit ? andMore(name, unit) : null
  return two ? { name: two.name, amount: `${amount} ${two.more}` } : { name, amount }
}

const TASTE = /^(?:to taste|as needed|as you like)$/i
const SALT_TO_TASTE = /^(.*\p{L}[)）]?)[\s,，:：–—-]+(?:to taste|as needed)$/iu
// "Half cup" is half a cup.
const halfA = (text: string) => text.replace(/^half\s+(?!an?\b)/i, 'half a ')

// An amount on its own: 200g, 2 盒, 一个半, 适量, 1 can. With what there is to add
// to the name for it, if anything, before it and after: （盒）, or the plus 2 tbsp
// of 1 cup plus 2 tbsp. Null for what can't be told to be one.
interface Amount { quantity: number | null; unit: Unit; first?: string; more: string }
const OF_SOMETHING = /^([\d¼-¾⅐-⅞][\d¼-¾⅐-⅞\s.,/⁄-]*?)\s*(\p{L}[^\d]{0,30})$/u
export function readAmount(text: string): Amount | null {
  const clean = halfA(text.trim())
  if (TASTE.test(clean)) return { quantity: null, unit: 'to taste', more: '' }
  for (const line of [`${WHAT} ${clean}`, `${clean} ${WHAT}`]) {
    const { name, quantity, unit } = parseIngredientLine(line)
    if (name.startsWith(WHAT) && (quantity !== null || unit)) return { quantity, unit, more: name.slice(1) }
    const two = quantity !== null ? andMore(name, unit) : null
    if (two?.name === WHAT) return { quantity, unit, first: `${two.more} `, more: '' }
  }
  const [, number, thing] = clean.match(OF_SOMETHING) ?? []
  const many = number ? readAmount(number) : null
  return many && { ...many, more: inBrackets(thing) }
}
const inBrackets = (text: string) => (/\p{Script=Han}/u.test(text) ? `（${text.trim()}）` : ` (${text.trim()})`)
const ofIt = (amount: Amount | null, name: string) => (amount?.first ?? '') + name + (amount?.more ?? '')

// A number right before the rest of a name may be part of it: 3M, 4ever. So is a
// big one: 84消毒液, 502胶水.
const PART_OF_NAME = /^(?:\d[\d.,]*\p{Script=Latin}|(?:[5-9]\d|\d{3,})\p{Script=Han})/u
// eggs 2, flour ½, 可乐 330ml x 6. Not flour 00, vitamin D 1000, or size 4.
const HOW_MANY = /^(.*?\p{Script=Latin}[)）]?)(?<!\b(?:size|type|no))(?:\s+(?:x\s*)?|(?<=\dm?l)x\s*|\s*[×✕*]\s*)([1-9]\d{0,2}(?:[.,]\d+)?|\d?[¼-¾⅐-⅞]|\d+\/\d+)$/iu

// A line with what it is and how much of it, as it's typed: 鸡胸 200g, 2个鸡蛋,
// eggs 2. Null if no amount is told, for it to stay the way it is. `sure`: only
// with what it's counted in as well, as a number may be part of the name.
export function splitLine(line: string, sure = false): Stored | null {
  const text = halfA(line.trim())
  if (!text || isAmount(text) || TASTE.test(text)) return null
  const taste = text.match(SALT_TO_TASTE)
  if (taste) return { name: taste[1], qty: '', unit: 'to taste' }
  const { name, quantity, unit } = parseIngredientLine(text)
  if (quantity === null && !unit) {
    const [, what, many] = (!sure && text.match(HOW_MANY)) || []
    const told = many ? readAmount(many) : null
    return told && { name: what, qty: String(told.quantity), unit: '' }
  }
  if (!unit && !COUNTED.test(name) && (sure || PART_OF_NAME.test(text))) return null
  return { name, qty: quantity === null ? '' : String(quantity), unit: unit ?? '' }
}

// What a row of the form was filled from, or was last told to be. `line`: the
// text that was split into the two, which isn't done to it twice: typed once
// more, it's meant to be that way.
export interface From { typed: Typed; stored: Stored; line?: string }

export function shownAs(stored: Stored, t: Translate): From {
  const quantity = stored.qty === '' || !Number.isFinite(Number(stored.qty)) ? null : Number(stored.qty)
  return { typed: shownIngredient({ name: stored.name.trim(), quantity, unit: stored.unit as Unit | '' }, t), stored }
}

const NOTHING: From = { typed: { name: '', amount: '' }, stored: { name: '', qty: '', unit: '' } }

// What's in the name's box now, when that's a whole line. Its amount takes the
// place of the one in the other box if that's what the row had already, and is
// measured the same way: 鸡胸 300g for the 200 克 there were. What's only just been
// typed there isn't thrown out, and 250ml isn't how much 牛奶 but how big, with
// 2 盒 beside it. Nor is a name taken apart that had its size in it before.
function lineIn(name: string, amount: string, { typed, stored, line }: From): Stored | null {
  if (name === typed.name || name === line) return null
  const told = splitLine(name, !!amount)
  if (!told || !amount) return told
  const instead = amount === typed.amount && !splitLine(typed.name, true)
  return instead && (!told.qty || !stored.qty || kindOf(told) === kindOf(stored)) ? told : null
}
const kindOf = ({ unit }: Stored) => unitDimension((unit || null) as Unit) ?? 'count'

// What a row comes to. What nobody has touched is sent the way it came: a third
// of a cup is shown as ⅓, and is 0.33333333 all the same.
export function readRow(typed: Typed, from: From = NOTHING): Stored {
  const name = typed.name.trim(), amount = typed.amount.trim()
  const asItWas = amount === from.typed.amount
  if (asItWas && name === from.typed.name) return from.stored
  const split = lineIn(name, amount, from)
  if (split) return split
  // Only how much, and not of what: kept as it's typed, if it was only just.
  if (!name) return asItWas ? NOTHING.stored : splitLine(amount) ?? { ...NOTHING.stored, name: amount }
  // 牛奶 | 2 盒, made 豆奶 | 2 盒.
  if (asItWas) return { ...from.stored, name: amount ? ofIt(readAmount(amount), name) : name }
  if (!amount) return { ...NOTHING.stored, name }
  const told = readAmount(amount)
  if (!told) return { ...NOTHING.stored, name: name + inBrackets(amount) }
  return { name: ofIt(told, name), qty: told.quantity === null ? '' : String(told.quantity), unit: told.unit ?? '' }
}

// A row once they're done typing in it: what it is on the one side and how much
// on the other, each written the way it will be from then on. What can't be told
// stays as it's typed.
export function settle(typed: Typed, from: From | undefined, t: Translate): { typed: Typed; from?: From } {
  const name = typed.name.trim(), amount = typed.amount.trim()
  const split = lineIn(name, amount, from ?? NOTHING)
  const told = split || (name && amount && (amount === from?.typed.amount || readAmount(amount)))
  if (!told) return { typed: { name, amount }, from }
  const shown = shownAs(readRow(typed, from), t)
  return { typed: shown.typed, from: { ...shown, line: split ? name : from?.line } }
}
