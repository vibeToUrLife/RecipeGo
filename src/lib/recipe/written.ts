import { read, STARTS_LINE } from '@/lib/recipe/html'
import type { JsonLdNode } from '@/lib/recipe/json-ld'
import { stepsOn } from '@/lib/recipe/normalize'
import { isAmount, MEASURES, parseIngredientLine } from '@/lib/recipe/parse-ingredient'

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
}

const MAX_LINES = 10_000
const MAX_LINE = 5_000
const MAX_PART = 300 // lines of ingredients, or of steps
const MAX_PARTS = 50 // that may be the ingredients
const MAX_HEADING = 100
const MAX_ROW = 200 // of the ingredients

// What a line says comes next. The whole line, so not a sentence with the word in it.
const says = (...words: string[]) => new RegExp(String.raw`^[^\p{L}\d]*(?:${words.join('|')})[^\p{L}\d]*$`, 'iu')
const MORE = String.raw`(?:\s*[(（:：/].*|\s*\p{Script=Han}.*|\s+(?:for|you|we|needed|required|list|used)\b.*)?`
const HAN_MORE = String.raw`(?:\s*[(（:：/a-z].*)?`

const INGREDIENTS = says(
  `(?:(?:the|main|all|recipe|your)\\s+)*ingredients?(?:\\s+[a-d\\d])?${MORE}`, `(?:what |things )?you(?:['’]ll| will)? need${MORE}`,
  String.raw`\p{Script=Han}{0,8}(?:食材|材料|用料|配料|原料|主料|辅料|輔料|调料|調料|调味料|調味料|腌料|醃料|酱料|醬料)(?:清单|清單|准备|準備|表|明细)?${HAN_MORE}`,
  `(?:bahan(?:\\s*[-–]?\\s*bahan)?|ramuan)(?:\\s.{0,40})?${MORE}`,
  `(?:zutaten|ingrédients|ingredientes|ingredienti|ingrediënten|ingredienser|składniki|hozzávalók|ингредиенты|재료|ส่วนผสม|nguyên liệu)(?:\\s.{0,40})?${MORE}`,
)
const METHOD = says(
  `(?:(?:the|recipe|cooking|preparation|baking|step[- ]by[- ]step)\\s+)*(?:methods?|directions?|instructions?|preparations?|procedures?|steps?|step[- ]by[- ]step)${MORE}`,
  String.raw`(?:.{0,30}的)?(?:\p{Script=Han}{0,4}(?:做法|作法|步骤|步驟|方法|过程|過程)|制作|製作)(?:步骤|步驟)?${HAN_MORE}`,
  `(?:cara(?:\\s*[-–]?\\s*cara)?|langkah(?:\\s*[-–]?\\s*langkah)?|kaedah)(?:\\s.{0,40})?${MORE}`,
  `(?:zubereitung|préparation|preparación|elaboración|modo de prepar(?:o|ação)|preparazione|procedimento|bereiding(?:swijze)?|fremgangsmåde|gör så här|przygotowanie|elkészítés|приготовление|作り方|만드는 (?:법|방법)|วิธีทำ|cách làm)${MORE}`,
)
const AFTER = says(
  `(?:(?:the|recipe|chef['’]?s?|cook['’]?s?|kitchen|helpful|storage|serving|top|pro|my|our|quick)\\s+)*(?:notes?|tips?|tips (?:and|&) tricks|equipment|video|comments?|reviews?|faqs?|timestamps?|chapters)`,
  '\\d+ (?:comments?|replies|responses|thoughts)\\b.{0,80}', 'no comments\\b.{0,20}', '(?:leave|post|write|add) a (?:comment|reply|review)\\b.{0,30}',
  "(?:did you (?:make|try)|you (?:may|might) also|nutrition(?:al)?|related|subscribe|sign up|follow (?:us|me)|about (?:me|us|the author)|(?:filed|posted|published) (?:under|in|by|on)|(?:share|print|rate|pin|save) (?:this|it|on|recipe))\\b.{0,80}",
  'share|print|labels?(?:\\s*[:：].*)?',
  String.raw`\p{Script=Han}{0,4}(?:小?贴士|小?貼士|小?窍门|小?竅門|小?撇步|小?提示|秘诀|秘訣|心得|注意事项|注意事項|备注|備註|营养成分|營養成分|评论|評論|留言|分享|标签|標籤|相关食谱|相關食譜|推荐|推薦)(?:\s*[:：(（].*)?`,
  '(?:nota|petua|komen)(?:\\s*[:：].*)?',
)
// And what only a heading does.
const HEADINGS: [Kind, RegExp][] = [
  ['ingredients', /\bingredients?\W*$/i],
  ['method', /^\W*(?:how to|to|let['’]s|how i) (?:make|cook|prepare|bake|assemble)\b|\b(?:method|directions|instructions)\W*$/i],
  ['after', /^\W*(?:.*\b(?:tips|notes|variations?|substitutions?|storage)|how to serve\b.*|(?:how )?to (?:store|freeze|reheat)\b.*|(?:what|why|can|is|are|more|frequently)\b.*)\W*$/i],
]
export function kindOf(text: string, heading: number): Kind | undefined {
  if (text.length > MAX_HEADING) return undefined
  if (INGREDIENTS.test(text)) return 'ingredients'
  if (METHOD.test(text)) return 'method'
  if (AFTER.test(text)) return 'after'
  return heading ? HEADINGS.find(([, words]) => words.test(text))?.[0] : undefined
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
    if (!found) return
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

// Where what comes under a line ends.
function endOf(lines: Line[], at: number, kind: Kind): number {
  const level = Math.min(lines[at].heading || 6, 6)
  let i = at + 1
  for (; i < lines.length && i < at + MAX_PART; i++) {
    const line = lines[i]
    if (line.kind === kind) continue
    if (line.kind || (line.step && kind === 'ingredients')) break
    // A heading like its own is another part of the same, "For the sauce", or the next thing.
    if (!line.heading || line.heading > level) continue
    if (kind === 'ingredients' ? amountsIn(lines.slice(i + 1, i + 4)) < 1 : !/^(?:for the|to |part)/i.test(line.text)) break
  }
  return i
}

function stepsIn(lines: Line[], from: number, to: number): string[] {
  const under = (at: number): Line[] => {
    // A heading there only names what comes next.
    let all = lines.slice(at, endOf(lines, at, 'method')).filter((line, i) => line.step || (i > 0 && !line.kind && (!line.heading || (line.heading > 6 && /[.。!！]$/.test(line.text)))))
    // Where they're numbered they end with the last, and what each of them has
    // after it goes with it, such as the same in English.
    const numbered = all.flatMap((line, i) => (line.step ? [i] : []))
    if (numbered.length) {
      const more = Math.max(0, Math.min(...numbered.slice(1).map((next, i) => next - numbered[i] - 1)))
      all = all.slice(0, numbered.at(-1)! + 1 + (Number.isFinite(more) ? more : 0))
      if (Number.isFinite(more) && more > 0) all = numbered.map((from, i) => ({ ...all[from], text: all.slice(from, numbered[i + 1]).map((line) => line.text).join(' ') }))
    }
    const list = all.find((line) => line.list)
    const items = all.filter((line) => line.list && line.numbered === list!.numbered)
    return items.length && lettersIn(items) / items.length > 25 ? items : all.filter((line) => !line.list)
  }
  const good = (at: number) => {
    const steps = under(at)
    return lettersIn(steps) > 60 && steps.filter((line) => line.amount === 1).length < steps.length / 2
  }
  // Under a heading that says so after the ingredients, or before them, or else
  // right after them.
  const starts = (from: number, to: number, does: (line: Line) => unknown) => lines.slice(from, to).flatMap((line, i) => (does(line) ? [from + i] : []))
  const at = [
    ...starts(to, to + 60, (line) => line.kind === 'method' || line.step),
    ...starts(Math.max(0, from - MAX_PART), from, (line) => line.kind === 'method').reverse().slice(0, 5),
    ...starts(to, to + 5, (line) => line.heading && !line.kind), to - 1,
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
    sum += line.kind || line.step ? -10 : line.text.length > MAX_ROW || OTHER_LIST.test(line.text) ? -3 : line.amount || (near ? 0 : -1)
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

export const writtenRecipe = (html: string, title = '') => recipeIn(markSteps(linesIn(html)), title)

export function recipeIn(lines: Line[], title = ''): JsonLdNode | null {
  let best: { from: number; to: number; steps: string[] } | null = null, most = 1
  const consider = (from: number, to: number) => {
    const steps = stepsIn(lines, from, to)
    const score = amountsIn(lines.slice(from, to)) + Math.min(steps.length, 10)
    if (score >= most) [best, most] = [{ from, to, steps }, score] // the recipe itself comes after what's told about it
  }
  for (let at = 0, parts = 0; at < lines.length && parts < MAX_PARTS; at++) {
    if (lines[at].kind !== 'ingredients') continue
    parts++
    const to = endOf(lines, at, 'ingredients')
    // From the last heading before the amounts start.
    for (let i = at + 1; i < to && !lines[i].amount; i++) if (lines[i].kind === 'ingredients') at = i
    if (amountsIn(lines.slice(at, to)) >= 1) consider(at + 1, shortEnd(lines, at, to))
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
  // Those that are named one after the other: 盐、糖、胡椒粉.
  const apart = (row: string) => {
    const parts = row.split(/[、；;，,](?![^(（]*[)）])/)
    return /[、；;]/.test(row) || (parts.length > 1 && parts.every((part) => amountIn(part))) ? parts : [row]
  }
  return {
    name: nameIn(lines.slice(0, from), title),
    ...factsIn(lines.slice(Math.max(0, from - 40), from + 1)),
    recipeIngredient: joined((items.length > 1 && amountsIn(items) >= amountsIn(rows) / 2 ? items : rows).map((line) => line.text)).flatMap(apart),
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
