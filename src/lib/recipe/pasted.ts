import { MAX_PASTED, MAX_TEXT } from '@/lib/recipe/limits'
import { linkIn, LINKS } from '@/lib/recipe/link'
import { normalizeRecipe, stepsOn } from '@/lib/recipe/normalize'
import { isAmount, MEASURES, parseIngredientLine } from '@/lib/recipe/parse-ingredient'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { amountIn, factsIn, joined, kindOf, lengthOf, numberOn, type Kind } from '@/lib/recipe/written'

// A recipe somebody pasted: sent by a friend, copied from a post, from a chat
// with an AI, or from a photo of a page in a book. There's nothing in it but
// what it says, though next to none of it is about anything else.

const MAX_ROWS = 2000
const MAX_ROW = 5000

interface Row {
  text: string
  label: boolean // set apart from the others: a heading, all of it bold, or with a colon after it
  bullet: boolean
  gap: boolean // there's an empty line before it
  kind?: Kind // what it says comes next
  lists?: number // whether it's of the ingredients, once that's been looked at
  tells?: boolean // and of the steps
}

const EMOJI = String.raw`[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D\u20E3]`
const SENT = /^\[?\d{1,4}[./-]\d{1,2}(?:[./-]\d{2,4})?,?\s*(?:[上下]午|凌晨|早上|中午|晚上)?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?[^:：]{1,40}[:：]\s*/iu
const TAG = /(^|\s)#(?!\d{1,2}[\s.)])[\p{L}\d][^\s#]*#?/gu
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
  return kind && (numberOn(says)?.bare ?? true) && !(kind === 'ingredients' && DOES.test(rest) && itemsIn(rest, false).length < 2)
}

const sentences = (text: string) => text.split(/(?<=[。！!])(?=.)|(?<=[^\d.][.!])\s+(?=\p{Lu})/u)

function rowsIn(text: string): Row[] {
  const rows: Row[] = []
  let gap = false
  const add = (one: string, label: boolean, bullet: boolean) => {
    const text = one.replace(/\s+/g, ' ').trim()
    if (!text) return
    // "Combine all the", and on the next line "ingredients (except the sugar)".
    const last = rows.at(-1)
    const goesOn = last && !gap && !label && !bullet && !last.kind && /^\p{Ll}/u.test(text) && !ENDS.test(last.text) && lengthOf(last.text) > 28
    const ends = text.length <= 40 && (/[:：]$/.test(text) || /^how to /i.test(text) || (/ (?:instructions|directions)$/i.test(text) && !DOES.test(text)))
    rows.push({ text, label: label || ends, bullet, gap, kind: goesOn ? undefined : kindOf(text, label || ends ? 7 : 0) })
    gap = false
  }
  const lines = text.split('\n').slice(0, MAX_ROWS)
  lines.forEach((line, i) => {
    let text = line.slice(0, MAX_ROW).trim().replace(SENT, '').replace(TAG, '$1')
    const linked = text
    text = text.replace(LINKS, '')
    // An empty line, one that's only drawn across, or only says where a link
    // leads, or when something is in a video.
    if (!/[\p{L}\d]/u.test(text) || (text !== linked && lengthOf(text) < 40) || /^\W*\d{1,2}:\d\d(?::\d\d)?\b/.test(text)) {
      gap = true
      return
    }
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
    if (says && (inside || startsPart(says, rest))) {
      add(says, true, false)
      text = rest
      if (!rest) return
    }
    // All of it in one: 姜葱炒蟹：蟹2只，姜10片。蟹斩件，拍上生粉炸一下。
    const all = sentences(text)
    const each = all.length > 1 && !DOES.test(all[0]) && itemsIn(all[0], false).length > 1 ? all : stepsOn(text)
    each.forEach((one) => add(one, heading || (bold && !isBullet), isBullet))
  })
  return rows
}

// How many it's for, how long it takes, how hard it is.
const FACT = /^for \d{1,2}(?: people| persons?)?$|^(?:serves|servings?|makes|yields?|prep(?:aration)?|cook(?:ing)?|bak(?:e|ing)|total|ready in|time|difficulty|level|calories|kcal|untuk|hidangan|masa|份量|份数|份數|分量|人数|人數|准备时间|準備時間|(?:烹饪|烹飪|烹调|烹調|料理|制作|製作|烘烤|总|總)?(?:时间|時間)|难度|難度|口味|工艺|工藝|耗时|耗時)\s*(?:time)?\s*(?:[:：]|\d|for\b|about\b)|^(?:约|約)?\s*\d+\s*(?:[-–~]\s*\d+\s*)?(?:人份|人分|servings?\b|portions?\b|people\b|pax\b|persons?\b|orang\b)/iu

// What a step says to do. Chinese has it anywhere in the line, as a word that's
// not in the name of a food; other languages at the start of it.
const DOES = new RegExp([
  String.raw`切(?:[成块塊片丝絲丁段碎末好开開薄]|[，,。]|$)|撕|洗[净淨干乾]|去[皮骨籽核壳殼蒂]|打[散匀勻发發]|拌[匀勻入好]|[搅攪]|翻[炒拌面]|炒[匀勻香熟至到软軟散出干乾一]|爆香|煸|[煎炸][至到成熟香]|[煮熬炖燉焖燜][至到开開沸熟软軟成烂爛约約\d]|[蒸烤][至到熟约約\d]|烧[开開热熱]|燒[开開热熱]|热[锅鍋油]|熱[锅鍋油]|[起下出冷]锅|[起下出冷]鍋|装盘|裝盤|[倒放加]入|放[油盐鹽糖水]|[下倒]油|加[盐鹽水糖油点點上]|焯|汆|过[筛篩水]|過[筛篩水]|盖[上好]|蓋[上好]|腌[制製\d]|醃[制製\d]|泡[水软軟发發]|[沥瀝][干乾]|捞|撈|盛[出起]|关火|關火|[大中小]火|收汁|勾芡|撒[上些]|淋[上入]|[浇澆]|[铺鋪][上在]|放[凉涼]|冷[藏冻凍却卻]|[预預][热熱]|即可|搞定|[备備]用|分[钟鐘]|小[时時]|一下|就(?:可以|好|行)|(?:^|[，,])(?:先|再|然后|然後|接着|最后|最後|首先|之后|之後|另起|等|把|将|將|用(?!料)|继续|直到)`,
  String.raw`^\W*(?:then|now|next|first(?:ly)?|finally|meanwhile|lastly|once|when|while|after|until|in an? |into |using |with an? |(?:very |quickly |gently |slowly |carefully )*(?:add|allow|arrange|assembl(?:e|ing)|bake|beat|begin|blend|blitz|boil|bring|brown the|brush|check|chill|chop|coat|combine|continue|cook|cool|cover|crack|crush|cut|decorate|deep-?fry|deglaze|dice|dip|dissolve|divide|do not|don['’]t|drain|drizzle|drop|dust|fill|flip|fluff|fold|form|freeze|fry|garnish|gather|get|gradually|grate|grease|grill|heat|keep|knead|ladle|lay|layer|leave|let|lift|line|lower|mak(?:e|ing)|marinate|mash|measure|melt|microwave|mix|open|pan-?(?:fry|roast|sear)|pat|peel|place|poach|pop|pour|pre-?heat|prepar(?:e|ing)|press|prick|process|pulse|push|put|reduce|refrigerate|remove|repeat|reserve|rest|return|rinse|roll|rub the|sauté|saute|scatter|scoop|scramble|scrape|sear|season|separate|serve|set|shake|shape|shred|sieve|sift|simmer|skim|slice|soak|soften|spoon|spray|spread the|sprinkle|squeeze|start|steam|stir(?:-?fry)?|store|strain|stretch|stuff|sweat|swirl|take|taste|tear|thicken|thread|tip|top with|toss|transfer|trim|turn|unroll|use|wait|warm|wash|whip|whisk|whizz|wipe|wrap))(?!\p{L}| of\b)`,
  String.raw`^\W*(?:mula|kemudian|akhir|setelah|apabila|goreng|tumis|masuk|masukkan|kacau|gaul|potong|hiris|rebus|kukus|bakar|panaskan|campur|campurkan|tambah|tambahkan|hidangkan|angkat|toskan|ketepikan|perap|perapkan|cincang|kisar|tuang|tuangkan|letak|letakkan|biarkan|basuh|rendam|uli|canai|ratakan|sejukkan|tutup|kecilkan|sapu|tabur|taburkan|didihkan|bersihkan|sediakan|pukul|ayak|adun)\b`,
].join('|'), 'iu')

const ENDS = /[.。!！?？;；…]["'”’」』)）]*$/
const NAME = 24 // letters of a name that's no more than that: eight Chinese ones
const SENTENCE = 60 // or of what's surely more than one

// The amounts and what they're of, where one line has them all: 鸡蛋2个、盐少许,
// 土豆2个 蒜3瓣, or 2 eggs, 50 g sugar.
const BETWEEN = /\s*(?:[、；;，]|,(?!\d{3}))\s*(?![^(（]*[)）])/u
const HAN = /\p{Script=Han}/u
const NOTE = /^(?:[(（]|(?:(?:finely|roughly|thinly|freshly|coarsely|lightly|well)\s+)?\p{L}+(?:ed|en)\b|to (?:taste|serve)\b|optional|(?:or|and|plus|for|at|cut|about|if|in|such)\b)/iu

// What some of them are for, when it comes before them: 酱汁：生抽2勺、蚝油1勺. In
// 鸡蛋：3个 it's what there's an amount of.
const PURPOSE = /^(?:(?:for|to) .*|.*(?:sauce|dressing|marinade|filling|topping|garnish|optional|seasoning|spices|gravy|batter|dough|crust)\w*)$/i

function itemsIn(text: string, listed = true, whole = true): string[] {
  const [, what, of] = (whole && /^([^:：\d]{1,20})[:：]\s*(\S.*)$/u.exec(text)) || []
  if (of) {
    const items = itemsIn(of, listed, false)
    if (items.length > 1 || (amountIn(of) && (HAN.test(of) ? !/^\d/.test(of) : PURPOSE.test(what)))) return items
  }
  const all = text
  const items: string[] = []
  // English has it first, and "one juiced" isn't one.
  const has = (part: string) => (HAN.test(part) || /^\W*[\d¼-¾⅐-⅞]/.test(part)) && amountIn(part) > 0
  const add = (part: string, between: string) => {
    const last = items.at(-1)
    // Two cloves are an ingredient as well.
    if (last && ((isAmount(part) && !(amountIn(last) && /cloves?$/i.test(part))) || NOTE.test(part) || (HAN.test(part) && DOES.test(part) && !has(part)))) items[items.length - 1] = last + between + part
    else items.push(part)
  }
  for (const part of all.replace(/[.。]$/, '').split(BETWEEN).filter(Boolean)) {
    const words = part.split(/ (?![^(（]*[)）])/)
    // With spaces in between, only where there's an amount to nearly each.
    const spaced = HAN.test(part) && (words.filter(has).length > 1 || (listed && words.length > 2 && words.every((word) => /^\p{Script=Han}{1,6}$/u.test(word) && !DOES.test(word))))
    if (spaced) words.forEach((word, i) => add(word, i ? ' ' : '，'))
    else add(part, HAN.test(part) ? '，' : ', ')
  }
  const amounts = items.filter(has).length
  if (items.length < 2 || (amounts < Math.max(2, items.length / 2) && !(listed && /[、；]/.test(all)))) return [all]
  // 盐、糖各1茶匙 is that much of each.
  for (let i = items.length - 1; i >= 0; i--) {
    const [, name, each] = /^(.+?)\s*各\s*(.+)$/u.exec(items[i]) ?? []
    if (!each || !isAmount(each)) continue
    items[i] = `${name} ${each}`
    for (let j = i - 1; j >= 0 && !amountIn(items[j]); j--) items[j] += ` ${each}`
  }
  return items
}

// Whether a number that a line starts with is a step's: 1. Mix, 1 Blend the
// spices, 2 排骨焯水. Not 1 onion, chopped, nor 2 大勺生抽，搅匀.
const MEASURED = new RegExp(`^${MEASURES}`, 'u')
function isStep(text: string): boolean {
  const on = numberOn(text)
  if (!on) return false
  if (!on.bare) return on.number === 1 && !amountIn(on.rest)
  const rest = on.rest.replace(/^把/, '') // 把鸡蛋打散, though 1把 is a handful as well
  return /^(?:\p{Lu}|\p{Script=Han})/u.test(rest) && DOES.test(rest) && !MEASURED.test(rest) && !parseIngredientLine(text).unit
}

// Whether a line is of the ingredients, with nothing to say so but its looks:
// 2 where it has more than one of them.
const lists = (row: Row): number => (row.lists ??= howMany(row.text))
function howMany(text: string): number {
  if (text.length > 300 || FACT.test(text) || isStep(text)) return 0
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
  if (lists(row)) return false
  return DOES.test(text) || lengthOf(text) > 90 || (ENDS.test(text) && lengthOf(text) > NAME)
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

// With what's under it: 2. Cook the chicken / - Heat the oil / - Fry it.
function withPoint(step: string, point: string, first: boolean): string {
  if (ENDS.test(step) || /[:：]$/.test(step)) return join(step, point)
  return HAN.test(step) ? `${step}${first ? '：' : '。'}${point}` : `${step}${first ? ':' : '.'} ${point}`
}

function stepsFrom(told: Row[]): { steps: string[]; rest: Row[] } {
  // Without what's only said to end the message, though not the end of a sentence.
  const last = told.findLastIndex(({ text, gap }, i) => !BYE.test(text) || DOES.test(text) || lengthOf(text) > SENTENCE || !(gap || !i || ENDS.test(told[i - 1].text)))
  const rows = told.slice(0, last + 1)
  // Copied from a photo, a text has its lines the way they're printed: none is
  // very long, and most go on in the next, whose first word had no room.
  const stops = rows.some((row) => /[。！]|[.!](?:\s+\p{Lu}|$)/u.test(row.text))
  const widest = Math.max(0, ...rows.map((row) => lengthOf(row.text)))
  const full = (a: Row, b: Row) => lengthOf(a.text) + lengthOf(/^(?:\p{Script=Han}|\S+)/u.exec(b.text)![0]) >= widest * 0.8
  const wide = rows.filter((row, i) => i > 0 && full(rows[i - 1], row)).length
  const printed = stops && widest < 110 && wide > 1 && wide >= (rows.length - 1) * 0.6
  const broken = (a: Row, b: Row) => (printed || (stops && lengthOf(a.text) > 28 && /^\p{Ll}/u.test(b.text)))
    && !b.gap && !b.bullet && !b.label && !ENDS.test(a.text) && full(a, b)
  const numbers = numbered(rows, full)
  const bullets = rows.filter((row) => row.bullet && !numbers.has(row)).length > 1
  const steps: string[] = []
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
      if (count === numbers.size && row.gap && steps.at(-1)) rest.push(row)
      else if (rest.length) rest.push(row)
      else if (row.bullet && steps.at(-1)) steps[steps.length - 1] = withPoint(steps.at(-1)!, row.text, numbers.has(before))
      else if (row.text.length > 12 || ENDS.test(row.text) || !ENDS.test(steps.at(-1)!)) steps[steps.length - 1] = steps.at(-1) ? join(steps.at(-1)!, row.text) : row.text
    } else if (numbers.size && !DOES.test(row.text) && lengthOf(row.text) <= 40) return
    else if (before && steps.length && ((bullets && !row.bullet && !row.gap) || broken(before, row))) steps[steps.length - 1] = join(steps.at(-1)!, row.text)
    else steps.push(row.text)
  })
  // All in one, they're told apart by their sentences.
  return { steps: steps.length === 1 ? sentences(steps[0]) : steps, rest }
}

// What some of the ingredients are for, on a line over them: For the sauce,
// SPICE PASTE, or 蛋白霜 with an empty line before it.
const USE = /^(?:for the|to make) [^\d:]{2,40}$/i
const PART = /(?:topping|filling|marinade|dressing|batter|dough|crust|glaze|frosting|icing|base|crumble|streusel|seasoning|garnish|gravy|coating|spice paste)s?$|(?:糊|霜|皮|馅|餡|底|部分|面团|麵團|液|层|層|装饰|裝飾)$/iu
const SHOUTS = /^[^\p{Ll}\p{Script=Han}]*\p{Lu}{3}[^\p{Ll}\p{Script=Han}]*$/u

function itemsFrom(listed: Row[]): string[] {
  const rows: Row[] = []
  for (const row of listed) {
    const last = rows.at(-1)
    // Printed, a long one goes on in the next line.
    const goesOn = last && !last.label && !row.gap && !row.bullet && !row.label && !amountIn(row.text)
      && (/^[(（]/.test(row.text) || (/^\p{Ll}/u.test(row.text) && /(?:,|\b(?:and|or|with|of|into|in|to|for|the|an?|as|at|plus|about|from))$/i.test(last.text)))
    if (goesOn) rows[rows.length - 1] = { ...last, text: join(last.text, row.text), lists: undefined }
    else rows.push(row)
  }
  const over = (row: Row, i: number) => !amountIn(row.text) && rows[i + 1] && !rows[i + 1].gap && lists(rows[i + 1]) > 0
  const parts = rows.filter((row, i) => over(row, i) && ((row.gap && i > 0 && PART.test(row.text)) || (SHOUTS.test(row.text) && !SHOUTS.test(rows[i + 1].text))))
  // The first of them is under the title, with or without an empty line.
  if (parts.length && over(rows[0], 0) && PART.test(rows[0].text)) parts.push(rows[0])
  return sideBySide(rows.filter((row) => !row.label && !parts.includes(row) && !FACT.test(row.text) && !USE.test(row.text)).flatMap((row) => itemsIn(row.text)))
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
    if (FACT.test(row.text)) return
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

const KEPT = /tips?|notes?|贴士|貼士|窍门|竅門|撇步|提示|秘诀|秘訣|心得|注意|备注|備註|petua|nota/i
const BYE = /[?？]$|^(?:enjoy|bon app|selamat|开吃|開吃|开动|開動|happy|thanks?|thank you|谢谢|謝謝|follow|love|hope|let me|if you|would|姐妹|宝子|快去|赶紧|点赞|點讚|关注|關注|收藏|觉得|覺得|喜欢|喜歡|分享|转发|轉發)/iu

interface Found {
  top: Row[] // what's said before it
  above?: Row[] // and all of the page that's over it
  listed: Row[]
  items: string[]
  steps: string[]
  notes: string[]
}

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
  // The steps start here: it tells what to do, and has no more of the ingredients
  // right after it; or all that comes before what tells is a line on its own.
  const startsSteps = (i: number) => {
    if (tells(rows[i])) return numberOn(rows[i].text) || rows[i + 1]?.gap || !rows[i + 1] || lists(rows[i + 1]) !== 1
    const one = rows[i].gap && !block(i).some(lists) && rows.slice(i, i + 20).find((row) => lists(row) || tells(row))
    return one && !lists(one)
  }
  let state: Kind | 'top' = 'top', before: Kind | 'top' = 'top', from = 0, keep = false, quiet = 0
  for (const [i, row] of rows.entries()) {
    // 番茄炒蛋的做法, before its ingredients, is its name.
    if (row.kind && !(row.kind === 'method' && state === 'top' && next[i] === 'ingredients')) {
      // What's said before it starts, "Print", "Pin", isn't the end of it.
      if (row.kind === 'after' && state === 'top') continue
      if (isPage && told.length > 1 && row.kind !== 'method') break
      if (state !== 'after') before = state
      state = row.kind
      from = i
      keep = state === 'after' && !notes.length && KEPT.test(row.text)
      continue
    }
    // Nor is a note before any of the steps.
    if (state === 'after' && !told.length && row.gap && i > from + 1 && next[i] !== 'method') state = before
    if (state === 'top' && next[i] !== 'ingredients') {
      // More than one: not a title with a number in it.
      if (lists(row) && block(i).reduce((sum, one) => sum + lists(one), 0) > (next[i] === 'method' ? 0.5 : 1)) {
        state = 'ingredients'
        // With those before them that have no amount, under the title.
        const start = top.findLastIndex((one) => one.gap)
        if (start > 0 && !row.gap && !top.slice(start).some((one) => one.label || FACT.test(one.text) || ENDS.test(one.text))) listed.push(...top.splice(start))
      } else if (i && next[i] !== 'method' && numberOn(row.text)?.number === 1 && tells(row)) state = 'method'
    } else if (state === 'ingredients' && next[i] !== 'method' && startsSteps(i)) state = 'method'
    if (state === 'after') {
      if (keep && (!row.gap || !notes.length || row.bullet)) notes.push(row)
      else keep = false
    } else ({ top, ingredients: listed, method: told })[state].push(row)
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
    const start = top.findIndex(tells)
    if (start >= 0 && top.filter(tells).length > 1) told.push(...top.splice(Math.max(start, 1)))
    else if (start >= 0 && lengthOf(top[start].text) > SENTENCE && DOES.test(top[start].text) && !linkIn(top[start].text)) told.push(...top.splice(start))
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
    if (lengthOf(text) > 100 || /[.!?:,。！？：，]$|^\W*\d|\d$|^(?:step|by|jump|skip|photo|print|pin|save|rate)\b/i.test(text)) return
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

// What the text is a recipe for, as far as it is one.
export function pastedRecipe(pasted: string): ImportedRecipe | null {
  const rows = rowsIn(plain(pasted.slice(0, MAX_PASTED)))
  // A photo's lines are many too, but none of them is long.
  const page = rows.length > PAGE && rows.some((row) => lengthOf(row.text) > 110) ? readPage(rows) : null
  const { top, above = top, listed, items, steps, notes } = page ?? readRows(rows)
  if (items.length + steps.length < 2 && !(steps.length && lengthOf(steps[0]) > SENTENCE)) return null
  const isPage = page || rows.findIndex((row) => row.kind === 'ingredients') > 8
  const name = (isPage && pageTitle(rows, above, items)) || titleIn(top, items) || /^([^:：]{2,30})[:：]/.exec(listed[0]?.text ?? '')?.[1]
  const recipe = normalizeRecipe({ name, ...factsIn([...top, ...rows.filter((row) => row.kind), ...listed]), recipeIngredient: items, recipeInstructions: steps }, linkIn(pasted) ?? '')
  // Headings and numbers with nothing to them: Step 1, Step 2.
  if (!recipe.ingredients.length && !recipe.instructions.length) return null
  return { ...recipe, description: page ? '' : notes.join('\n').slice(0, MAX_TEXT), pasted: true }
}
