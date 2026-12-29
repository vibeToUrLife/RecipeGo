import { MAX_AMOUNT, type AtHome } from '@/lib/cook/match'
import { isAmount } from '@/lib/recipe/parse-ingredient'

// What's typed to say what there is at home: 鸡肉 500g, 两个番茄, "6 eggs", or
// several at once, 鸡蛋、番茄 or 鸡蛋6个番茄2个.
export const MAX_TYPED = 500

// An amount in Chinese: 十二个, 三四个, 10多个, 2盒半, 330ml.
const NUMBER = String.raw`(?:\d+(?:[.,/~～–-]\d+)*|[¼-¾⅐-⅞]|[一二两兩三四五六七八九十百半几幾]+)`
const COUNTED_IN = '(?:毫升|厘米|公分|毫米|公克|公斤|千克|茶匙|汤匙|湯匙|大匙|小匙|连包|連包|[个個只隻颗顆根条條片瓣块塊把斤两兩瓶罐勺匙包袋盒朵棵头頭段碗杯克升滴撮支枝尾枚张張串份盘盤碟板听樽桶壶壺捆扎紮束节節截打对對篮籃粒株寸圈排箱])|(?:kg|g|ml|l|oz|lbs?|cm|mm|tbsp|tsp)(?![a-z])'
export const HAN_AMOUNT = String.raw`${NUMBER}[多来來余餘]?\s*[大中小整半]?(?:${COUNTED_IN})(?:半(?![熟成干]))?`

// One after another, 1斤2两 or 330ml×6, and what's said around them: 还剩3个.
const SOME_LEFT = String.raw`(?:(?:大?[约約]|大概|差不多|一?共|好|[还還只就]?(?:有|剩下?))\s*)*`
const AMOUNTS = String.raw`${SOME_LEFT}(?:(?:\d+\s*[x×*]\s*)?${HAN_AMOUNT}(?:\s*[x×*]\s*\d+)?\s*)+(?:左右|上下|以上|[装裝多])?`
// 很多, 快没了, 不多了.
const SOME = '(?:适量|適量|少许|少許|少量|若干|一[点點]{1,2}[儿兒]?|一些|[很好许許]多|不少|不多|很少|足够|足夠)'
const NOT_COUNTED = String.raw`${SOME_LEFT}${SOME}了?|(?:快|就?要|差不多)?(?:[没沒]|[用吃喝]完|[坏壞]|[过過]期)了?|[没沒][多剩]少了?`
const HAN = new RegExp(`^(?:${AMOUNTS}|${NOT_COUNTED})$`, 'i')
// With no space around it: 鸡蛋6个番茄2个, 一点葱, 牛奶快没了, 鸡蛋6.
const WITHIN = new RegExp(String.raw`(?<![\w%.])${AMOUNTS}(?=\p{Script=Han}|$)|^${SOME_LEFT}${SOME}(?=\p{Script=Han})|(?<=\p{Script=Han})(?:${NOT_COUNTED})$|(?<=\p{Script=Han})\d+(?:[.,/-]\d+)?(?=$|\p{Script=Han}+\d+$)`, 'giu')
// 2 packs, half a dozen, a few; and in Malay, sebiji, setengah kilo.
const LATIN = /^(?:(?:(?:about|around) )?(?:\d+(?:[.,/-]\d+)*|[¼-¾⅐-⅞]|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|half(?: an?)?)(?: ?(?:cans?|tins?|jars?|bottles?|packs?|packets?|packages?|bags?|box(?:es)?|cartons?|tubs?|blocks?|bunch(?:es)?|heads?|sticks?|loa(?:f|ves)|dozen|trays?|rolls?|bars?|punnets?|handfuls?|kotak|papan|bungkus|botol|tin|ikat))?|(?:a )?(?:few|little|couple(?: of)?)|some|(?:lots|plenty) of|dozen|(?:se|setengah )(?:ekor|biji|papan|bungkus|kotak|kilo|ikat|batang|keping|botol|tin|cawan|genggam))$/i

// 三 alone is as good as part of a name: 三文鱼.
const isHowMuch = (text: string) => text.length <= MAX_AMOUNT && (((text.length > 1 || /[\d¼-¾⅐-⅞]/.test(text)) && isAmount(text)) || HAN.test(text) || LATIN.test(text))
// Nothing but an amount isn't one of anything; nor is a dash.
const isThing = (text: string) => /[\p{L}\p{N}]/u.test(text) && !isHowMuch(text)

const isLatin = (text: string) => !/\p{Script=Han}/u.test(text)

// Names, with spaces still in them, and amounts, as they come.
type Token = { name: string } | { amount: string }

function tokens(part: string): Token[] {
  const found: Token[] = []
  const add = (token: Token) => {
    const last = found.at(-1)
    if (last && 'name' in last && 'name' in token) last.name += ` ${token.name}`
    else if (last && 'amount' in last && 'amount' in token) last.amount += ` ${token.amount}`
    else found.push(token)
  }
  const words = part.split(/\s+/)
  for (let i = 0; i < words.length;) {
    let until = words.length
    while (until > i && !isHowMuch(words.slice(i, until).join(' '))) until--
    if (until > i) add({ amount: words.slice(i, until).join(' ') })
    else {
      const word = words[i]
      let at = 0
      for (const { 0: amount, index } of isLatin(word) ? [] : word.matchAll(WITHIN)) {
        if (index > at) add({ name: word.slice(at, index) })
        add({ amount })
        at = index + amount.length
      }
      if (at < word.length) add({ name: word.slice(at) })
    }
    i = Math.max(until, i + 1)
  }
  return found
}

// Things typed one after another, and how much there is of the first of them, or
// else of the last.
interface Typed { name: string; amount: string | null; ofFirst: boolean }

function read(part: string): Typed[] {
  const all = tokens(part), whole = [{ name: part, amount: null, ofFirst: false }]
  const things: Typed[] = [], before = !!all[0] && 'amount' in all[0]
  let next: string | null = null
  for (const token of all) {
    if ('name' in token) {
      things.push({ name: token.name.replace(/^(?:(?:of|and|&|和|跟|与|與) |的)| (?:and|&|和|跟|与|與)$/gi, ''), amount: next, ofFirst: before })
      next = null
    } else if (before && token !== all.at(-1)) next = token.amount
    else if (things.length) things[things.length - 1].amount = [things.at(-1)!.amount, token.amount].filter(Boolean).join(' ')
  }
  // A number may well be part of a name in Latin script: "3 in 1 coffee",
  // "Chinese 5 spice", "7 up".
  if (isLatin(part) && (things.some(({ name }) => /^(?:in|by|up|to|or|and|x)\b/i.test(name)) || (things.length > 1 && !before && things.at(-1)!.amount === null))) return whole
  // An article is no amount to note; "half a" is half.
  return things.map((thing) => ({ ...thing, amount: thing.amount?.replace(/^(?:an?|some)$| (?:an?|of)$/i, '') || null }))
}

export function typedParts(typed: string): Typed[] {
  // Said, or copied from a list with its numbers: 家里有鸡蛋和番茄, 1、鸡蛋 2、番茄.
  const list = /^\s*\d{1,2}[、.．)）]\s*(?=\p{L})/u.test(typed) ? typed.replace(/(?<!\S)\d{1,2}[、.．)）]\s*(?=\p{L})/gu, '\n') : typed
  return list.replace(/^\s*(?:(?:我们?|家里?|冰箱里?|现在|还)+有|有(?![机的盐糖籽骨皮壳]))/, '')
    .replace(/[(（]([^()（）]*)[)）]/g, (all, inside) => (isHowMuch(inside.trim()) ? ` ${inside.trim()} ` : all))
    .split(/[、，；;。|\n]|(?<!\d),|,(?!\d)|\s(?:和|跟|与|與|还有|還有|以及)\s|(?<=[\p{Script=Han}\s])(?:[/／+＋&]|跟|以及|[还還]有(?![\d一二两兩三四五六七八九十半几幾好很许許不大约約]))(?=[\p{Script=Han}\s])/u)
    // 鸡蛋×6, "eggs: 6", "tofu x2", "2x tofu", "- eggs".
    .map((part) => part.replace(/(?<=\p{Script=Han}|\s)\s*(?:[x×✕*=:：–-]\s*)(?=\d)|(?<=\p{L})[:：]\s*(?=\d)/giu, ' ').replace(/^(\s*\d+)\s*[x×](?=\s)/i, '$1').replace(/^[\s•·*–—-]+/, '').trim())
    .filter(isThing)
    .flatMap(read)
    .filter(({ name }) => isThing(name))
}

// Each of the names with how much there is of it.
export const each = (names: string[], { amount, ofFirst }: Typed): AtHome[] =>
  names.map((name, i) => ({ name, amount: i === (ofFirst ? 0 : names.length - 1) ? amount : null }))

// As the page takes it, till the server says what's what (typedFoods in
// lib/cook/at-home.ts): in Latin script, spaces are part of a name.
export function typedThings(typed: string): AtHome[] {
  return typedParts(typed).flatMap((its) => {
    const words = its.name.split(' ')
    return each(words.some(isLatin) ? [its.name] : words, its)
  })
}
