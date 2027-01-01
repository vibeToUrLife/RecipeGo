import type { Unit } from '@/lib/types'
import { MAX_QUANTITY } from '@/lib/recipe/limits'
import { canConvert } from '@/lib/units'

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
// What else they're counted in, that the app has no unit for. Some of them start
// the name of a food as well: 排骨, 卷心菜, 板栗, 扇贝, 双汇.
export const MEASURES = '[大小整]?(?:包|罐|盒|瓶|块|塊|段|把|碗|滴|斤|两|兩|头|頭|袋|串|份|盘|盤|箱|桶|提|捆|束|筐|篮|籃|听|聽|壶|壺|株|件|管|捧|副(?!食)|[双雙](?![皮椒拼汇匯])|扎(?![啤肉蹄])|卷(?![心饼餅粉筒])|板(?![栗蓝藍鸭鴨筋油面麵])|排(?![骨酸])|[节節](?!瓜)|枝(?!竹)|[团團](?![圆圓粉])|扇(?![贝貝])|打(?![蛋火包底]))'
const UNITS = new Map((Object.entries(SPELLINGS) as [KnownUnit, string][]).flatMap(([unit, words]) => words.split(' ').map((w) => [w.replace('_', ' '), unit])))
const unitOf = (word: string) => UNITS.get(word) ?? UNITS.get(word.toLowerCase())!
const oneOf = (words: string[]) => `(?:${words.sort((a, b) => b.length - a.length).join('|')})`
const HAN = oneOf([...UNITS.keys()].filter((w) => /\p{Script=Han}/u.test(w)))
// One in Latin script is a word of its own, not the start of one: 1 T-bone, 2 cupcakes.
const UNIT = String.raw`(?:${oneOf([...UNITS.keys()].filter((w) => /[a-z]/i.test(w)))}(?!['’\-\p{Script=Latin}])|${HAN})`

// A number as recipes write it: 2, 1.5, 1,5, 1,000, 1/2, ½, 1½, 1 1/2, 1-1/2,
// 1 and 1/2, 1又1/2. And a range of them: 2-3, 4 to 6, 1/4 or 1/2.
const SIGN = '[¼-¾⅐-⅞]'
const FRACTION = String.raw`(?:\d+\s?[/⁄]\s?\d+|${SIGN})`
const NUMBER = String.raw`(?:${FRACTION}|\d+(?:${SIGN}|(?:\s*(?:-|–|and|&|\+|又)\s*|\s+)${FRACTION})|\d{1,3}(?:,\d{3})+(?!\d)|\d+[.,]\d+|\.\d+|\d+)`
const AMOUNT = String.raw`(${NUMBER})(?:\s*(?:-|–|—|~|to|or|至|到)\s*(${NUMBER}))?`

const LEADING = new RegExp(`^${AMOUNT}`, 'iu')
// Not amounts for all their number, or not all of one: 100% cocoa, a 1/2-inch
// piece of ginger, 1杯半牛奶, 1斤半排骨. But 1袋半成品薯条 is.
const AND_A_HALF = '半(?!成品|脱脂|脫脂|肥[半瘦]|筋半|熟[鸡雞]?蛋)'
const NOT_AN_AMOUNT = new RegExp(String.raw`^\s*(?:[%°"”″]|[-–]\p{L}|(?:${HAN}|${MEASURES})${AND_A_HALF})`, 'u')
// Nor one that's part of what it is: 7喜, 5香粉, 3合1咖啡, 15年陈皮, 9寸蛋糕胚,
// 24罐装可乐, 3肥7瘦肉末, 10块钱肉, 12月31日蛋糕, 7 up, 3 in 1 coffee, 10 inch pan,
// 80/20 beef.
const IN_NAME = new RegExp([
  String.raw`^(?:\d+(?:合[\d一]|分?[肥瘦]\d分?[肥瘦]|[喜味角季色号號层層寸度宝寶]|香(?=粉|\s|$)|花(?=肉|淡?奶)|文(?=[鱼魚治])|年(?=[陈陳老])`,
  String.raw`|月(?:\d+[日号號])?|[块塊][钱錢]|元(?![宵贝貝蹄])|(?:${HAN}|${MEASURES})[装裝]|\s?in\s?\d\b)`,
  String.raw`|7\s?up\b|[57]\s?spice\b|\d{2,}\s?plus\b|\d+(?:[./]\d+)?\s?(?:inch(?:es)?|[cm]m)\b|\d\d/\d\d?(?=[\s\p{Script=Han}])`,
  String.raw`|三[只隻]松鼠|六[个個]核桃(?=\s*(?:\d|乳)))`,
].join(''), 'iu')
// 3,4个 is three or four, and not 3.4.
const OR_ONE_MORE = new RegExp(String.raw`(?<![\d.,])(\d{1,2})[,，、](\d{1,2})(?=\s*(?!公?克|[千公毫]|盎司|磅|升)(?:${HAN}|${MEASURES}))`, 'gu')
const LEADING_UNIT = new RegExp(String.raw`^\s*(${UNIT})`, 'iu')
const LEADING_MEASURE = new RegExp(String.raw`^(?!${HAN})(${MEASURES})\s*(?!${AND_A_HALF}|子|$)的?([\p{L}\d].*)$`, 'u')
// 半杯糖, 两勺酱油. 五花肉 and 三文鱼 are names.
const HAN_NUMBERS: Record<string, number> = { 半: 0.5, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
const HAN_NUMBER = `[${Object.keys(HAN_NUMBERS).join('')}]`
// 三分之二杯, 一百五十克, 十二个: said where something's measured or counted, a
// number that takes more than one word.
const ONES = '[一二三四五六七八九]'
const IN_WORDS = new RegExp(String.raw`(?:(?:([一二两兩三四五六七八九]|\d+)又)?(${ONES}|十)分之(${ONES})|(?:[一二两兩三四五六七八九]百(?:零${ONES})?)?(?:${ONES}?十${ONES}?)?)(?=\s*[大小整]?(?:${HAN}|${MEASURES}))`, 'gu')
const inFigures = (text: string) => text.replace(IN_WORDS, (words: string, whole?: string, of?: string, parts?: string) => {
  if (of) return `${whole ? `${HAN_NUMBERS[whole] ?? whole}又` : ''}${HAN_NUMBERS[parts!]}/${HAN_NUMBERS[of]}`
  const [, hundreds, tens, ones] = words.match(/^(?:(.)百)?零?(?:(.?)十)?(.?)$/) ?? []
  return words && String((HAN_NUMBERS[hundreds] ?? 0) * 100 + (tens === undefined ? 0 : HAN_NUMBERS[tens] ?? 1) * 10 + (HAN_NUMBERS[ones] ?? 0))
})
// 一斤二两 is one amount, and how many 两 it comes to depends on the country.
const KATI = new RegExp(String.raw`(?:${NUMBER}|${HAN_NUMBER})\s*斤\s*(?:${NUMBER}|${HAN_NUMBER})\s*[两兩]`, 'u')
const SPELLED = new RegExp(String.raw`^(${HAN_NUMBER})\s*((?:${HAN}|${MEASURES}(?=\D+$))(?!${AND_A_HALF}).+)$`, 'u')
// What's done to it, said after the amount: 鸡蛋2个（打散）, 面粉 200克，过筛, 土豆 2个 切块.
// Or right after it: 葱1根切段. 鸡蛋三个打散 is as good as told.
const SAID = String.raw`(?:[切剁拍洗去打泡焯磨撕掰刨剥剝压壓][^\s\d,，]|提前|融化|软化|軟化|过筛|過篩|室温|室溫|[备備]用)[^\d,，]{0,12}`
const DONE = String.raw`[(（][^()（）]*[)）]|[,，][^\d,，]{1,40}|\s${SAID}`
// And after the name: 白糖 半勺, 番茄一个半, 蒜头一整颗, 五花肉一条（约600克）, 洋葱半个，切丝.
// Not the last of two: 面粉 一杯两汤匙.
const SPELLED_AFTER = new RegExp(String.raw`^(.*[^\d\s:：,，–—-])(?<!${HAN_NUMBER})(?<!${HAN_NUMBER}\s*${HAN}(?:加上?|又|零)?)[\s:：,，–—-]*(${HAN_NUMBER})\s*(?:[大小整](?=${HAN}))?(${HAN}|${MEASURES})(半)?\s*(${DONE})?$`, 'u')
// Half an onion, two eggs, a pinch of salt. A little oil isn't one of anything.
const WORDS: Record<string, number> = { half: 0.5, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const WORD = /^(half(?=\s+an?\b)|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?<=half\s+)an?\s+)?(?!(?:few|little|lot|bit|couple|good|generous|touch|splash|drizzle|dash|glug|drop)\b)(?=\p{L})/iu
// The same again in other units: 200g/7oz, 1kg / 2lb 4oz, 2 cups (250g). Not what
// a piece weighs: 2 slices (60 g).
const AGAIN = String.raw`(?:${NUMBER}\s*(?:fl\.?\s?oz|pints?|${UNIT})\.?\s*)+`
const SAME_AGAIN = new RegExp(String.raw`^\s*(?:[/|]\s*${AGAIN})+`, 'iu')
const IN_BRACKETS = new RegExp(String.raw`^\s*[(（]\s*(?:about|approx\.?|大?[约約]|~)?\s*${AGAIN}(?:[/|]\s*${AGAIN})*[)）]`, 'iu')
const WEIGHED = new Set<Unit>(['g', 'kg', 'oz', 'lb', 'ml', 'l', 'tsp', 'tbsp', 'cup'])
// The amount after the name, as Chinese recipes have it: 面粉 200克, 鸡蛋2个（约100克）,
// 水约1杯半, 鸡蛋×2个.
const APART = String.raw`(?:[\s:：,，–—=×✕*-]|(?<=[\s\p{Script=Han}])x(?=\s*\d))*`
const TRAILING = new RegExp(String.raw`^((?:\S*\d\S*\s+)?\D*?[^\d\s:：,，–—=×✕*~≈-])${APART}(?:各|大?[约約]|大概|[~≈])?\s*${AMOUNT}\s*(${UNIT}|${MEASURES})(半)?\.?(?:左右|上下)?\s*(${DONE}|${SAID})?$`, 'iu')
// Or in brackets: 五花肉（500克）, 鸡蛋（2个，打散）, Butter (100g), softened.
const HELD = new RegExp(String.raw`^(\D*[^\d\s(（])\s*[(（]\s*(?:about\s|approx\.?|大?[约約]|~)?\s*${AMOUNT}\s*(${UNIT}|${MEASURES})\.?(?:左右|上下)?(?:\s*[,，、;；]\s*([^\d()（）]+))?\s*[)）]\s*(\D*)$`, 'iu')
// Or only a number: 番茄2, 鸡蛋 x 3, Eggs: 3, Eggs - 3.
const HOW_MANY = new RegExp(String.raw`^(\D*[^\d\s:：,，–—=×✕*-])(?:(?<=\p{Script=Han})\s*x?|\s+x|\s*[×✕*:：=,，]|\s+[–—-](?=\s))\s*~?(${NUMBER})$`, 'iu')
// As much as one likes, said after it: 盐：适量, 盐（少许）, Garam secukup rasa.
const SOME = String.raw`(?:各?(?:适量|適量|少许|少許|少量|若干|一[点點]{1,2})|secukup(?:nya|\srasa))`
const TASTE = new RegExp(String.raw`^(?:适量|適量|少许|少許)[\s:：]*的?(.+)$|^(.+?)[\s:：,，~=–—-]*(?:${SOME}|[(（]\s*${SOME}\s*[)）])$`, 'iu')
// How hot it is, not how many cups: 180C.
const HEAT = /(?<![\d.,])([5-9]\d|[1-9]\d\d)\s?c(?![\p{L}\d'’-])/giu
// A list's own bullets and numbers. With no space after it a number is only one
// where it can't be an amount: 1、排骨 and 1.鸡翅, but not 1.5杯.
export const LIST_MARK = /^(?:[•·●\u25aa◦‣▢□☐✓]\s*|(?:[*–—-]|\d{1,2}[.)])\s+|(?:\d{1,2}[.、．)）]|[①-⑳]|[(（]\d{1,2}[)）])\s*(?=\p{L}))/u

function numberIn(text: string): number {
  // "½" is "1⁄2" underneath.
  const plain = text.replace(new RegExp(SIGN), (sign) => ` ${sign.normalize('NFKC')}`)
  const fraction = plain.match(/(\d+)\s?[/⁄]\s?(\d+)$/)
  if (fraction) return parseInt(plain.slice(0, fraction.index).trim() || '0', 10) + Number(fraction[1]) / Number(fraction[2])
  return Number(/^\d{1,3}(,\d{3})+$/.test(text) ? text.replaceAll(',', '') : text.replace(',', '.'))
}

// The higher end of a range: enough is bought, and none's missing. Null for
// what can't be an amount after all: 1/15 is a day.
const IN_PARTS = new RegExp(String.raw`[/⁄]\s?(?!(?:[234568]|1[026])$)\d+$`)
function quantityIn(from: string, to: string | undefined): number | null {
  if (IN_PARTS.test(from)) return null
  const quantity = Math.max(numberIn(from), to ? numberIn(to) : 0)
  return quantity > 0 && quantity <= MAX_QUANTITY ? quantity : null
}

// Stands for what it's of, where that's known or isn't told.
export const WHAT = '菜'
export function parseIngredientLine(line: string): { name: string; quantity: number | null; unit: Unit } {
  const text = line.trim()
    .replace(/[０-９．／～]/g, (c) => c.normalize('NFKC')).replaceAll('〜', '~')
    .replace(LIST_MARK, '').replace(HEAT, '$1°C')
    .replace(OR_ONE_MORE, (all, one: string, other: string) => (Number(other) === Number(one) + 1 ? other : all))
  const whole = { name: text, quantity: null, unit: null }

  const taste = text.match(TASTE)
  if (taste) return { name: (taste[1] ?? taste[2]).trim(), quantity: null, unit: 'to taste' }

  if (KATI.test(text.replace(/[(（][^()（）]*[)）]/g, ''))) return whole
  const named = text.match(IN_NAME)
  if (named) {
    const { name, ...amount } = parseIngredientLine(`${WHAT}${text.slice(named[0].length)}`)
    return { name: named[0] + name.slice(WHAT.length), ...amount }
  }
  const figures = inFigures(text)
  if (figures !== text) {
    const told = parseIngredientLine(figures)
    return told.quantity === null ? whole : told
  }

  const start = text.replace(/^(?:about|around|approx(?:\.|imately)?|ca\.|~|≈|大?约)\s*(?=[\d¼-¾⅐-⅞])/i, '')
  const amount = start.match(LEADING)
  const rest = amount && start.slice(amount[0].length)
  const quantity = amount && quantityIn(amount[1], amount[2])
  if (quantity !== null && !NOT_AN_AMOUNT.test(rest!)) return { quantity, ...unitAndName(rest!) }

  const spelled = text.match(SPELLED)
  if (spelled) return { quantity: HAN_NUMBERS[spelled[1]], ...unitAndName(spelled[2]) }

  const word = text.match(WORD)
  if (word) return { quantity: WORDS[word[1].toLowerCase()], ...unitAndName(text.slice(word[0].length)) }

  const after = text.replace(/^(\D*[^\d\s(（])\s*[(（]([^\d()（）]+)[)）]$/, (all, name, inside) => (isAmount(inside) ? `${name} ${inside}` : all)).match(SPELLED_AFTER)
  if (after) return { quantity: HAN_NUMBERS[after[2]] + (after[4] ? 0.5 : 0), ...counted(after[1], after[3], noted(after[5])) }

  const held = text.match(HELD)
  const inside = held && quantityIn(held[2], held[3])
  if (inside) {
    const [note, rest] = [held[5] ? `（${held[5].trim()}）` : '', held[6].trim()]
    return { quantity: inside, ...counted(held[1], held[4], note + (/^\p{L}/u.test(rest) ? ` ${rest}` : rest)) }
  }

  const trailing = text.match(TRAILING)
  const last = trailing && quantityIn(trailing[2], trailing[3])
  if (last) return { quantity: last + (trailing[5] ? 0.5 : 0), ...counted(trailing[1], trailing[4], noted(trailing[6])) }

  const many = text.match(HOW_MANY)
  const number = many && quantityIn(many[2], undefined)
  return number ? { name: many[1], quantity: number, unit: null } : whole
}

// With what it's counted in, when that's not a unit of the app: 可乐（罐）.
const counted = (name: string, unit: string, more = '') => ({ name: (UNITS.has(unit) || unitOf(unit) ? name : `${name}（${unit}）`) + more, unit: unitOf(unit) ?? null })
const noted = (done = '') => done.trim().replace(/^(?=\p{L})/u, '，')
// A cup of "plus 2 tbsp flour", as 1 cup plus 2 tbsp flour is read above: what
// more there is of it, how that's measured, and what it's of.
const AND_MORE = new RegExp(String.raw`^((?:(?:plus|and|\+|&|加上?|又|零)\s*)?(?:${NUMBER}|${HAN_NUMBER})\s*(${UNIT})\.?)\s*(?:of\s+|的)?([^\d\s].*)$`, 'iu')
export function andMore(name: string, unit: Unit): { more: string; name: string } | null {
  const [, more, word, what] = name.match(AND_MORE) ?? []
  return word && canConvert(unitOf(word), unit) ? { more, name: what } : null
}
// An amount, and nothing it's of: 200 g, 2, 半根, 适量.
const BARE = String.raw`(?:(?:about|约|大约|約)?\s*(?:${AMOUNT}|${HAN_NUMBER})\s*(?:${UNIT}|${MEASURES})?半?\.?|适量|適量|少许|少許|少量|若干|一[点點]{1,2})`
const ONLY_AMOUNT = new RegExp(`^${BARE}$`, 'iu')
export const isAmount = (text: string) => ONLY_AMOUNT.test(text)
// The same with more after it that isn't what it's of: the 500克，葱：2根 of
// 五花肉：500克，葱：2根, or the 3个（打散） of 鸡蛋：3个（打散）.
const AMOUNT_ALONE = new RegExp(String.raw`^${BARE}(?=\s*(?:$|[、，,；;。(（])|\s[^:：]*[:：])`, 'iu')
export const isAmountFirst = (text: string) => AMOUNT_ALONE.test(text)
// Whether it starts with one: 2勺生抽, 两根切段. Not 三文鱼200克.
const NUMBER_FIRST = new RegExp(String.raw`^(?:大?[约約])?\s*(?:[\d¼-¾⅐-⅞]|${HAN_NUMBER}\s*(?:${HAN}|${MEASURES}))`, 'u')
export const isNumberFirst = (text: string) => NUMBER_FIRST.test(text)

// What follows the number: a unit, if it's one the app has, and what it's of.
function unitAndName(rest: string): { name: string; unit: Unit } {
  const unit = rest.match(LEADING_UNIT)
  const name = rest.trim().replace(/^[–—:：-]\s+/, '')
  const [, measure, what] = name.match(LEADING_MEASURE) ?? []
  if (measure) return counted(what, measure)
  // "2 c. à soupe" is French for two tablespoons, not two cups.
  if (!unit || /^c\.?\s?à/i.test(name)) return { unit: null, name }
  const more = rest.slice(unit[0].length).replace(/^\./, '').replace(SAME_AGAIN, '')
  const of = (WEIGHED.has(unitOf(unit[1])) ? more.replace(IN_BRACKETS, '') : more).replace(/^\s*(?:[–—:：-]\s*(?=\p{L}))?(?:of\s+|的)?/iu, '').trim()
  // With nothing it's of, it's what the thing is: 4 cloves, 5 cloves, crushed.
  return /^(?:,.*|[(（][^()（）]*[)）])?$/.test(of) ? { unit: null, name } : { unit: unitOf(unit[1]), name: of }
}
