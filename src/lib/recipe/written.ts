import { read, STARTS_LINE } from '@/lib/recipe/html'
import type { JsonLdNode } from '@/lib/recipe/json-ld'
import { stepsOn } from '@/lib/recipe/normalize'
import { isAmount, MEASURES, parseIngredientLine } from '@/lib/recipe/parse-ingredient'
import { DOES, ORDER } from '@/lib/recipe/told'

// A recipe that's only written out on its page, with nothing in the page's code
// to say what's what. It's found as a reader would: by its headings, and by how
// its lines look.

export type Kind = 'ingredients' | 'method' | 'after'

export interface Line {
  text: string
  heading: number // 1 to 6 for <h1> to <h6>, 7 for a line all in bold, 0 for any other
  list: number // which list it's an item of, or 0
  numbered: boolean // by its list
  kind?: Kind // what it says comes next
  amount: number // how much it looks like an ingredient: 1 with an amount and a unit, ½ with only a number
  step?: boolean // one of a numbered run
  titled?: boolean // and what's under its title
}

const MAX_LINES = 10_000
const MAX_LINE = 5_000
const MAX_PART = 300 // lines of ingredients, or of steps
const MAX_PARTS = 50 // that may be the ingredients
const MAX_HEADING = 100
const MAX_ROW = 200 // of the ingredients

// Headings of what only goes with the main ones, which come before it.
export const SECOND = /[调調腌醃辅輔配酱醬]料|[酱醬汁]|其[他它]|\b(?:other|sauce|marinade|dressing|topping|filling|frosting|icing|salsa|gravy|seasoning|spice)/i

// What a line says comes next. The whole line, so not a sentence with the word in it.
const says = (...words: string[]) => new RegExp(String.raw`^[^\p{L}\d]*(?:${words.join('|')})[^\p{L}\d]*$`, 'iu')
const MORE = String.raw`(?:\s*[(（:：/].*|\s*\p{Script=Han}.*|\s+(?:for|you|we|needed|required|list|used)\b.*)?`
const HAN_MORE = String.raw`(?:\s*[(（:：/a-z].*)?`

const INGREDIENTS = says(
  `(?:(?:the|for|main|all|recipe|your|other|dry|wet|cake|dough|batter|crust|filling|topping|frosting|icing|sauce|salsa|dressing|marinade|soup|broth|gravy|spice)\\s+)*ingredients?(?:\\s+[a-d\\d])?${MORE}`, `(?:what |things )?you(?:['’]ll| will)? need${MORE}`,
  String.raw`\p{Script=Han}{0,8}(?:食材|材料|用料|配料|原料|主料|辅料|輔料|调料|調料|调味料|調味料|腌料|醃料|酱料|醬料)(?:清单|清單|准备|準備|表|明细)?${HAN_MORE}`,
  `(?:bahan(?:\\s*[-–]?\\s*bahan)?|ramuan)(?:\\s.{0,40})?${MORE}`,
  `zutaten(?:\\s+(?:für|\\d).{0,40})?${MORE}`, // not Zutaten vermischen
  `(?:ingrédients|ingredientes|ingredienti|ingrediënten|ingredienser|składniki|hozzávalók|ингредиенты|재료|ส่วนผสม|nguyên liệu)(?:\\s.{0,40})?${MORE}`,
)
const METHOD = says(
  `(?:(?:the|recipe|cooking|preparation|baking|step[- ]by[- ]step)\\s+)*(?:methods?|directions?|instructions?|preparations?|procedures?|steps?|step[- ]by[- ]step)${MORE}`,
  String.raw`(?:.{0,30}的)?(?:\p{Script=Han}{0,4}(?:做法|作法|步骤|步驟|方法|过程|過程)|制作|製作|[开開]始(?:做|制作|製作|烹[饪飪调調]|[动動]手))(?:步骤|步驟)?${HAN_MORE}`,
  `(?:cara(?:\\s*[-–]?\\s*cara)?|langkah(?:\\s*[-–]?\\s*langkah)?|kaedah)(?:\\s.{0,40})?${MORE}`,
  `(?:zubereitung|préparation|preparación|elaboración|modo de prepar(?:o|ação)|preparazione|procedimento|bereiding(?:swijze)?|fremgangsmåde|gör så här|przygotowanie|elkészítés|приготовление|作り方|만드는 (?:법|방법)|วิธีทำ|cách làm)${MORE}`,
)
const AFTER = says(
  `(?:(?:the|recipe|chef['’]?s?|cook['’]?s?|kitchen|helpful|storage|serving|top|pro|my|our|quick)\\s+)*(?:notes?|tips?|tips (?:and|&) tricks|equipment|video|comments?|reviews?|faqs?|timestamps?|chapters)`,
  '\\d+ (?:comments?|replies|responses|thoughts)\\b.{0,80}', 'no comments\\b.{0,20}', '(?:leave|post|write|add) a (?:comment|reply|review)\\b.{0,30}',
  "(?:did you (?:make|try)|you (?:may|might) also (?:like|love|enjoy|want|be interested)|nutrition(?:al)?(?! yeast)|related|subscribe|sign up|follow (?:us|me)|about (?:me|us|the author)|(?:filed|posted|published) (?:under|in|by|on)|(?:share|print|rate|pin) (?:this|it|on|recipe)|save (?:(?:this|the) )?recipe|save (?:this|it) (?:on|to) )\\b.{0,80}",
  'share|print|labels?(?:\\s*[:：].*)?',
  String.raw`\p{Script=Han}{0,4}(?:小?贴士|小?貼士|小?窍门|小?竅門|小?撇步|小?提示|秘诀|秘訣|心得|注意事项|注意事項|备注|備註|营养成分|營養成分|评论|評論|留言|分享|标签|標籤|相关食谱|相關食譜|推荐|推薦)(?:\s*[:：(（].*)?`,
  '(?:nota|petua|komen)(?:\\s*[:：].*)?',
)
// And what only a heading does. Not ½ cup soy milk (see notes), nor all of a step:
// To freeze, let it cool, wrap it well and freeze it for up to three months.
const HEADINGS: [Kind, RegExp][] = [
  ['ingredients', /^(?!.*\b(?:add|arrange|assemble|blend|bring|chop|combin(?:e|ing)|cook|cut|divide|fold|gather|get|heat|layer|make|marinate|measure|mix(?:ing)?|place|pour|prep(?:are|aring)?|process|pulse|put|season|sift|stir|toss|wash|weigh|whisk)\b).*\bingredients?[^\p{L}\d]*$/iu],
  ['method', /^[^\p{L}\d]*(?:how to|to|let['’]s|how i) (?:make|cook|prepare|bake|assemble)\b|^[^(（]*\b(?:method|directions|instructions)[^\p{L}\d]*$/iu],
  ['after', /^[^\p{L}\d]*(?:[^(（]*\b(?:tips|notes|variations?|substitutions?|storage)|how to serve\b.*|(?:how )?to (?:store|freeze|reheat)\b.*|(?:what|why|can|is|are|more|frequently)\b.*)[^\p{L}\d]*$/iu],
]
const STARTS_WITH_NUMBER = /^[^\p{L}\d]*[\d¼-¾⅐-⅞]/u
// 水开下调料, 准备好所有材料 and 重复以上步骤 have the words of one as well.
const TOLD = /^[^\p{L}\d]*(?:.*[开開后後再先])?(?:放|加(?!工)|倒|下|撒|淋[上入]|混合|洗|切|处理|處理|把|将|將|搅|攪|爆|煸|焯|重[复複]|同[样樣]|用(?:同|以上|上述|相同)|按照?|依照|照[着著]|剩)|(?:[好匀勻净淨]|[炒煮拌腌醃炖燉蒸煎炸烫燙泡熬][香熟透]?)(?:所有|全部|以上|上述)?(?:食材|材料|配料|调料|調料|酱料|醬料)|(?:同样|同樣|以上|上述|相同)的?(?:步骤|步驟|方法|做法|过程|過程)/u

// The number a heading has: 一、食材, （二）做法, 2. Method. Not a step's: 1. 准备食材.
const COUNTED = /^[^\p{L}\d]*(?:第?[一二三四五六七八九十]\s*(?:部分|步)?\s*[、.．)）:：]\s*(?:准备|準備)?|\d\s*[、.．)）:：]\s*)(?=(?:所需|主要)?(?:食材|材料|用料|配料|原料|主料|调料|調料)|(?:制作|製作|烹饪|烹飪|烹调|烹調|具体|具體)?(?:做法|作法|步骤|步驟|方法|过程|過程)|.{0,2}(?:贴士|貼士|提示|窍门|竅門)|(?:the )?(?:ingredients|method|directions|instructions|preparation|steps|notes|tips)\b)/iu
export const isCounted = (heading: string) => COUNTED.test(heading)
export function kindOf(line: string, heading: number): Kind | undefined {
  if (line.length > MAX_HEADING) return undefined
  const text = line.replace(COUNTED, '')
  // 火锅调料：1包 is one of them.
  const of = /^[^:：]*[:：]\s*(.*)$/.exec(text)?.[1]
  if ((of && /[^\d\s]/.test(of) && isAmount(of)) || TOLD.test(text)) return undefined
  // Instructions for frying them are here. See the notes for baking.
  const sentence = lengthOf(text) > 40 && /[.。;；]$/.test(text)
  if (!sentence && INGREDIENTS.test(text)) return 'ingredients'
  if (!sentence && METHOD.test(text)) return 'method'
  if (AFTER.test(text)) return 'after'
  return heading && !sentence && !STARTS_WITH_NUMBER.test(text) ? HEADINGS.find(([, words]) => words.test(text))?.[0] : undefined
}

// Parts of a page that are never part of a recipe.
const LEFT_OUT = new Set('button footer iframe nav noscript object script select style svg template textarea video'.split(' '))

const MEASURED = new RegExp(String.raw`[\d半一二两兩三四五六七八九十]\s*(?:${MEASURES})|^\d.{0,6}\b(?:inci|large|medium|small|packs?|packets?|cans?|tins?|jars?|bunch(?:es)?|sprigs?|stalks?|heads?|sticks?|handfuls?|knobs?|fillets?)\b`, 'iu')

export function amountIn(text: string): number {
  if (text.length > MAX_ROW || text.endsWith('。')) return 0
  if (isAmount(text)) return /\p{L}/u.test(text) ? 1 : 0
  const { quantity, unit } = parseIngredientLine(text)
  return unit || (lengthOf(text) < 60 && MEASURED.test(text)) ? 1 : quantity ? 0.5 : 0
}

const HAN = /\p{Script=Han}/gu // a word each
export const lengthOf = (text: string) => text.length + 2 * (text.match(HAN)?.length ?? 0)

export function lineOf(text: string, heading: number, list: number, numbered: boolean): Line {
  const kind = list ? undefined : kindOf(text, heading)
  return { text, heading, list, numbered, kind, amount: kind ? 0 : amountIn(text) }
}

function linesIn(html: string): Line[] {
  const lines: Line[] = []
  let text = '', heading = 0, item = false, lists = 0, numbered = false
  let bold = 0, light = false // how many tags are open for bold, and whether some of the line isn't
  let out: string | null = null, deep = 0 // the part being left out, and how many of its kind are open
  let apart = false
  const end = () => {
    if (lines.length >= MAX_LINES) text = ''
    const cells = text.slice(0, 2 * MAX_LINE).split('\t').map((cell) => cell.replace(/\s+/g, ' ').trim()).filter(Boolean)
    // A row of a table is one line, or, where each of its cells is an ingredient, one each.
    let texts = cells.length > 1 && cells.every((cell) => amountIn(cell) && !isAmount(cell)) ? cells : [cells.join(' ')]
    // "材料：鸡蛋2个、面粉200克" is a heading with what's under it.
    const [, says, rest] = /^([^:：]{1,40}[:：])\s*(.*\p{L}.*)$/u.exec(texts[0]) ?? []
    if (rest && !item && kindOf(says, 0)) texts = [says, rest]
    for (const one of texts.flatMap(stepsOn)) if (one) lines.push(lineOf(one.slice(0, MAX_LINE), heading || (light ? 0 : 7), item ? lists : 0, item && numbered))
    text = ''
    light = false
  }
  read(html, {
    open(tag) {
      if (out) {
        if (tag === out) deep++
      } else if (LEFT_OUT.has(tag)) {
        out = tag
        deep = 1
      } else if (tag === 'li' || tag === 'ul' || tag === 'ol' || (!item && STARTS_LINE.test(tag))) {
        end()
        item = tag === 'li'
        if (tag === 'ul' || tag === 'ol') {
          lists++
          numbered = tag === 'ol'
        }
        heading = Number(/^h([1-6])$/.exec(tag)?.[1] ?? 0)
      } else if (tag === 'b' || tag === 'strong') bold++
      else if (tag === 'td' || tag === 'th') text += '\t'
      else if (STARTS_LINE.test(tag) || (apart && tag === 'span')) text += ' '
      apart = false
    },
    text(more) {
      if (out) return
      text += more.replace(/\s+/g, ' ')
      if (!bold && /[\p{L}\d]/u.test(more)) light = true
      apart = false
    },
    close(tag) {
      if (out) {
        if (tag === out && --deep === 0) out = null
      } else if (tag === 'li' || tag === 'ul' || tag === 'ol' || (!item && STARTS_LINE.test(tag))) {
        end()
        item = false
        heading = 0
      } else if (tag === 'b' || tag === 'strong') bold = Math.max(0, bold - 1)
      apart = tag === 'span'
    },
  })
  end()
  return lines
}

// The number a step starts with, what sets it apart, and what's after it: "1.
// Mix", "1 Mix", "Step 1: Mix", "第一步 拌匀", or a line that's only the number.
const NUMBERED = /^[^\p{L}\d①-⑳]*((?:step|langkah|[ée]tape|schritt|paso|passo|stap|步[骤驟])\s*|第\s*)?(\d{1,2}|[①-⑳]|[一二三四五六七八九十])(?!\d|[.,/]\d|[%°])\s*(步?\s*[-–.)）、．:：]*)\s*(.*)$/iu
const HAN_NUMBERS = '一二三四五六七八九十'

// How far into the numbering a line is: 2 and "Mix" for "2. Mix". It's bare
// without so much as a full stop after it, when it may as well be an amount.
export function numberOn(text: string): { number: number; bare: boolean; rest: string } | null {
  const [, word = '', digits, mark, rest] = NUMBERED.exec(text) ?? []
  if (!digits) return null
  const circled = digits >= '①' && digits <= '⑳'
  const number = HAN_NUMBERS.indexOf(digits) + 1 || (circled ? digits.charCodeAt(0) - '①'.charCodeAt(0) + 1 : Number(digits))
  return { number, bare: !word && !mark && !circled && rest !== '', rest }
}

const isHeading = (line: Line) => line.heading > 0 && line.heading < 7
const tells = (line?: Line): boolean => {
  const text = line && !line.kind && line.amount < 1 && lengthOf(line.text) > 10 && (numberOn(line.text)?.rest || line.text)
  return Boolean(text && (DOES.test(text) || ORDER.test(text)))
}
// 2 eggs, and not 2 Peel the garlic.
const isItem = (line: Line) => line.amount === 1 || (line.amount > 0 && lengthOf(line.text) < 60 && !/[.。!！]$/.test(line.text) && !tells(line))
const MAX_TITLE = 60
const MAX_TITLES = 50 // of one recipe: on a page made to be slow each line is one
const PREP = /^[^\p{L}\d]*(?:[备備]料|[准準][备備]|[处處]理|[腌醃]|prep)/iu

// Marks the steps that have titles, with what to do under each of them: Step 1:
// Prep the vegetables, 第二步：下锅炒, or without a number right after the
// ingredients. They aren't headings of the page's other parts.
export function titledSteps(all: Line[]): Line[] {
  // 准备食材 over what to do with them, after the list, isn't another list.
  const listed = all.findIndex((line) => line.amount)
  const isAnother = (line: Line, i: number) => line.kind !== 'ingredients' || listed < 0 || listed > i || !tells(all[i + 1]) || all.slice(i + 1, i + 4).some((one) => one.amount)
  const lines = all.map((line, i) => (isAnother(line, i) ? line : { ...line, kind: undefined }))
  const titleOf = (line: Line) => (numberOn(line.text)?.rest ?? line.text).replace(/^(?:of|\/) ?\d+$/, '') // Step 1 of 8
  const isTitle = (line: Line) => !line.list && !line.step && lengthOf(line.text) <= MAX_TITLE && !line.amount && (line.heading > 0 || !/[.。!！;；,，]$/.test(line.text))
  // What's under one, up to the next.
  const under = (from: number, to: number) => {
    const part = lines.slice(from + 1, to)
    const end = part.findIndex((line) => line.kind || isHeading(line) || line.step)
    return end < 0 ? part : part.slice(0, end)
  }
  // Right after the ingredients, and not after the heading of the method.
  const isFirst = (i: number) => Boolean(lines[i].heading && !lines[i].kind && (lines[i - 1]?.amount || (lines[i - 1]?.list && !tells(lines[i - 1])))
    && lines.slice(Math.max(0, i - 40), i).findLast((line) => line.kind || line.amount)?.kind !== 'method')
  const spent = new Set<Line>()
  for (let i = 0; i < lines.length; i++) {
    if (!isTitle(lines[i]) || spent.has(lines[i])) continue
    const numbered = numberOn(lines[i].text)
    if (numbered ? numbered.number !== 1 || ((numbered.bare || !numbered.rest) && !lines[i].heading) : !isFirst(i)) continue
    const run = [i]
    for (let j = i + 1; j < lines.length && j - run.at(-1)! < 30 && run.length < MAX_TITLES; j++) {
      const line = lines[j]
      if (line.heading === lines[i].heading && isTitle(line) && (numbered ? numberOn(line.text)?.number === run.length + 1 : !line.kind || line.kind === 'method')) run.push(j)
      else if (line.kind || (isHeading(line) && line.heading <= lines[i].heading)) break
    }
    // 备料, 开始制作: but what's under a heading of the method alone has steps of its own.
    if (!numbered && lines[run.at(-1)!].kind === 'method' && !PREP.test(lines[i].text)) run.pop()
    // The last ends with the next heading, or where it has as much as the others
    // and what's next isn't what to do.
    const most = Math.max(...run.slice(1).map((at, n) => at - run[n] - 1))
    const parts = run.map((at, n) => {
      const part = under(at, run[n + 1] ?? at + 9)
      const end = n < run.length - 1 ? -1 : part.findIndex((line, i) => i >= most && !tells(line))
      return end < 0 ? part : part.slice(0, end)
    })
    const told = parts.filter((part, n) => part.length && lines[run[n]].kind !== 'ingredients' && part.filter((line) => line.amount && !tells(line)).length < part.length / 3)
    if (run.length < 2 || told.length < 2 || told.length < run.length - 1 || (!numbered && told.filter((part) => part.some(tells)).length < Math.max(2, run.length - 1)) || told.flat().reduce((sum, line) => sum + lengthOf(line.text), 0) < 25 * told.length) continue
    run.forEach((at, n) => {
      const isTold = !parts[n].length || told.includes(parts[n])
      if (!isTold && !n) return
      const [first, ...rest] = isTold ? parts[n] : parts[n].filter((line) => !isItem(line))
      const title = titleOf(lines[at])
      if (first || !title) spent.add(lines[at])
      const same = Boolean(title.match(HAN)) === Boolean(first?.text.match(HAN))
      const text = first && title ? `${title.replace(/[\s:：.。!！]+$/, '')}${same ? (title.match(HAN) ? '：' : ': ') : ' '}${first.text}` : first?.text ?? title
      Object.assign(first ?? lines[at], { text, step: true, titled: true, amount: 0, list: 0, heading: 0, kind: undefined })
      for (const line of rest) Object.assign(line, { step: true, titled: true, amount: 0, list: 0 })
    })
  }
  return lines.filter((line) => !spent.has(line))
}

// Marks the steps whose own text numbers them, 1, 2, 3, and takes the numbers
// off.
export function markSteps(lines: Line[]): Line[] {
  const spent = new Set<Line>() // those that are only the number, which goes with the next line
  let run: { line: Line; next?: Line; text: string }[] = [], from = 0, plain = false
  const close = () => {
    const letters = run.reduce((sum, { text }) => sum + lengthOf(text), 0) / run.length
    const amounts = run.filter(({ line }) => amountIn(line.text) === 1).length
    if (run.length > (plain ? 2 : 1) && letters > (plain ? 40 : 25) && amounts <= run.length / 3) {
      for (const { line, next, text } of run) {
        Object.assign(next ?? line, { text, step: true, amount: 0, kind: undefined })
        if (next) spent.add(line)
      }
    }
    run = []
  }
  lines.forEach((line, i) => {
    const found = numberOn(line.text)
    if (!found || line.step) return
    const { number, bare, rest } = found
    if (number !== run.length + 1 || bare !== plain || i - from > (bare ? 2 : 12)) {
      if (number !== 1) return
      close()
    }
    from = i
    plain = bare
    if (rest) run.push({ line, text: rest })
    else if (lines[i + 1]) run.push({ line, next: lines[i + 1], text: lines[i + 1].text })
  })
  close()
  return lines.filter((line) => !spent.has(line))
}

const amountsIn = (lines: Line[]) => lines.reduce((sum, line) => sum + line.amount, 0)
const lettersIn = (lines: Line[]) => lines.reduce((sum, line) => sum + lengthOf(line.text), 0)

// What may tell what to do as well, but isn't the method: Tips for the best stew.
const NOT_TOLD = /\b(?:tips?|notes?|stor(?:e|age|ing)|variations?|substitut\w*|faqs?|questions?|comments?|nutrition\w*|why|what|about|more|equipment|tools?|reheat\w*|freez\w*|left-?overs?|recipes?|shop|video)\b|[贴貼]士|提示|注意|[窍竅]门|心得|保存|替[换換]|[营營][养養]|[评評][论論]|留言/i
const isLong = (line?: Line) => Boolean(line && !line.heading && !line.kind && lengthOf(line.text) > 60)
// Where what comes under a line ends.
function endOf(lines: Line[], at: number, kind: Kind): number {
  const level = Math.min(lines[at].heading || 6, 6)
  // Its first part may have a heading right under it, and the others one like that.
  const part = kind === 'method' && lines[at + 1]?.heading
  let i = at + 1
  for (; i < lines.length && i < at + MAX_PART; i++) {
    const line = lines[i]
    if (line.kind === kind) continue
    if (line.kind || (line.step && kind === 'ingredients')) break
    // A heading like its own is another part of the same, "For the sauce", or the next thing.
    if (!line.heading || line.heading > level) continue
    if (kind === 'ingredients' ? amountsIn(lines.slice(i + 1, i + 4)) < 1 : !/^(?:for the|to |part)/i.test(line.text) && (NOT_TOLD.test(line.text) || !(tells(lines[i + 1]) || (line.heading === part && isLong(lines[i + 1]))))) break
  }
  return i
}

function stepsIn(lines: Line[], from: number, to: number): string[] {
  const under = (at: number): Line[] => {
    // Where nothing says it's the method, its steps may have a heading each.
    let end = endOf(lines, at, 'method')
    while (!lines[at].kind && lines[at].heading && tells(lines[at + 1]) && lines[end]?.heading === lines[at].heading && !lines[end].kind && tells(lines[end + 1])) end = endOf(lines, end, 'method')
    // A heading there only names what comes next.
    let all = lines.slice(at, end).filter((line, i) => !(isItem(line) && at < from && at + i >= from && at + i < to) && (line.step || (i > 0 && !line.kind && (!line.heading || (line.heading > 6 && /[.。!！]$/.test(line.text))))))
    // Where they're numbered they end with the last, and what each of them has
    // after it goes with it, such as the same in English.
    const numbered = all.flatMap((line, i) => (line.step ? [i] : []))
    if (all.some((line) => line.titled)) all = all.filter((line, i) => i <= numbered.at(-1)! || tells(line))
    else if (numbered.length) {
      const more = Math.max(0, Math.min(...numbered.slice(1).map((next, i) => next - numbered[i] - 1)))
      all = all.slice(0, numbered.at(-1)! + 1 + (Number.isFinite(more) ? more : 0))
      if (Number.isFinite(more) && more > 0) all = numbered.map((from, i) => ({ ...all[from], text: all.slice(from, numbered[i + 1]).map((line) => line.text).join(' ') }))
    }
    const lists = all.filter((line) => line.list && !line.step)
    const list = lists.find((line) => lengthOf(line.text) > 25) ?? lists[0]
    const items = all.filter((line) => line.step || (line.list && line.numbered === list?.numbered))
    const first = list ? all.indexOf(list) : all.length
    // Not what's in a list, such as the comments, after more that isn't. And what's
    // said around them is only one of them where it's what to do as well.
    const isItems = list && lettersIn(items) / items.length > 25
    const isAfter = isItems && lettersIn(all.slice(0, first)) > lettersIn(items)
    return all.filter((line, i) => line.step || tells(line) || (isItems && !isAfter ? items.includes(line) : !line.list && (!isAfter || i < first)))
  }
  const good = (at: number) => {
    const steps = under(at)
    return lettersIn(steps) > 60 && steps.filter(isItem).length < steps.length / 2
  }
  // Under a heading that says so after the ingredients, or before them, or else
  // right after them.
  const starts = (from: number, to: number, does: (line: Line) => unknown) => lines.slice(from, to).flatMap((line, i) => (does(line) ? [from + i] : []))
  const at = [
    ...starts(to, to + 60, (line) => line.kind === 'method' || line.step),
    ...starts(Math.max(0, from - MAX_PART), from, (line) => line.kind === 'method').reverse().slice(0, 5),
    ...starts(to + 60, to + 200, (line) => line.kind === 'method').slice(0, 5),
    ...starts(to - 1, to + 5, (line) => line.heading && !line.kind), to - 1,
  ].find(good)
  return at === undefined ? [] : under(at).map((line) => line.text)
}

// Other lists with an amount to each line: what's in it, what it costs.
const OTHER_LIST = /[$€£¥]\s?\d|\b(?:rm|usd|sgd)\s?\d|\b(?:k?cal|kj|calories|energy|protein|carb\w*|saturates|(?:total|saturated|trans) fat|cholesterol|sodium|vitamin|fib(?:re|er))\b|千卡|大卡|热量|熱量|蛋白[质質]|脂肪|碳水|纤维|纖維|^钠|^鈉/i

// What some sites list with the ingredients: how it tastes, how hard it is.
const NOT_ONE = /^\S+ (?:口味|工艺|工藝|耗时|耗時|难度|難度)$/

// Where most lines have an amount.
function densest(lines: Line[]): [from: number, to: number] | null {
  let best: [number, number] | null = null, most = 2.5, from = 0, sum = 0, units = 0
  lines.forEach((line, i) => {
    const near = [lines[i - 1], lines[i + 1]].some((one) => one && isAmount(one.text))
    sum += line.kind || line.step ? -10 : line.text.length > MAX_ROW || OTHER_LIST.test(line.text) ? -3 : line.amount || (near || (line.heading && SECOND.test(line.text)) ? 0 : -1)
    if (line.amount === 1) units++
    if (sum <= 0) [from, sum, units] = [i + 1, 0, 0]
    else if (sum > most && units > 1) [best, most] = [[from, i + 1], sum]
  })
  if (!best) return null
  let [start, end] = best as [number, number]
  // With amounts on lines of their own, what the first or the last is of is next to it.
  const before = lines[start - 1]
  if (isAmount(lines[start].text)) {
    if (before && !before.heading && !before.kind) start--
    else end = Math.min(end + 1, lines.length)
  }
  // With those of its list that have no amount: salt, pepper.
  while (start > 0 && lines[start].list && lines[start - 1].list === lines[start].list) start--
  while (end < lines.length && lines[end - 1].list && lines[end].list === lines[end - 1].list) end++
  return [start, end]
}

// Up to the first long line after the last amount: with no heading in between,
// the steps start there.
function shortEnd(lines: Line[], from: number, to: number): number {
  const last = lines.findLastIndex((line, i) => i < to && line.amount > 0)
  const long = lines.findIndex((line, i) => i > last && !line.list && lengthOf(line.text) > 60)
  return long > from && long < to ? long : to
}

// How many it's for and how long it takes, as far as it says before the
// ingredients: Serves 4, 4人份, Prep time: 20 mins, 烹饪时间：1小时30分钟.
const HOURS = String.raw`(?:(?:hours?|hrs?|h|jam)(?!\p{L})\s*)+|(?:小时|小時)\s*`
const MINUTES = String.raw`(?:minutes?|mins?|minit|m)(?!\p{L})|分钟?|分鐘`
const ONLY_TIME = new RegExp(String.raw`\d\s*(?:${HOURS}|${MINUTES})`, 'iu')
const TIME = String.raw`((?:\d[\d.,/]*|[½¼¾])\s*(?:-\s*\d+\s*)?(?:(?:${HOURS})(?:(?:and\s+)?\d+\s*(?:${MINUTES}))?|${MINUTES}))`
const FACTS: Record<string, RegExp[]> = {
  recipeYield: [
    /(?:\bserves|\bservings?(?! size)|\byields?|\bmakes|份量|份數|份数|分量|人数|人數|\bhidangan)\s*[:：]?\s*(?:about|approx\.?|约|約)?\s*(\d{1,3})(?!\d|\s*(?:g|ml|minutes?|mins?|k?cal)\b)/iu,
    /(?<!\d)(\d{1,3})\s*(?:-\s*\d+\s*)?(?:servings?\b|portions?\b|people\b|persons?\b|orang\b|人份|人分)/iu, /^\s*for (\d{1,2})\s*$/im,
  ],
  prepTime: [new RegExp(String.raw`(?:\bprep(?:aration)?(?: time)?|准备时间|準備時間|备料时间|\bpenyediaan)\s*[:：]?\s*${TIME}`, 'iu')],
  cookTime: [new RegExp(String.raw`(?:\b(?:cook(?:ing)?|bak(?:e|ing))(?: time)?|(?:烹饪|烹飪|烹调|烹調|料理|制作|製作|烘烤)(?:时间|時間)|\bmasak|\bmemasak)\s*[:：]?\s*${TIME}`, 'iu')],
}

export function factsIn(lines: { text: string }[]): Record<string, string> {
  const text = lines.map((line) => line.text.slice(0, MAX_HEADING)).join(' \n ')
  return Object.fromEntries(Object.entries(FACTS).flatMap(([fact, says]) => {
    const said = says.map((one) => one.exec(text)?.[1]).find(Boolean)
    return said ? [[fact, said]] : []
  }))
}

// The heading that's in the page's title, which has more around it: the site's
// name, or 的做法大全.
function nameIn(lines: Line[], title: string): string | undefined {
  const names = [...new Set(lines.filter((line) => line.heading > 0 && line.heading < 4 && line.text.length > 1 && title.includes(line.text)).map((line) => line.text))]
  return names.findLast((name) => !names.some((other) => other !== name && other.includes(name)))
}

export const writtenRecipe = (html: string, title = '') => recipeIn(markSteps(titledSteps(linesIn(html))), title)

export function recipeIn(lines: Line[], title = ''): JsonLdNode | null {
  let best: { from: number; to: number; steps: string[] } | null = null, most = 1
  const consider = (from: number, to: number) => {
    const steps = stepsIn(lines, from, to)
    const score = amountsIn(lines.slice(from, to)) + Math.min(steps.filter((step) => lengthOf(step) > 30).length, 10)
    if (score >= most) [best, most] = [{ from, to, steps }, score] // the recipe itself comes after what's told about it
  }
  for (let at = 0, parts = 0; at < lines.length && parts < MAX_PARTS; at++) {
    if (lines[at].kind !== 'ingredients') continue
    parts++
    const to = endOf(lines, at, 'ingredients')
    // From the last heading before the amounts start.
    for (let i = at + 1; i < to && !lines[i].amount; i++) if (lines[i].kind === 'ingredients') at = i
    // Where only the sauce has a heading, what comes first is over it: 五花肉500克 / 调料.
    let from = at + 1
    for (let i = at - 1; SECOND.test(lines[at].text) && i >= 0 && from - i < 5; i--) {
      if (lines[i].kind || lines[i].step || lines[i].text.length > MAX_ROW || OTHER_LIST.test(lines[i].text)) break
      if (lines[i].amount) from = i
    }
    if (amountsIn(lines.slice(at, to)) >= 1) consider(from, shortEnd(lines, at, to))
    at = to - 1
  }
  if (!best) {
    const found = densest(lines)
    if (found) consider(...found)
    if (!best || (best as { steps: string[] }).steps.length < 2) return null
  }
  const { from, to, steps } = best!
  const rows = lines.slice(from, to).filter((line) => !line.kind && line.text.length <= MAX_ROW && (!line.heading || line.amount) && !NOT_ONE.test(line.text))
  const items = rows.filter((line) => line.list)
  // The main ones may be in no list where the sauce's are: 2 steaks, but not 10 min.
  const sauce = lines.findLastIndex((line, i) => i > from && i < to && (line.kind || line.heading > 0) && SECOND.test(line.text))
  const over = new Set(lines.slice(from, Math.max(from, sauce)))
  const isMain = (line: Line) => line.amount > 0 && over.has(line) && !/[.。!！?？]$/.test(line.text) && !Object.keys(factsIn([line])).length && !ONLY_TIME.test(line.text)
  // Those that are named one after the other: 盐、糖、胡椒粉.
  const apart = (row: string) => {
    const parts = row.split(/[、；;，,](?![^(（]*[)）])/)
    return /[、；;]/.test(row) || (parts.length > 1 && parts.every((part) => amountIn(part))) ? parts : [row]
  }
  return {
    name: nameIn(lines.slice(0, from), title),
    ...factsIn(lines.slice(Math.max(0, from - 40), from + 1)),
    recipeIngredient: joined((items.length > 1 && amountsIn(items) >= amountsIn(rows) / 2 ? rows.filter((line) => line.list || isMain(line)) : rows).map((line) => line.text)).flatMap(apart),
    recipeInstructions: steps,
  }
}

// An amount on a line of its own goes with what it's of, before or after it.
// Two cloves may be an ingredient as well.
export function joined(rows: string[]): string[] {
  const amounts = rows.map((row, i) => isAmount(row) && !(i && /cloves?$/i.test(row) && amountIn(rows[i - 1])))
  if (!amounts.some(Boolean)) return rows
  const first = amounts[0]
  const out: string[] = []
  rows.forEach((row, i) => {
    if (first ? i > 0 && amounts[i - 1] && !amounts[i] : i > 0 && amounts[i] && !amounts[i - 1]) out[out.length - 1] += ` ${row}`
    else out.push(row)
  })
  return out
}
