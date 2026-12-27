import type { Unit } from '@/lib/types'
import { MAX_QUANTITY } from '@/lib/recipe/limits'

type KnownUnit = NonNullable<Unit>

// How recipes write the app's units, sudu_teh being two words. T and t are the
// only ones that go by their case. 勺 is a spoon you'd eat soup with. A piece is
// a whole one, whatever it's counted in. 斤 and 两 aren't here: how much they are
// depends on the country.
const SPELLINGS: Record<KnownUnit, string> = {
  g: 'g gr gm gms gram grams gramme grammes 克 公克',
  kg: 'kg kgs kilo kilos kilogram kilograms 千克 公斤',
  oz: 'oz ounce ounces 盎司',
  lb: 'lb lbs pound pounds 磅',
  ml: 'ml mls cc millilitre milliliter millilitres milliliters 毫升',
  l: 'l ltr liter litre liters litres 升 公升',
  tsp: 't tsp tsps teaspoon teaspoons 茶匙 茶勺 小匙 小勺 sudu_teh',
  tbsp: 'T tbs tbsp tbsps tblsp tablespoon tablespoons 汤匙 湯匙 汤勺 大匙 大勺 勺 sudu_besar sudu_makan',
  cup: 'c cup cups 杯 cawan',
  clove: 'clove cloves 瓣 ulas',
  slice: 'slice slices 片 keping',
  pinch: 'pinch pinches 撮 小撮',
  piece: 'pc pcs piece pieces 个 個 只 隻 条 條 根 支 颗 顆 粒 棵 朵 尾 枚 张 張 biji ekor batang helai',
  'to taste': '适量 適量 少许 少許',
}
const UNITS = new Map((Object.entries(SPELLINGS) as [KnownUnit, string][]).flatMap(([unit, words]) => words.split(' ').map((w) => [w.replace('_', ' '), unit])))
const unitOf = (word: string) => UNITS.get(word) ?? UNITS.get(word.toLowerCase())!
const oneOf = (words: string[]) => `(?:${words.sort((a, b) => b.length - a.length).join('|')})`
const HAN = oneOf([...UNITS.keys()].filter((w) => /\p{Script=Han}/u.test(w)))
// One in Latin script is a word of its own, not the start of one: 1 T-bone, 2 cupcakes.
const UNIT = String.raw`(?:${oneOf([...UNITS.keys()].filter((w) => /[a-z]/i.test(w)))}(?!['’\-\p{Script=Latin}])|${HAN})`

// A number as recipes write it: 2, 1.5, 1,5, 1,000, 1/2, ½, 1½, 1 1/2, 1-1/2,
// 1 and 1/2. And a range of them: 2-3, 4 to 6, 1/4 or 1/2.
const SIGN = '[¼-¾⅐-⅞]'
const FRACTION = String.raw`(?:\d+\s?[/⁄]\s?\d+|${SIGN})`
const NUMBER = String.raw`(?:${FRACTION}|\d+(?:${SIGN}|(?:\s*(?:-|–|and|&|\+)\s*|\s+)${FRACTION})|\d{1,3}(?:,\d{3})+(?!\d)|\d+[.,]\d+|\.\d+|\d+)`
const AMOUNT = String.raw`(${NUMBER})(?:\s*(?:-|–|—|~|to|or|至|到)\s*(${NUMBER}))?`

const LEADING = new RegExp(`^${AMOUNT}`, 'iu')
// Not amounts for all their number, or not all of one: 100% cocoa, a 1/2-inch
// piece of ginger, 1杯半牛奶.
const NOT_AN_AMOUNT = new RegExp(String.raw`^\s*(?:[%°"”″]|[-–]\p{L}|${HAN}半)`, 'u')
const LEADING_UNIT = new RegExp(String.raw`^\s*(${UNIT})`, 'iu')
// 半杯糖, 两勺酱油. 五花肉 and 三文鱼 are names.
const HAN_NUMBERS: Record<string, number> = { 半: 0.5, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
const HAN_NUMBER = `[${Object.keys(HAN_NUMBERS).join('')}]`
const SPELLED = new RegExp(String.raw`^(${HAN_NUMBER})\s*(${HAN}(?!半).+)$`, 'u')
// And after the name: 白糖 半勺, 番茄一个半.
const SPELLED_AFTER = new RegExp(String.raw`^(.*[^\d\s:：,，–—-])(?<!${HAN_NUMBER})[\s:：,，–—-]*(${HAN_NUMBER})\s*(${HAN})(半)?$`, 'u')
// The same again in other units: 200g/7oz, 1kg / 2lb 4oz.
const SAME_AGAIN = new RegExp(String.raw`^\s*(?:[/|]\s*(?:${NUMBER}\s*(?:fl\.?\s?oz|pints?|${UNIT})\.?\s*)+)+`, 'iu')
// The amount after the name, as Chinese recipes have it: 面粉 200克, 鸡蛋2个（约100克）,
// 面粉 200克，过筛.
const TRAILING = new RegExp(String.raw`^((?:\S*\d\S*\s+)?\D*?[^\d\s:：,，–—-])[\s:：,，–—-]*${AMOUNT}\s*(${UNIT})\.?\s*([(（][^()（）]*[)）]|[,，][^\d,，]{1,40})?$`, 'iu')

function numberIn(text: string): number {
  // "½" is "1⁄2" underneath.
  const plain = text.replace(new RegExp(SIGN), (sign) => ` ${sign.normalize('NFKC')}`)
  const fraction = plain.match(/(\d+)\s?[/⁄]\s?(\d+)$/)
  if (fraction) return parseInt(plain.slice(0, fraction.index).trim() || '0', 10) + Number(fraction[1]) / Number(fraction[2])
  return Number(/^\d{1,3}(,\d{3})+$/.test(text) ? text.replaceAll(',', '') : text.replace(',', '.'))
}

// The higher end of a range: enough is bought, and none's missing. Null for
// what can't be an amount after all.
function quantityIn(from: string, to: string | undefined): number | null {
  const quantity = Math.max(numberIn(from), to ? numberIn(to) : 0)
  return quantity > 0 && quantity <= MAX_QUANTITY ? quantity : null
}

export function parseIngredientLine(line: string): { name: string; quantity: number | null; unit: Unit } {
  const text = line.trim()
    .replace(/[０-９．／]/g, (c) => c.normalize('NFKC'))
    .replace(/^(?:[•·●\u25aa◦‣▢□☐✓]\s*|(?:[*–—-]|\d{1,2}[.)])\s+)/, '') // a list's own bullets and numbers
  const whole = { name: text, quantity: null, unit: null }

  const taste = text.match(/^(?:适量|適量|少许|少許)\s*的?(.+)$|^(.+?)[\s:：,，]*(?:各?(?:适量|適量|少许|少許)|secukup(?:nya| rasa))$/i)
  if (taste) return { name: (taste[1] ?? taste[2]).trim(), quantity: null, unit: 'to taste' }

  const start = text.replace(/^(?:about|around|approx(?:\.|imately)?|ca\.|~|≈|大?约)\s*(?=[\d¼-¾⅐-⅞])/i, '')
  const amount = start.match(LEADING)
  const rest = amount && start.slice(amount[0].length)
  const quantity = amount && quantityIn(amount[1], amount[2])
  if (quantity !== null && !NOT_AN_AMOUNT.test(rest!)) return { quantity, ...unitAndName(rest!) }

  const spelled = text.match(SPELLED)
  if (spelled) return { quantity: HAN_NUMBERS[spelled[1]], ...unitAndName(spelled[2]) }

  const after = text.match(SPELLED_AFTER)
  if (after) return { name: after[1], quantity: HAN_NUMBERS[after[2]] + (after[4] ? 0.5 : 0), unit: unitOf(after[3]) }

  const trailing = text.match(TRAILING)
  const last = trailing && quantityIn(trailing[2], trailing[3])
  return last ? { name: trailing[1] + (trailing[5] ?? ''), quantity: last, unit: unitOf(trailing[4]) } : whole
}

// What else ingredients are counted in, that the app has no unit for.
export const MEASURES = '包|罐|盒|瓶|块|塊|段|把|碗|滴|斤|两|兩'
// An amount, and nothing it's of: 200 g, 2, 半根, 适量.
const ONLY_AMOUNT = new RegExp(String.raw`^(?:(?:about|约|大约|約)?\s*(?:${AMOUNT}|${HAN_NUMBER})\s*(?:${UNIT}|${MEASURES})?半?\.?|适量|適量|少许|少許)$`, 'iu')
export const isAmount = (text: string) => ONLY_AMOUNT.test(text)

// What follows the number: a unit, if it's one the app has, and what it's of.
function unitAndName(rest: string): { name: string; unit: Unit } {
  const unit = rest.match(LEADING_UNIT)
  const name = rest.trim()
  // "2 c. à soupe" is French for two tablespoons, not two cups.
  if (!unit || /^c\.?\s?à/i.test(name)) return { unit: null, name }
  const of = rest.slice(unit[0].length).replace(/^\./, '').replace(SAME_AGAIN, '').replace(/^\s*(?:of\s+|的)?/i, '').trim()
  // With nothing it's of, it's what the thing is: 4 cloves, 5 cloves, crushed.
  return /^(?:,.*|[(（][^()（）]*[)）])?$/.test(of) ? { unit: null, name } : { unit: unitOf(unit[1]), name: of }
}
