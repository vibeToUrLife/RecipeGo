import { MAX_PASTED, MAX_TEXT } from '@/lib/recipe/limits'
import { linkIn, LINKS } from '@/lib/recipe/link'
import { normalizeRecipe, stepsOn } from '@/lib/recipe/normalize'
import { isAmount, isAmountFirst, isNumberFirst, LIST_MARK, MEASURES, parseIngredientLine } from '@/lib/recipe/parse-ingredient'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { DOES, ORDER } from '@/lib/recipe/told'
import { amountIn, factsIn, isCounted, joined, kindOf, lengthOf, numberOn, SECOND, type Kind } from '@/lib/recipe/written'

// A recipe somebody pasted: sent by a friend, copied from a post, from a chat
// with an AI, or from a photo of a page in a book. There's nothing in it but
// what it says, though next to none of it is about anything else.

const MAX_ROWS = 2000
const MAX_ROW = 5000

interface Row {
  text: string
  label: boolean // set apart from the others: a heading, all of it bold, or with a colon after it
  bullet: boolean
  mark?: string // what the bullet is: a dash, a dot, an emoji
  gap: boolean // there's an empty line before it
  kind?: Kind // what it says comes next
  says?: number // how many of the rows after it were on its line: Tip: don't stir it.
  alone?: boolean // the only one under its heading
  lists?: number // whether it's of the ingredients, once that's been looked at
  tells?: boolean // and of the steps
}

const EMOJI = String.raw`[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D\u20E3]`
const SENT = /^\[?\d{1,4}[./-]\d{1,2}(?:[./-]\d{2,4})?,?\s*(?:[上下]午|凌晨|早上|中午|晚上)?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?[^:：]{1,40}[:：]\s*/iu
const TAG = /(^|\s)#(?!\d{1,2}(?![\p{L}\d]))[\p{L}\d][^\s#]*#?/gu
const TAGS = /^(?:#[^\s#]{1,20}){2,}#?$/u // #家常菜#晚餐吃什么
const BULLET = new RegExp(String.raw`^(?:${EMOJI}+\s*|(?:[-–—•·●○◦‣∙⁃■□◆◇►➤➜→✓☐]|\*(?=\s))\s*(?:\[[ xX]?\]\s*)?)+`, 'u')
const EMOJI_LAST = new RegExp(String.raw`(?<!\s|${EMOJI})(?:\s|${EMOJI})+$`, 'u')

// The same with only one way to write a thing: 1️⃣, 🔟, ❶ and Xiaohongshu's [一R]
// are the numbers people put to their steps.
function plain(text: string): string {
  return text
    .replace(/\r\n?|[\u2028\u2029\v\f]/g, '\n')
    .replace(/[\u00AD\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '') // seen by nobody
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => c.normalize('NFKC'))
    .replace(/(?:\d\uFE0F?\u20E3\uFE0F?)+/g, (keys) => ` ${keys.replace(/\D/g, '')}. `)
    .replaceAll('\u{1F51F}', ' 10. ') // ten has one of its own
    .replace(/^([^\S\n]*\d{1,2})。/gm, '$1. ')
    .replace(/[❶-❿➀-➉➊-➓⓵-⓾⑴-⒇]/g, (c) => {
      const from = [...'❶➀➊⓵⑴'].findLast((first) => first <= c && c.charCodeAt(0) < first.charCodeAt(0) + 20)!
      return String.fromCharCode('①'.charCodeAt(0) + c.charCodeAt(0) - from.charCodeAt(0))
    })
    .replace(/\[([一二三四五六七八九十])R\]/g, '$1、')
    .replace(/\[(?:话题|[^[\]\s]{1,8}R)\]/g, '')
    .replace(/<this message was edited>|<(?:media|image|video|sticker) omitted>/gi, '')
    .replace(/(?<=[\p{L})）])\s*(?:…+|[.·・_]{3,}|[-–—]{2,})\s*(?=[\d半一二两兩三四五六七八九十适適少¼-¾])/gu, ' ') // 鸡蛋……3个
}

// What's bold, and the like, in WhatsApp and in Markdown.
const unmarked = (text: string) => text
  .replace(/(\*\*|__)(?=\S)(.+?)\1/g, '$2')
  .replace(/(?<![\p{L}\d*_~])([*_~`])(?=[^\s*_~`])([^*_~`]*[^\s*_~`])\1(?![\p{L}\d*_~])/gu, '$2')

// Whether what's before a colon is a heading, and not the first words of a step:
// 3. Oven method: preheat it to 180°C, 处理食材：把鸡肉切块.
const startsPart = (says: string, rest: string) => {
  const kind = kindOf(says, 0) ?? (/^how to\b/i.test(says) ? 'method' : undefined)
  return kind && ((numberOn(says)?.bare ?? true) || (isCounted(says) && !(kind === 'after' && /\d/.test(says)))) && !(isAmount(rest) && !kindOf(says + rest, 0)) && !(kind === 'ingredients' && DOES.test(rest) && (!/[\d半适適少]/.test(rest) || itemsIn(rest, false).length < 2))
}

const sentences = (text: string) => text.split(/(?<=[。！!])(?=.)|(?<=[^\d.][.!])\s+(?=\p{Lu})/u)

// Headings that only a message has. A shopping list next to the ingredients is
// the same again.
const SHOPPING = /^[^\p{L}\d]*(?:(?:the |your |my )?shopping list|(?:购物|購物|采购|採購|买菜|買菜)清[单單])[^\p{L}\d]*$/iu
const PREP = /^[^\p{L}\d]*(?:(?:前期)?(?:[备備]料|[准準][备備])(?:工作)?|prep(?: the ingredients| work)?)[^\p{L}\d]*$/iu
const LETS_COOK = /^[^\p{L}\d]*let['’]?s (?:cook|bake|get cooking|get started|make it|start|begin)[^\p{L}\d]*$/iu

// A link, and what's only there because of it: [chilli oil](https://…), 2 tbsp
// chilli oil (https://…), Source: https://….
const MARKED_LINK = /(!?)\[([^\]\n]*)\]\(\s*https?:[^)\s]*(?:\s[^)]*)?\)/gi
const withoutLinks = (text: string) => {
  const bare = text.replace(MARKED_LINK, (_, picture, words) => (picture ? '' : words)).replace(LINKS, '')
  return bare === text ? text : bare.replace(/\s*[(（[]\s*(?:[)）\]]|$)/g, '').replace(/[\s|:：–—-]+$/, '').trim()
}
// What a link is to, when it's not what a step or an ingredient needs.
const LINKED = /\b(?:recipes?|video|link|here|website|site|blog|channel|code|shop|store|instagram|youtube|tiktok|facebook|app|post)\b|食谱|食譜|菜谱|菜譜|视频|視頻|影片|链接|連結|主页|主頁|店|同款|这里|這裡/i
const TIME = /^[^\p{L}\d]*\d{1,2}:\d\d(?::\d\d)?(?:\s*[-–—~]\s*\d{1,2}:\d\d(?::\d\d)?)?(?!\d)[\s\])）】:：|–—-]*/u

function rowsIn(text: string, timed = false): Row[] {
  const rows: Row[] = []
  let gap = false
  const add = (one: string, label: boolean, bullet: boolean, mark = '', told = false) => {
    const text = one.replace(/\s+/g, ' ').trim()
    if (!text) return
    // "Combine all the", and on the next line "ingredients (except the sugar)".
    const last = rows.at(-1)
    const goesOn = last && !gap && !label && !bullet && !last.kind && /^\p{Ll}/u.test(text) && !ENDS.test(last.text) && lengthOf(last.text) > 28
    const ends = text.length <= 40 && (/[:：]$/.test(text) || /^how to /i.test(text) || (/ (?:instructions|directions)$/i.test(text) && !DOES.test(text)))
    const kind = kindOf(text, label || ends ? 7 : 0) ?? (SHOPPING.test(text) ? 'ingredients' : LETS_COOK.test(text) ? 'method' : undefined)
    rows.push({ text, label: label || ends, bullet, mark, gap, kind: goesOn || told ? undefined : kind })
    gap = false
  }
  const lines = text.split('\n').slice(0, MAX_ROWS)
  lines.forEach((line, i) => {
    let text = line.slice(0, MAX_ROW).trim().replace(SENT, '')
    text = rows.length && TAGS.test(text) ? '' : text.replace(TAG, '$1')
    const linked = text
    text = withoutLinks(text)
    // An empty line, one that's only drawn across, or only says where a link
    // leads, or when something is in a video.
    const leads = text !== linked && lengthOf(text) < 40 && amountIn(text) !== 1 && (LINKED.test(text) || !orders(text))
    const time = TIME.exec(text)?.[0]
    if (!/[\p{L}\d]/u.test(text) || leads || (time && !(timed && orders(text.slice(time.length))))) {
      gap = true
      return
    }
    if (time) text = text.slice(time.length)
    const cells = (/^\|.*\|$/.test(text) ? text.slice(1, -1).split('|') : text.split('\t')).map((cell) => unmarked(cell.trim())).filter(Boolean)
    if (cells.length > 1) {
      // The first row of a table says what's in its columns.
      if (/^[\s|:-]+$/.test(lines[i + 1] ?? '') && lines[i + 1].includes('-')) return add(cells[0], true, false)
      const [what, amount, ...more] = cells as [string, string, ...string[]]
      return add([...(isAmount(amount) ? [amount, what] : [what, amount]), ...more.map((note) => `(${note})`)].join(' '), false, true)
    }
    text = text.replace(/^>\s*/, '')
    const heading = /^#{1,6}\s/.test(text)
    text = text.replace(/^#{1,6}\s+/, '')
    const bullet = BULLET.exec(text)?.[0] ?? ''
    text = text.slice(bullet.length).replace(EMOJI_LAST, '').trim()
    const bold = /^(\*\*|__|\*)(?=\S)(?:(?!\1).)+\1\s*[:：]?$/u.test(text)
    text = unmarked(text)
    const [, inside, after] = /^[【〖「『[［]([^\]】〗」』］]{1,30})[】〗」』\]］]\s*[:：]?\s*(.*)$/u.exec(text) ?? []
    // "材料：鸡蛋2个、面粉200克" is a heading with what's under it.
    const [, says, rest = ''] = inside && (!after || kindOf(inside, 7)) ? ['', inside, after] : /^([^:：]{1,40}[:：])\s*(.*[\p{L}\d].*)$/u.exec(text) ?? []
    const isBullet = Boolean(bullet) && !heading
    let part: Row | undefined
    if (says && (inside || startsPart(says, rest))) {
      add(says, true, false)
      part = rows.at(-1)
      text = rest
      if (!rest || /^\d{1,2}\s*(?:步|样|樣|种|種|items?|steps?)?$/i.test(rest)) return
    }
    // All of it in one: 姜葱炒蟹：蟹2只，姜10片。蟹斩件，拍上生粉炸一下。
    const all = sentences(text)
    const each = all.length > 1 && !DOES.test(all[0]) && itemsIn(all[0], false).length > 1 ? all : stepsOn(text)
    const from = rows.length
    const told = Boolean(says && rest && !part && each.length === 1)
    each.forEach((one) => add(one, heading || (bold && !isBullet), isBullet, bullet.trim(), told))
    if (part) part.says = rows.length - from
  })
  // 备料, and what to do with them right under it.
  rows.forEach((row, i) => { if (!row.kind && PREP.test(row.text) && rows[i + 1] && !lists(rows[i + 1]) && tells(rows[i + 1])) row.kind = 'method' })
  const again = rows.filter((row) => row.kind === 'ingredients' && SHOPPING.test(row.text))
  if (rows.some((row) => row.kind === 'ingredients' && !again.includes(row))) again.forEach((row) => { row.kind = 'after' })
  return rows
}

// How many it's for, how long it takes, how hard it is. Not 2 servings noodles,
// nor 2人份面条.
const FACT = /^for \d{1,2}(?: people| persons?)?$|^(?:serves|servings?|makes|yields?|prep(?:aration)?|cook(?:ing)?|bak(?:e|ing)|total|ready in|time|difficulty|level|calories|kcal|untuk|hidangan|masa|份量|份数|份數|分量|人数|人數|准备时间|準備時間|(?:烹饪|烹飪|烹调|烹調|料理|制作|製作|烘烤|总|總)?(?:时间|時間)|难度|難度|口味|工艺|工藝|耗时|耗時)\s*(?:time)?\s*(?:[:：]|\d|for\b|about\b)|^[(（]?\s*(?:约|約)?\s*\d+\s*(?:[-–~]\s*\d+\s*)?(?:(?:人份|人分|servings?\b|portions?\b)(?!\s*(?!(?:total|each|per|as|for|or|and|if|with|in|at|from|depending|prep|cook)\b|的?(?:食材|材料|用料|配方|食谱|食譜|用?量))\p{L})|people\b|pax\b|persons?\b|orang\b)/iu

const ENDS = /[.。!！?？;；…]["'”’」』)）]*$/
const NAME = 24 // letters of a name that's no more than that: eight Chinese ones
const SENTENCE = 60 // or of what's surely more than one

// The amounts and what they're of, where one line has them all: 鸡蛋2个、盐少许,
// 土豆2个 蒜3瓣, or 2 eggs, 50 g sugar.
const BETWEEN = /\s*(?:[、；;，]|,(?!\d{3}))\s*(?![^(（]*[)）])/u
const BETWEEN_LISTED = new RegExp(BETWEEN.source.replace('、', '、。'), 'u')
const HAN = /\p{Script=Han}/u
// Chopped, or beaten until light. Frozen peas and chicken are ingredients.
const NOTE = /^(?:[(（]|(?:(?:finely|roughly|thinly|freshly|coarsely|lightly|well)\s+)?(?!(?:chicken|ramen|\p{L}*[sw]eed)\b)\p{L}+(?:ed|en)(?=\s*(?:$|[,;.(]|(?:and|or|into|in|to|with|at|on|over|until|if|for|from|well|finely|thinly|lightly|roughly|coarsely|crosswise|lengthwise|off|separately|overnight|before|after|as|by|is|are)\b))|to (?:taste|serve)\b|optional|(?:or|and|plus|for|at|cut|about|around|each|if|in|such|\d+ per)\b)/iu

// What some of them are for, when it comes before them: 酱汁：生抽2勺、蚝油1勺. In
// 鸡蛋：3个 and Soy sauce: 3 tbsp it's what there's an amount of.
const PURPOSE = /^(?:(?:for|to) .*|(?:the |\w+ing )?(?:sauce|dressing|marinade|filling|topping|garnish|optional|seasoning|spices|gravy|batter|dough|crust)\w*)$/i
const HAN_PURPOSE = /(?:[酱醬料蘸腌醃芡卤滷]汁|料|馅|餡|底|糊|霜|皮|面团|麵團|装饰|裝飾|点缀|點綴|类|類|肉|菜|海鲜|海鮮|主食|其他|其它|可选|可選|另外)$/

function itemsIn(text: string, listed = true, whole = true, alone = false): string[] {
  const all = whole && listed ? text.replace(LIST_MARK, '') : text
  const [, what, of] = (whole && /^([^:：\d]{1,20})[:：]\s*(\S.*)$/u.exec(all)) || []
  if (of && !isAmountFirst(of)) {
    const items = itemsIn(of, listed, false, alone || (listed && (ONLY_PART.test(what) || USE.test(what))))
    if (items.length > 1 || (amountIn(of) && (HAN.test(of) ? HAN_PURPOSE.test(what) || (!isNumberFirst(of) && of.includes(what)) : PURPOSE.test(what)))) return items
  }
  const items: string[] = []
  // English has it first, and "one juiced" isn't one; or last, in all of them:
  // chicken thighs 500 g, soy sauce: 3 tbsp, eggs: 2.
  const first = (part: string) => /^[^\p{L}\d]*[\d¼-¾⅐-⅞]/u.test(part)
  const has = (part: string) => {
    const amount = amountIn(part.replace(/^[(（](.*)[)）]$/, '$1'))
    return (amount > 0 && (HAN.test(part) || first(part) || (!first(all) && (amount === 1 || /[:x×=–-]\s*\d+$/.test(part))))) || (!first(all) && /\(\d+\)$/.test(part))
  }
  const add = (part: string, between: string, apart = false) => {
    const last = items.at(-1)
    // Two cloves are an ingredient as well.
    if (last && ((isAmount(part) && !(amountIn(last) && /cloves?$/i.test(part))) || NOTE.test(part) || (!apart && HAN.test(part) && DOES.test(part) && !has(part)))) items[items.length - 1] = last + between + part
    else items.push(part)
  }
  // 番茄 鸡蛋 盐, or 香醋，香油，盐: names, with no amount to any.
  const areNames = (words: string[]) => listed && words.length > (alone ? 1 : 2) && words.every((word) => /^\p{Script=Han}{1,6}$/u.test(word) && !DOES.test(word) && !isAmount(word))
  const line = all.replace(/[.。]$/, ''), parts = line.split(listed ? BETWEEN_LISTED : BETWEEN).filter(Boolean)
  let names = areNames(parts) || (alone && !HAN.test(all) && parts.length > (parts.every((part) => part.split(' ').length < 3) ? 1 : 2) && parts.every((part) => part.length < 30 && !DOES.test(part) && !NOTE.test(part)))
  for (const part of parts) {
    // 500克 五花肉 2根 葱 has each amount before what it's of.
    const apart = part.split(/ (?![^(（]*[)）])/)
    const words = isAmount(apart[0]) ? joined(apart) : apart
    // With spaces in between, only where there's an amount to nearly each.
    const spaced = HAN.test(part) && (areNames(words) || words.filter(has).length > 1)
    names ||= spaced
    if (spaced) words.forEach((word, i) => add(word, i ? ' ' : '，'))
    else add(part, HAN.test(part) ? '，' : ', ', line.includes(`、${part}`))
  }
  const amounts = items.filter(has).length
  // Mix the 2 eggs, 50 g sugar and the milk is a sentence. Salt, 2 eggs, 50 g sugar isn't.
  const sentence = items.length > 1 && !HAN.test(all) && !first(all) && !has(items[0]) && (/\d/.test(items[0]) || items[0].length > NAME)
  if (items.length < 2 || sentence || (amounts < Math.max(2, items.length / 2) && !names && !(listed && /[、；]/.test(all)))) return [all]
  // 盐、糖各1茶匙 is that much of each.
  for (let i = items.length - 1; i >= 0; i--) {
    const [, name, each] = /^(.+?)\s*各\s*(.+)$/u.exec(items[i]) ?? []
    if (!each || !isAmount(each)) continue
    items[i] = `${name} ${each}`
    for (let j = i - 1; j >= 0 && !amountIn(items[j]); j--) items[j] += ` ${each}`
  }
  return items
}

const orders = (text: string) => {
  const on = numberOn(text)
  const line = on && !on.bare ? on.rest : text
  // Not Warm water - 100 ml.
  const last = /[-–—:]\s*([^-–—:]+)$/.exec(line)?.[1]
  return ORDER.test(line) || (!HAN.test(line) && DOES.test(line) && !/^[^:,]{1,30}:/.test(line) && !(last && isAmount(last)))
}

// Whether a number that a line starts with is a step's: 1. Mix, 1 Blend the
// spices, 2 排骨焯水. Not 1 onion, chopped, nor 2 大勺生抽，搅匀.
const MEASURED = new RegExp(`^${MEASURES}`, 'u')
function isStep(text: string): boolean {
  const on = numberOn(text)
  if (!on) return false
  // 1 - Garlic clove, 1–16-ounce package of tofu.
  if (/^[^\p{L}\d]*\d+\s*[-–—]/u.test(text)) return DOES.test(on.rest)
  if (!on.bare) return on.number === 1 && (!amountIn(on.rest) || orders(on.rest))
  const rest = on.rest.replace(/^把/, '') // 把鸡蛋打散, though 1把 is a handful as well
  return /^(?:\p{Lu}|\p{Script=Han})/u.test(rest) && DOES.test(rest) && !MEASURED.test(rest) && !parseIngredientLine(text).unit
}

const HOW_LONG = /^[^\p{L}\d]*[\d.,/–-]+\s*(?:min(?:ute)?s?|sec(?:ond)?s?|h(?:ou)?rs?|分[钟鐘]|秒|小[时時]|°|度)(?!\p{L})/iu
// Whether a line is of the ingredients, with nothing to say so but its looks:
// 2 where it has more than one of them.
const lists = (row: Row): number => (row.lists ??= howMany(row.text))
function howMany(text: string): number {
  if (text.length > 300 || FACT.test(text) || HOW_LONG.test(text) || isStep(text) || orders(text)) return 0
  if (itemsIn(text, false).length > 1) return 2
  const amount = amountIn(text)
  if (!amount || !DOES.test(text)) return amount
  // 热油 2勺, and 1 onion, chopped.
  return amount === 1 && lengthOf(parseIngredientLine(text).name) <= NAME ? 1 : 0
}

// Or of the steps.
const tells = (row: Row): boolean => (row.tells ??= isTold(row))
function isTold(row: Row): boolean {
  const { text } = row
  if (isStep(text)) return true
  if (lists(row) || /^[(（][^()（）]*[)）]$/.test(text)) return false
  return DOES.test(text) || orders(text) || (lengthOf(text) > 90 && !(/^[^\p{L}\d]*[\d¼-¾⅐-⅞]/u.test(text) && !ENDS.test(text))) || (ENDS.test(text) && lengthOf(text) > NAME)
}

// The steps that have a number, by the line they start on, without it.
function numbered(rows: Row[], full: (a: Row, b: Row) => boolean): Map<Row, string> {
  const found = new Map<Row, string>()
  let run: [Row, string][] = [], bare = false
  const close = () => {
    if (run.length > (bare ? 1 : 0)) run.forEach(([row, rest]) => found.set(row, rest))
    run = []
  }
  rows.forEach((row, i) => {
    const on = numberOn(row.text)
    if (!on || (on.number !== run.length + 1 && on.number !== 1)) return
    if (on.bare) {
      // Not 2 hours, 1 egg, 三文鱼, nor a line in the middle of a sentence.
      const capital = /^\p{Lu}\p{Ll}/u.test(on.rest)
      if (!/^\d/.test(row.text) || !/^\p{L}/u.test(on.rest) || /^(?:分|小[时時]|秒|度|寸|(?:cm|mm|min(?:ute)?s?|h(?:ou)?rs?|inch(?:es)?|more)\b)/i.test(on.rest)) return
      if (!capital && (parseIngredientLine(row.text).unit || (run.length && !row.gap && !ENDS.test(rows[i - 1].text) && full(rows[i - 1], row)))) return
    }
    if (on.number === 1 && run.length) close()
    if (on.number !== run.length + 1 || (run.length && on.bare !== bare)) return
    bare = on.bare
    run.push([row, on.rest])
  })
  close()
  return found
}

// With no hyphen where a word was broken, and no space between Chinese.
function join(a: string, b: string): string {
  if (/\p{L}-$/u.test(a) && /^\p{Ll}/u.test(b)) return a.slice(0, -1) + b
  return `${a}${/[\p{Script=Han}\u3000-\u30ff\uff00-\uffef]$/u.test(a) && /^[\p{Script=Han}\u3000-\u30ff\uff00-\uffef\d]/u.test(b) ? '' : ' '}${b}`
}

// What a line can't end with, only go on after in the next.
const GOES_ON = /(?:,|(?<!\p{L})(?:and|or|with|of|into|in|to|for|the|an?|as|at|plus|about|from))$/iu

// What a photo is called, or who took it.
const CAPTION = /^(?:photos?|images?|pictures?|pics?|img|fig(?:ure)?\.?|(?:步[骤驟])?[图圖]片?|照片|如[图圖]|[见見][图圖]|advertisement|[广廣]告)[\s\d.:：#-]*$|^[@#]\S*$/iu

// With what's under it: 2. Cook the chicken / - Heat the oil / - Fry it.
function withPoint(step: string, point: string, first: boolean): string {
  if (ENDS.test(step) || /[:：]$/.test(step)) return join(step, point)
  return HAN.test(step) ? `${step}${first ? '：' : '。'}${point}` : `${step}${first ? ':' : '.'} ${point}`
}

// What's set apart names what comes after it. But all of a recipe may be in bold,
// or a line of it: **500 g beef**, **Boil the pasta**.
const named = (rows: Row[], isOne: (row: Row) => boolean): Row[] => {
  const all = rows.every((row) => row.label)
  return rows.map((row, i) => (row.label && !/[:：]$/.test(row.text) && (all || isOne(row) || ((rows[i + 1]?.label ?? true) && !USE.test(row.text))) ? { ...row, label: false } : row))
}

function stepsFrom(told: Row[]): { steps: string[]; rest: Row[] } {
  // Without what's only said to end the message, though not the end of a sentence.
  const last = told.findLastIndex(({ text, gap }, i) => !FAREWELL.test(text) && (!(BYE.test(text) || (MAYBE_BYE.test(text) && (gap || SOCIAL.test(text)))) || DOES.test(text) || orders(text.replace(MAYBE_BYE, '').replace(/^[^,，]*[,，]\s*/, ''))
    || lengthOf(text) > SENTENCE || !(gap || !i || ENDS.test(told[i - 1].text))))
  const rows = named(told.slice(0, last + 1), () => false)
  // Copied from a photo, a text has its lines the way they're printed: none is
  // very long, and most go on in the next, whose first word had no room.
  const stops = rows.some((row) => /[。！]|[.!](?:\s+\p{Lu}|$)/u.test(row.text))
  const widest = Math.max(0, ...rows.map((row) => lengthOf(row.text)))
  const full = (a: Row, b: Row) => lengthOf(a.text) + lengthOf(/^(?:\p{Script=Han}|\S+)/u.exec(b.text)![0]) >= widest * 0.8
  const wide = rows.filter((row, i) => i > 0 && full(rows[i - 1], row)).length
  const printed = stops && widest > 30 && widest < 110 && wide > 1 && wide >= (rows.length - 1) * 0.6
  const broken = (a: Row, b: Row) => (printed || (stops && lengthOf(a.text) > 28 && /^\p{Ll}/u.test(b.text)))
    && !b.gap && !b.bullet && !b.label && !ENDS.test(a.text) && !(/^\p{Lu}/u.test(b.text) && DOES.test(b.text)) && full(a, b)
  const numbers = numbered(rows, full)
  const under = (row: Row, i: number) => row.gap && !numbers.has(row) && tells(row) && rows.slice(0, i).some((one) => numbers.has(one)) && rows.slice(i).some((one) => numbers.has(one))
  // Where they have bullets, a line without goes on from the one before it, up to the last.
  const bullets = rows.flatMap((row, i) => (row.bullet && !numbers.has(row) ? [i] : []))
  const goesOn = (row: Row, i: number) => bullets.length > 1 && !row.bullet && !row.gap && (i < bullets.at(-1)! || /^\p{Ll}/u.test(row.text))
  // 第一步：准备食材, and what to do on the next line: not a line that had no more room.
  const isTitle = (step: string, a: Row, b: Row) => numbers.has(a) && lengthOf(step) <= 40 && !/[,，、。.!！?？;；]/.test(step) && !GOES_ON.test(step) && !/^\p{Ll}/u.test(b.text) && !(printed && full(a, b))
  const steps: string[] = []
  const spaced = rows.some(under) // with empty lines between what's under a number
  const over: Row[] = [] // said over the first number
  let rest: Row[] = [], count = 0
  rows.forEach((row, i) => {
    const before = rows[i - 1]
    const text = numbers.get(row)
    if (text !== undefined) {
      steps.push(text)
      count++
      rest = []
    } else if (row.label && !ENDS.test(row.text)) return // names what comes next
    else if (count) {
      // What's under a step's number is part of it, but for what it says once they're over.
      if (count === numbers.size && row.gap && steps.at(-1) && !(spaced && tells(row))) rest.push(row)
      else if (rest.length) rest.push(row)
      else if (row.bullet && steps.at(-1)) steps[steps.length - 1] = withPoint(steps.at(-1)!, row.text, numbers.has(before))
      else if (!CAPTION.test(row.text) && !(numbers.has(rows[i + 1]) && isPartName(row))) steps[steps.length - 1] = !steps.at(-1) ? row.text : TIP.test(row.text) ? withPoint(steps.at(-1)!, row.text, false) : before.label || isTitle(steps.at(-1)!, before, row) ? withPoint(steps.at(-1)!, row.text, true) : join(steps.at(-1)!, row.text)
    } else if (numbers.size && !DOES.test(row.text) && !orders(row.text) && !amountIn(row.text) && lengthOf(row.text) <= 40) over.push(row)
    else if (before && steps.length && (goesOn(row, i) || broken(before, row))) steps[steps.length - 1] = join(steps.at(-1)!, row.text)
    else steps.push(row.text)
  })
  // All in one, they're told apart by their sentences.
  return { steps: steps.length === 1 ? sentences(steps[0]) : steps, rest: [...over.filter((row) => !CAPTION.test(row.text) && !isPartName(row)), ...rest] }
}

// What some of the ingredients are for, on a line over them: For the sauce,
// SPICE PASTE, or 蛋白霜 with an empty line before it.
const USE = /^(?:for the|to make) [^\d:]{2,40}$/i
const PART = /(?:topping|filling|marinade|dressing|batter|dough|crust|glaze|frosting|icing|base|crumble|streusel|seasoning|garnish|gravy|coating|spice paste)s?$|(?:糊|霜|皮|馅|餡|底|部分|面团|麵團|液|层|層|装饰|裝飾)$/iu
const isPartName = (row: Row): boolean => PART.test(row.text) && lengthOf(row.text) <= NAME && !/[,，]/.test(row.text) && !tells(row)
const SHOUTS = /^[^\p{Ll}\p{Script=Han}]*\p{Lu}{3}[^\p{Ll}\p{Script=Han}]*$/u

// The numbers a list of them counts up from 1 with. In it, 1、2个鸡蛋 isn't one or
// two eggs.
const COUNTED = /^[(（]?(\d{1,2})(?:[、)）]|[.．](?!\d))\s*(?=\S)/
function uncounted(rows: Row[]): Row[] {
  const counts = rows.filter((row) => !row.label).map((row) => Number(COUNTED.exec(row.text)?.[1] ?? 0))
  if (counts.length < 2 || !counts.every((count, i) => count === 1 || (count > 1 && count === counts[i - 1] + 1))) return rows
  return rows.map((row) => (row.label ? row : { ...row, text: row.text.replace(COUNTED, ''), lists: undefined }))
}

function itemsFrom(listed: Row[]): string[] {
  const rows: Row[] = []
  for (const row of named(uncounted(listed), (one) => amountIn(one.text) > 0)) {
    const last = rows.at(-1)
    // Printed, a long one goes on in the next line.
    const goesOn = last && !last.label && !row.gap && !row.bullet && !row.label && !amountIn(row.text)
      && (/^[(（][^)）]*(?:[)）][^\p{L}\d]*)?$/u.test(row.text) || (/^\p{Ll}/u.test(row.text) && GOES_ON.test(last.text)))
    if (goesOn) rows[rows.length - 1] = { ...last, text: join(last.text, row.text), lists: undefined }
    else rows.push(row)
  }
  const over = (row: Row, i: number) => !amountIn(row.text) && rows[i + 1] && !rows[i + 1].gap && lists(rows[i + 1]) > 0
  const parts = rows.filter((row, i) => ONLY_PART.test(row.text) && i < rows.length - 1 || over(row, i) && ((row.gap && i > 0 && PART.test(row.text)) || (SHOUTS.test(row.text) && !SHOUTS.test(rows[i + 1].text))))
  // The first of them is under the title, with or without an empty line.
  if (parts.length && over(rows[0], 0) && PART.test(rows[0].text)) parts.push(rows[0])
  return sideBySide(rows.filter((row) => !row.label && !parts.includes(row) && !FACT.test(row.text) && !USE.test(row.text)).flatMap((row) => itemsIn(row.text, true, true, row.alone)))
}

// Two columns of a book: all the names, and then as many amounts.
function sideBySide(rows: string[]): string[] {
  const from = rows.findIndex(isAmount)
  let to = from
  while (to < rows.length && isAmount(rows[to])) to++
  const many = to - from
  if (from < 0 || many < 2 || from < many || rows.slice(from - many, from).some(amountIn)) return joined(rows)
  return [...rows.slice(0, from - many), ...rows.slice(from - many, from).map((name, i) => `${name} ${rows[from + i]}`), ...sideBySide(rows.slice(to))]
}

const HELLO = /^(?:hi|hey|hello|dear|sure|of course|certainly|absolutely|here['’]?s?\b|ok(?:ay)?|good (?:morning|afternoon|evening)|morning|thanks?|as promised|try this|mum|mom|当然|當然|好的|没问题|沒問題|以下|下面|这是|這是|分享|大家好|哈[喽囉]|嗨|你好|您好|姐妹|宝[子宝]|寶[子寶]|家人们|早上好|早安|晚上好)/iu
const NAMED = [/\brecipe for (?:an? |the |my )?(.+?)\s*[.!:：]*$/i, /(?:份|道|个|個|是|教你|分享)?([\p{Script=Han}]{2,12}?)的(?:做法|作法|食谱|食譜|配方)/u]
const SPLIT = new RegExp(String.raw`\s*(?:[|｜!！~～]|${EMOJI}+|\s[-–—]\s)\s*`, 'u')

// The name of it: the first line, or one that's set apart, without all that's
// put around it to make people look.
function titleIn(rows: Row[], items: string[]): string {
  const names = items.map((item) => parseIngredientLine(item).name.toLowerCase())
  const shared = (text: string) => [...new Set(text.toLowerCase().match(/\p{Script=Han}|\p{L}{3,}/gu))].filter((word) => names.some((name) => name.includes(word))).length
  let best = '', most = -3
  rows.forEach((row, i) => {
    if (FACT.test(row.text) || NUTRITION.test(row.text)) return
    const hello = HELLO.test(row.text)
    const score = (row.label && !/[:：]$/.test(row.text) ? 3 : 0) + (i ? 0 : 1) + (shared(row.text) ? 1 : 0) - (lengthOf(row.text) > 90 ? 2 : 0) - (/[.。,，:：;；]$/.test(row.text) ? 2 : 0) - (hello ? 4 : 0)
    if (score > most) [best, most] = [hello ? NAMED.map((said) => said.exec(row.text)?.[1]).find(Boolean) ?? '' : row.text, score]
  })
  const name = best
    .replace(/^(?:菜名|食谱|食譜|菜谱|菜譜|标题|標題|title|recipe|name|resepi)\s*[:：]\s*/i, '')
    .replace(/[（(]\s*(?:约|約|for |serves )?\d+\s*(?:[-–~]\s*\d+\s*)?(?:人份?|servings?|people|pax|orang)?\s*[)）]/gi, '')
    .replace(/[\s:：,，.。]+$/, '').replace(/的(?:做法|作法)(?:大全)?$/, '')
  const parts = name.split(SPLIT).filter((part) => /\p{L}{2}|\p{Script=Han}/u.test(part))
  const scores = parts.map(shared)
  return parts.length > 1 ? parts[scores.indexOf(Math.max(...scores))] : name
}

const TIP = /^[^\p{L}]*(?:tips?|notes?|小?[贴貼]士|提示|注意|[备備][注註])\s*[:：]/iu
const KEPT = /tips?|notes?|stor(?:e|age|ing)|freez|reheat|make[- ]ahead|贴士|貼士|窍门|竅門|撇步|提示|秘诀|秘訣|心得|注意|备注|備註|petua|nota/i
const BYE = /[?？]$|^(?:enjoy|bon app|selamat|开吃|開吃|开动|開動|happy|thanks?|thank you|谢谢|謝謝|follow|love|hope|let me|would|姐妹|宝子|快去|赶紧|点赞|點讚|关注|關注|收藏|觉得|覺得|分享|转发|轉發)/iu
const FAREWELL = /^.{0,12}(?:点个?[赞讚]|點個?[赞讚]|[关關]注我|收藏|[转轉][发發]|三[连連]).{0,10}$|^(?:(?:快去|[赶趕][紧緊]|姐妹|[宝寶]子|点赞|點讚|关注|關注|收藏|[转轉][发發]).{0,20}|(?:Enjoy|Bon app|Happy (?:cooking|baking|eating)|Thank|(?:Follow|Tag) (?:me|us)\b|Let (?:me|us) know|(?:I |We )?[Hh]ope you|Don['’]t forget to (?:like|save|share|follow|subscribe|tag)).{0,60})$/u
// The same, or the last step: If you like it hot, add chilli. 喜欢吃辣的可以加点辣椒.
const MAYBE_BYE = /^(?:if you|喜欢|喜歡)/i
const SOCIAL = /\b(?:tell|tag|follow|subscribe|share|comment|let me|try(?: it| this)?|made (?:it|this)|recipe)\b|点赞|點讚|点个赞|點個讚|关注|關注|收藏|转发|轉發|评论|評論|留言|分享|告诉|告訴|试试|試試|学起来|學起來/i

interface Found {
  top: Row[] // what's said before it
  above?: Row[] // and all of the page that's over it
  listed: Row[]
  items: string[]
  steps: string[]
  notes: string[]
}

// What's in one of it, over the ingredients: 450 kcal, 40 g protein, 蛋白质 20克.
const NUTRITION = /^(?=.*(?:\b\d*(?:k?cals?|calories|kj|macros?|proteins?|carbs?|carbohydrates?)\b|蛋白[质質]|脂肪|碳水|[热熱]量|[千大]卡))(?:[^\p{L}]|k?cals?|calories|kj|m?g|per|serving|portion|each|macros?|energy|net|total|sat(?:urated)?|fats?|carb(?:ohydrate)?s?|proteins?|fib(?:re|er)|sugars?|salt|sodium|[热熱]量|能量|[千大]卡|蛋白[质質]|脂肪|碳水(?:化合物)?|膳食|[纤纖][维維]|糖|[钠鈉]|每份|[约約毫]|克)+$/iu

// What's said to make people read on, under the title: 超级下饭, My favourite.
const PRAISE = /\b(?:my|our|your|this|these|that|best|easy|quick|simple|delicious|tasty|yummy|recipe|love|fav(?:ou?rite)?|family|perfect|healthy|homemade|by|i|we|it|is|are|was|so)\b|好吃|美味|超[级級好]|下[饭飯酒]|做法|教程|[懒懶]人|[简簡][单單]|家常|必[学學]|一道|[这這我你您他她]|太|零失[败敗]|[绝絕]了|快手|食[谱譜]|[营營][养養]|[减減]脂|低卡|[!！?？]|[~～]$/iu

const DISH = /^[^\p{L}\d]*(?:an?|the) (?!.*\bof\b).*\b(?:dish|meal|food|treat|snack|dessert|dinner|lunch|stew|soup|salad|classic)\b/iu // A hearty stew for cold nights

const ONLY_PART = /^(?:the )?(?:sauce|marinade|dressing|toppings?|filling|frosting|icing|gravy|seasonings?|garnish|glaze|batter|dough|crust|base|streusel|crumble|spice (?:mix|paste))$|^(?:[酱醬蘸腌醃料]汁|[酱醬馅餡蘸]料|[内內][馅餡]|[装裝][饰飾]|[汤湯]底|面[团糊]|麵[團糊])$/i
const isPart = (row: Row): boolean => {
  const text = row.text.replace(/\s*[:：]$/, '')
  return USE.test(text) || ONLY_PART.test(text) || (row.label && (SECOND.test(text) || PART.test(text)))
}

// Marinade: rice vinegar, sesame oil.
const partIn = (text: string): boolean => {
  const what = /^([^:：]{1,20})[:：]\s*\S/u.exec(text)?.[1]
  return what !== undefined && (ONLY_PART.test(what) || SECOND.test(what) || USE.test(what))
}

// What's said of the dish, though it has a word of a step's in it: 10分钟搞定.
const WEAK = /搞定|即可|分[钟鐘]|小[时時]|一下|就(?:可以|好|行)|^[^\p{L}\d]*(?:mak(?:e|ing)|get|serve|taste)\b/giu
const praises = (text: string): boolean => PRAISE.test(text) && !sentences(text).some((one) => DOES.test(one.replace(WEAK, '')))

// Whether a line could be the name of an ingredient, amount or not.
function isName(row: Row): boolean {
  const isOf = partIn(row.text)
  const text = (isOf ? row.text.replace(/^[^:：]*[:：]\s*/, '') : row.text).replace(/[(（][^)）]*[)）]/g, '').trim()
  if (isPart(row) || lists(row) > 0 || /^[^\p{L}\d]*(?:[\d¼-¾⅐-⅞]|(?:one|two|three|four|half)\b)/iu.test(row.text)) return true
  return !PRAISE.test(text) && (isOf || !/[:：](?:.{20}|\s*$)/.test(text))
    && (lengthOf(text) <= (HAN.test(text) ? NAME : /\d/.test(text) ? 90 : 45) || itemsIn(text, true, true, true).length > (isOf ? 1 : 2))
}

// 葱、姜炒蟹 is one, and 黄瓜、大蒜 isn't.
const DISHES = /[炒蒸煮炖燉焖燜烧燒拌煎炸烤煲卤滷焗汤湯粥饭飯面麵饼餅糕羹锅鍋卷丸]$|[炒蒸煮炖燉焖燜烧燒拌煎炸烤煲卤滷焗]\p{Script=Han}{1,4}$/u

// The first of the rows up to one of them that, by their looks, are ingredients
// as well: 番茄, or 五花肉500克 under the title when only 调料 has a heading.
function namesFrom(top: Row[], to = top.length): number {
  // 配菜：, with some of them over it already, is a part as well.
  const isOver = (row: Row) => /[:：]$/.test(row.text) && lengthOf(row.text) <= NAME && top.slice(1, top.indexOf(row)).some((one) => lists(one) > 0)
  const out = (row: Row) => (row.label && !isPart(row) && !isOver(row)) || DISH.test(row.text) || FACT.test(row.text) || NUTRITION.test(row.text) || (ENDS.test(row.text) && !/\d\s*\p{L}{1,8}\.$/u.test(row.text)) || HELLO.test(row.text) || tells(row)
  // All of what's set apart from the title, and of what's over that if it's more of the same.
  let start = to
  for (let gap = to; gap > 0 && !top.slice(gap, start).some(out) && (start === to ? gap === to || top.slice(gap, start).some(isName) : top.slice(gap, start).every(isName));) {
    start = gap
    gap = top.findLastIndex((row, i) => i < start && row.gap)
  }
  // Each of them may have an empty line before it, but for the first.
  const each = top.slice(start, to).every((row, i, all) => row.gap || isPart(row) || (i > 0 && isPart(all[i - 1])))
  const inList = (i: number) => top.slice(1, i).some((row) => lists(row) > 0)
  while (start > 1 && !out(top[start - 1]) && (isName(top[start - 1]) || inList(start - 1)) && (!top[start]?.gap || lists(top[start - 1]) || each)) start--
  // There may be no title: 五花肉500克, though not 三杯鸡, or 黄瓜，大蒜，香醋, or 1. 黄瓜 / 2. 大蒜.
  if (start !== 1) return start
  const many = itemsIn(top[0].text, true, true, true).length, second = top[1]
  if (many > 2 || (many > 1 && /[、；]|\d/.test(top[0].text) && !DISHES.test(top[0].text))) return 0
  if (second && ((top[0].mark && top[0].mark === second.mark) || (numberOn(top[0].text)?.number === 1 && numberOn(second.text)?.number === 2))) return 0
  return to > 1 && lists(top[0]) === 1 && /\d\s*\p{L}{0,5}[^\p{L}\d]*$|^\d+ ?(?:g|kg|ml|克|斤)/iu.test(top[0].text) ? 0 : start
}

// Three words at most, and none that only a sentence has: warm water, cut green beans.
const FEW = /^(?!.*\b(?:the|an?|it|in|into|to|for|until|and|with|on|at|well|up|down|out|over|all|together|everything)\b)\S+(?: \S+){0,2}$/i

// Goes through the lines as a reader would. A heading says what's next; without
// one it's the first amounts that do, and the first thing to be done.
function readRows(rows: Row[], isPage = false): Found {
  const top: Row[] = [], listed: Row[] = [], told: Row[] = [], notes: Row[] = []
  // The next that a heading after it says comes.
  const next: (Kind | undefined)[] = []
  for (let i = rows.length - 1; i >= 0; i--) {
    const after = rows[i + 1]?.kind
    next[i] = after && after !== 'after' ? after : next[i + 1]
  }
  // The rows it's in one block with, from this one, though not all of a long one.
  const block = (from: number) => {
    let to = from + 1
    while (to < rows.length && to < from + 8 && !rows[to].gap && !rows[to].kind) to++
    return rows.slice(from, to)
  }
  // 1. 黄瓜 / 2. 大蒜, or 1. Salt / 2. 200 g flour: a list with numbers, not the steps.
  const isNames = (i: number) => {
    const run: string[] = []
    for (let at = i; at < rows.length && !rows[at].kind; at++) {
      const on = numberOn(rows[at].text)
      if (on?.number !== run.length + 1 || on.bare) break
      run.push(on.rest)
    }
    return run.length > 1 && run.filter((rest) => !/\p{L}/u.test(rest) || DOES.test(rest) || orders(rest) || ENDS.test(rest) || (!amountIn(rest) && lengthOf(rest) > 45)).length <= run.length / 4
  }
  rows.forEach((row, i) => { if (numberOn(row.text)?.number === 1 && isNames(i)) row.tells = false })
  const isHead = (row: Row) => Boolean(row.kind || row.label || isPart(row) || partIn(row.text))
  // Whether one that tells what to do is the first of the steps: 去骨鸡腿肉 and warm
  // water sound like it as well, but have more of the ingredients after them.
  const begins = (i: number): boolean => {
    const { text } = rows[i], then = rows[i + 1]
    const maybe = isName(rows[i]) && !ENDS.test(text) && (HAN.test(text) ? !orders(text) : FEW.test(text))
    if (numberOn(text) || !then || (then.gap && !maybe)) return true
    // Up to the next that says what to do.
    const next = rows.findIndex((row, at) => at > i && (row.kind || DOES.test(row.text) || orders(row.text) || isStep(row.text)))
    const more = (maybe && numberOn(then.text)?.number === 1 && tells(then)) || rows.slice(i + 1, next < 0 ? i + 9 : Math.max(next, i + 2)).some((row) => lists(row) > (maybe ? 0 : 0.5))
    if (more && maybe) rows[i].tells = false
    return !more
  }
  // The steps start here: it tells what to do; or all that comes before what tells
  // is a line on its own.
  const startsSteps = (i: number) => {
    if (isPart(rows[i])) return false
    if (tells(rows[i])) return begins(i)
    // Right under a heading, or one of them where each has an empty line before it.
    if (i > 0 && isHead(rows[i - 1])) return false
    if (isName(rows[i]) && (listed.length < 2 || listed.slice(1).some((row) => row.gap))) return false
    const one = rows[i].gap && !block(i).some(lists) && rows.slice(i, i + 20).find((row) => lists(row) || tells(row))
    return one && !lists(one)
  }
  // How far the steps have been counted, with numbers of their own.
  const counted = () => told.reduce((count, row) => (numberOn(row.text)?.number === count + 1 ? count + 1 : count), 0)
  // Tip: don't stir it, in the middle of the ingredients or of the steps, is only
  // that line. After the last of them it starts what's said at the end.
  const isAside = (i: number): boolean => {
    const { says = 0, gap } = rows[i], first = rows[i + 1]
    const end = rows.findIndex((row, at) => at > i + says && row.kind && !row.says)
    const more = rows.slice(i + 1 + says, end < 0 ? rows.length : end)
    if (!says || (state !== 'ingredients' && state !== 'method')) return false
    if (state === 'ingredients') return more.some((row) => lists(row) > 0)
    const count = counted()
    if (count) return more.some((row) => numberOn(row.text)?.number === count + 1)
    return !first.bullet && !numberOn(first.text) && !(gap && told.length > 1 && !told.slice(1).some((row) => row.gap)) && more.some(tells)
  }
  // Before a heading for only some of the steps, they start with the first that tells
  // what to do and has none of the ingredients after it. Under a heading of their
  // own, those go on up to the next, but for what's surely no ingredient.
  let headed = false
  const toldBefore = (i: number) => {
    const to = rows.findIndex((row, at) => at > i && row.kind), { text } = rows[i]
    return (headed ? DOES.test(text) && lengthOf(text) > SENTENCE : tells(rows[i])) && !rows.slice(i, to).some(lists)
  }
  // To be done before the rest, and said before what's needed: 红豆提前一晚泡水.
  const isEarly = (row: Row) => {
    const after = rows.slice(rows.indexOf(row) + 1), end = after.findIndex((one) => tells(one) || one.kind === 'method')
    const between = after.slice(0, Math.max(end, 0)), amounts = between.filter(lists).length
    return !top.slice(1, top.indexOf(row)).some(lists) && (amounts > 1 || (amounts === 1 && between.length > 1 && between.every(isName)))
  }
  // The first of the rows at the top that says what to do, and isn't only there to
  // make people read on, before any of the ingredients.
  const firstTold = (from = 1) => top.findIndex((row, i) => i >= from && tells(row) && begins(rows.indexOf(row)) && !isEarly(row)
    && (!praises(row.text) || top.slice(1, i).some((one) => lists(one) > 0) || top.slice(1, i).filter(isName).length > 1))
  // What's under the title, with no heading: names, amounts or not, and maybe the
  // first of the steps.
  const leaveTop = () => {
    const said = firstTold()
    const names = said > 0 && state === 'ingredients' ? top.splice(Math.max(namesFrom(top), said + 1)) : []
    if (said > 0) told.push(...top.splice(said))
    names.unshift(...top.splice(namesFrom(top)))
    if (names.length === 1) names[0].alone = true
    listed.push(...names)
  }
  let state: Kind | 'top' = 'top', before: Kind | 'top' = 'top', from = 0, keep = false, quiet = 0, past = -1
  for (const [i, row] of rows.entries()) {
    if (i <= past) continue
    if (row.kind === 'after' && isAside(i)) {
      const said = rows.slice(i + 1, i + 1 + row.says!).map((one) => one.text)
      if (state === 'method') told.push({ text: [row.text, ...said].reduce(join), label: false, bullet: false, gap: row.gap })
      else notes.push(...rows.slice(i + 1, i + 1 + row.says!))
      past = i + row.says!
      continue
    }
    // 番茄炒蛋的做法, at the top, is its name. And 准备食材, once they're all told, is
    // one of the steps, unless there are more of them after it.
    const isTitle = row.kind === 'method' && state === 'top' && (next[i] === 'ingredients' || (!top.length && /\p{L}.*的|^[^\p{L}\d]*how (?:to|i) (?:make|cook|bake|prepare) /iu.test(row.text)))
    const isStep = row.kind === 'ingredients' && state === 'method' && listed.length > 0 && !(rows[i + 1] && lists(rows[i + 1]))
    if (row.kind && !isStep && !isTitle) {
      // What's said before it starts, "Print", "Pin", isn't the end of it.
      if (row.kind === 'after' && state === 'top') {
        // All of it may have been told by now, with no heading to say so.
        if (isPage || next[i] || !KEPT.test(row.text) || top.filter(tells).length < 2 || rows.slice(i + 1).some((one, at) => lists(one) >= 1 || (row.says && at >= row.says && tells(one)))) continue
        leaveTop()
      }
      if (isPage && told.length > 1 && row.kind !== 'method') break
      if (row.kind === 'ingredients' && state === 'top' && !isPage && (SECOND.test(row.text) || top.slice(namesFrom(top)).some(lists))) leaveTop()
      if (row.kind === 'ingredients' && state === 'top' && isPage && SECOND.test(row.text)) listed.push(...top.splice(top.findLastIndex((one) => !lists(one)) + 1))
      if (row.kind === 'method' && state === 'top' && !isPage) leaveTop()
      if (state !== 'after') before = state
      if (row.kind === 'ingredients') headed = true
      state = row.kind
      from = i
      keep = state === 'after' && !(isPage && notes.length) && KEPT.test(row.text)
      continue
    }
    // Nor are notes in the middle of numbered steps, or before any of them.
    if (state === 'after' && told.length && numberOn(row.text)?.number === counted() + 1 && counted() && !notes.some((one) => numberOn(one.text))) state = 'method'
    if (state === 'after' && !told.length && row.gap && i > from + 1 && next[i] !== 'method') state = before
    if (state === 'top' && next[i] !== 'ingredients') {
      // More than one: not a title with a number in it.
      if (lists(row) && block(i).reduce((sum, one) => sum + lists(one), 0) > (next[i] === 'method' ? 0.5 : 1)) {
        state = 'ingredients'
        // With those before them that have no amount, under the title: all of them
        // may have an empty line between them.
        if (!row.gap || firstTold() > 0 || (rows[i + 1]?.gap && top.at(-1)?.gap)) leaveTop()
        else listed.push(...top.splice(top.findLastIndex((one) => !lists(one)) + 1 || namesFrom(top)))
      } else if (i && !isPage && numberOn(row.text)?.number === 1 && isNames(i)) {
        state = 'ingredients'
        leaveTop()
      } else if (i && next[i] !== 'method' && numberOn(row.text)?.number === 1 && tells(row)) {
        state = 'method'
        if (!isPage) leaveTop()
      }
    } else if (state === 'ingredients' && (next[i] === 'method' ? toldBefore(i) : startsSteps(i))) state = 'method'
    if (state === 'after') {
      // In a message they go on up to what's only said to end it.
      if (keep && (!row.gap || !notes.length || row.bullet || (!isPage && !FAREWELL.test(row.text) && !/[?？]$/.test(row.text) && (tells(row) || !BYE.test(row.text))))) notes.push(row)
      else keep = false
    } else ({ top, ingredients: listed, method: told })[state].push(row)
    if (state === 'ingredients') row.alone = i > 0 && isHead(rows[i - 1]) && (!rows[i + 1] || isHead(rows[i + 1]) || rows[i + 1].gap || tells(rows[i + 1]))
    // A page goes on, with links and names, after the last of the steps.
    if (!isPage || state !== 'method') continue
    quiet = tells(row) || ENDS.test(row.text) || lengthOf(row.text) > 90 ? 0 : quiet + 1
    if (quiet > 2) {
      told.splice(-quiet)
      break
    }
  }
  // Only told, with no amounts to go by: 先炒苦瓜，炒软了倒蛋液. It has a name before
  // that, or it's all in one line, as when it's dictated.
  if (!isPage && !listed.length && !told.length) {
    const start = firstTold(0)
    // All of the method in one, after a list of names, is as good as two of its steps.
    const isMethod = (row: Row) => lengthOf(row.text) > SENTENCE && sentences(row.text).some((one) => DOES.test(one))
    if (start >= 0 && (top.slice(start).filter(tells).length > 1 || (top.slice(1, start).filter(isName).length > 1 && isMethod(top[start])))) {
      told.push(...top.splice(Math.max(start, 1)))
      // Names, one to a line, with no amount to any: 番茄 / 鸡蛋 / 番茄切块。
      listed.push(...top.splice(namesFrom(top)))
    } else if (start >= 0 && lengthOf(top[start].text) > SENTENCE && DOES.test(top[start].text) && !linkIn(top[start].text)) told.push(...top.splice(start))
  }
  const { steps, rest } = stepsFrom(told)
  notes.push(...rest.filter((row) => !BYE.test(row.text)))
  return { top, listed, items: itemsFrom(listed), steps, notes: notes.map((row) => row.text) }
}

// All of a page, copied: the recipe is the part with the most to it, and what's
// told about it comes before that.
const PAGE = 100 // lines
const MOST = 300 // of them in one recipe
function readPage(rows: Row[]): Found | null {
  let best: Found | null = null, most = 1
  const starts = rows.flatMap((row, i) => (row.kind === 'ingredients' ? [i] : []))
  for (const from of starts.slice(-50)) {
    const method = rows.findIndex((row, i) => i > from && row.kind === 'method')
    const to = method < 0 ? rows.length : starts.find((i) => i > method) ?? rows.length
    const found = { ...readRows(rows.slice(Math.max(0, from - 40), Math.min(to, from + MOST)), true), above: rows.slice(0, from) }
    const amounts = found.items.filter(amountIn).length
    const score = amounts - (found.items.length - amounts) / 2 + Math.min(found.steps.length, 10)
    if (amounts && score >= most) [best, most] = [found, score]
  }
  return best
}

// A page's own name is the one it keeps coming back to: at the top, over the
// recipe, and in what's written about it. The others are its menus and links.
function pageTitle(rows: Row[], above: Row[], items: string[]): string {
  const names = items.map((item) => item.toLowerCase())
  const wordsOf = (text: string) => text.toLowerCase().match(/\p{Script=Han}|[\p{L}\d]+/gu) ?? []
  const words = new Map<string, number>(), lines = new Map<string, number>()
  for (const { text } of rows) {
    lines.set(text.toLowerCase(), (lines.get(text.toLowerCase()) ?? 0) + 1)
    for (const word of wordsOf(text)) words.set(word, (words.get(word) ?? 0) + 1)
  }
  let best = '', most = -9
  above.forEach(({ text }, i) => {
    if (lengthOf(text) > 100 || /[.!?:,。！？：，]$|^[^\p{L}\d]*\d|\d$|^(?:step|by|jump|skip|photo|print|pin|save|rate)\b/iu.test(text)) return
    if (!/\p{L}{2}/u.test(text) || FACT.test(text) || DOES.test(text) || amountIn(text) || kindOf(text, 7)) return
    const said = wordsOf(text).filter((word) => HAN.test(word) || word.length > 2)
    const score = (lines.get(text.toLowerCase())! > 1 ? 2 : 0) // again over the recipe
      + Math.min(said.length, 4) / 2
      + Math.min([...new Set(said)].filter((word) => names.some((name) => name.includes(word))).length, 2)
      + 2 * said.filter((word) => words.get(word)! > 3).length / Math.max(said.length, 2)
      + (!HAN.test(text) && !/(?<![\p{L}'’])\p{Ll}\p{L}{3}/u.test(text) ? 1 : 0) // Written Like This
      + (i ? 0 : 1) - (lengthOf(text) > 60 ? 1 : 0) - Math.min(above.length - i, 80) / 40
    if (score >= most) [best, most] = [text, score]
  })
  return best
}

// Where it's from. Not where one of the ingredients is sold.
const SHOP = /\/\/(?:[\w-]+\.)*(?:amzn\.\w+|amazon\.[\w.]+|shopee\.[\w.]+|shope\.ee|lazada\.[\w.]+|taobao\.com|tmall\.com|jd\.com)\b/i
const SOURCE = /\b(?:source|recipe|from|original|via|adapted)\b|来源|來源|原文|出处|出處|食谱|食譜|菜谱|菜譜|转自|轉自/i
function sourceIn(pasted: string): string {
  const lines = pasted.split('\n').filter((line) => linkIn(line) && !SHOP.test(line) && amountIn(withoutLinks(line)) !== 1)
  return linkIn(lines.find((line) => SOURCE.test(withoutLinks(line))) ?? lines[0] ?? '') ?? ''
}

// What the text is a recipe for, as far as it is one. A video's own times are
// left out of it, unless there's nothing else to say what to do.
export function pastedRecipe(pasted: string): ImportedRecipe | null {
  const text = pasted.slice(0, MAX_PASTED)
  const recipe = recipeIn(text, rowsIn(plain(text)))
  return recipe?.instructions.length ? recipe : recipeIn(text, rowsIn(plain(text), true)) ?? recipe
}

function recipeIn(pasted: string, rows: Row[]): ImportedRecipe | null {
  // A photo's lines are many too, but none of them is long.
  const page = rows.length > PAGE && rows.some((row) => lengthOf(row.text) > 110) ? readPage(rows) : null
  const { top, above = top, listed, items, steps, notes } = page ?? readRows(rows)
  if (items.length + steps.length < 2 && !(steps.length && lengthOf(steps[0]) > SENTENCE)) return null
  // Much told before the first heading, that isn't the ingredients themselves.
  const heading = rows.findIndex((row) => row.kind === 'ingredients')
  const isPage = page || (heading > 8 && !(listed.length && rows.indexOf(listed[0]) < heading))
  const name = (isPage && pageTitle(rows, above, items)) || titleIn(top, items) || /^([^:：]{2,30})[:：]/.exec(listed[0]?.text ?? '')?.[1]
  // Said over the ingredients, and to be done before the rest: 红豆提前一晚泡水.
  const early = isPage ? [] : top.slice(1).filter(({ text }) => !(name && text.includes(name)) && !praises(text) && !FACT.test(text) && (DOES.test(text.replace(WEAK, '')) || orders(text)))
  steps.unshift(...early.filter(({ text }) => lengthOf(text) <= SENTENCE).map(({ text }) => text))
  notes.unshift(...early.filter(({ text }) => lengthOf(text) > SENTENCE).map(({ text }) => text))
  const recipe = normalizeRecipe({ name, ...factsIn([...top, ...rows.filter((row) => row.kind), ...listed]), recipeIngredient: items, recipeInstructions: steps }, sourceIn(pasted))
  // Headings and numbers with nothing to them: Step 1, Step 2.
  if (!recipe.ingredients.length && !recipe.instructions.length) return null
  return { ...recipe, description: page ? '' : notes.join('\n').slice(0, MAX_TEXT), pasted: true }
}
