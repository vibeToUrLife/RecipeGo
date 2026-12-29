import 'server-only'
import { categorizeIngredient, lastFood } from '@/lib/aisles'
import { BASIC, FOODS, STAPLES } from '@/lib/cook/food-names'
import { lastOf, plainly } from '@/lib/food-words'

// Which food a name is about. What there is at home and what a recipe asks for are
// seldom called the same: 洋葱, 洋葱，切丝, "1 large onion" and "onions, finely chopped"
// are all the one onion to whoever has it.
//
// It takes a long table of names to tell, so it's done on the server: the pages are
// given the foods, and only compare them (lib/cook/match.ts).

// A line of the tables: what it's filed under, and its names.
const entries = (table: string) => table.trim().split('\n').map((line): [food: string, names: string] => {
  const [food, names] = line.split(': ')
  return [food, /[/>~|+]/.test(food) ? names : [food, names].filter(Boolean).join(', ')]
})
const basics = entries(BASIC), staples = [...basics, ...entries(STAPLES)], foods = [...entries(FOODS), ...staples]
const lastKnown = lastOf(Object.fromEntries(foods)), LISTED = new Set(foods.map(([food]) => food))
const BASICS = new Set(basics.map(([food]) => food)), ALWAYS = new Set(staples.map(([food]) => food))
// One that isn't listed by name is a staple too: what's in the aisle for them.
const SPICE = 'spice'

const HAN = /[\u4e00-\u9fff]/
const PICTURES = /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f/gu
const QUOTED = /["“]([^"“”]*)["”]/g // “老干妈”豆豉, cauliflower "rice"
const BRACKETS = /\([^()]*\)|（[^（）]*）|\[[^[\]]*\]|【[^【】]*】/g, OPEN = /[(（[【].*$/, STRAY = /[)）\]】]/g
// What follows the food in a name says what's done with it, or what it's for, or
// names another. 青菜，如菠菜、生菜 only gives examples.
const NOTES = /[,;:，；：。\n]| [-–—]+ |—+/, TITLED = /^[^:：]+[:：]\s*(\S[^]*)$/, SAID_OF = / (?:for|to|with|without|in|on|from) .*$/i
const SUCH_AS = /(?<=\S)(?:[\s,]+(?:such as|(?<!\byou )like|e\.?g\.?|i\.?e\.?|for example)\b|[\s，、]*(?:例如|比如|譬如|诸如|如(?![意皋]))).*$/i
// The part of it that's wanted: "juice of 1 lemon".
const PART_OF = /^.*\b(?:juice|zest|peel|rind|leaves|stalks|florets) (?:of|from) /i
// Either of two, and both. A stroke between figures is half a cup; 和牛 is beef.
const OR = /(?:^| )(?:and ?\/ ?)?or |或者|或/i, STROKE = /(?<!\d) ?[/／] ?(?!\d)/
const AND = /(?<!half) and | ?[&+＋] ?|、|以及|(?<=[^\s、，,])和(?![风田平]|牛(?:$|[\s、，,]))|与|(?<!埃)及/i
// Written on end: 葱姜蒜辣椒, 葱段姜片.
const RUN = /^(?:[葱姜蒜][段片丝末花碎蓉泥粒米白瓣]?){2,}/

// The cuts all animals have: whose it is comes before, turkey in "turkey mince" and
// 牛 in 牛里脊. With nothing said it's what the tables have it under; in Chinese
// that's pork.
const CUT = /^(?:steak|fillet|breast|thigh|leg|drumstick|wing|mince|rib|chop|loin|tenderloin|shoulder|shank|chuck|sirloin)s?$/
const PORK = new Map(foods.filter(([food]) => food.startsWith('pork')).flatMap(([food, names]) => names.split(', ').filter((name) => HAN.test(name) && !name.includes('猪')).map((name) => [name, food])))
const ANIMAL = /[牛羊鸡鸭鹅鱼虾蟹兔鸽素驴马鹿驼蛇]$/, IS_MEAT = /^pork(?:$|[/>])/
const MEAT = /^(?:chicken|turkey|duck|goose|pork|beef|lamb|veal|fish|ham|shrimp|crab|rabbit)\b/
// Cut up it's still that: 牛肉丁, 菠菜叶.
const PIECES = /[丁丝片块段末碎粒条蓉茸泥糜馅沫圈]$/, CUT_UP = /^[片丝丁块段末碎粒条蓉茸泥糜馅沫圈]+/, LEAVES = /^[叶梗]/
const LEAFY = /^(?:greens|napa cabbage|cabbage|celery|cilantro|basil|mint|perilla|parsley|dill|celtuce|spring onion|chinese chive)/

// Dried or ground, herbs are spices, and so is what's a spice before it's powder.
const DRY = /\b(?:dried|ground|powdered|powder|flakes?)\b/, POWDER = /^(.*)\bpowder\b/
const HERBS = /^(?:garlic|onion|shallot|ginger|galangal|turmeric|lemongrass|cilantro|basil|parsley|mint|dill|perilla|curry leaf|lime leaf|spring onion|celery|fennel|chilli|dried mexican chile|chipotle|bell pepper|mustard|horseradish)/
// Listed with the food by some, and nothing to buy or to run out of.
const TOOL = /(?:(?<![火香热嗨干])锅盖?|箱|炉|灶|(?<!拼)盘子?|碗|碟子?|杯子?|盆|刀|勺子?|筛子?|网|器|(?<!有)机|模具|[秤夹垫]|电子称|保鲜[膜袋]|密封袋|锡纸|箔纸|牙签|竹签|厨房纸|油纸|烘焙纸|纱布|手套|温度计|擀面杖|饭煲|蒸[笼架]|烤架|砧板|案板|刷子|筷子|铲子?|汤匙|吸管)$|^(?:.*\b(?:bamboo|wooden|metal|cocktail|soaked) )?skewers?$|\b(?:(?:parchment|baking|wax) paper|foil|cling film|plastic wrap|twine|toothpicks?|muffin liners?|food processor|blender|instant pot|slow cooker|air fryer|skillet|saucepan|(?:baking|roasting) (?:dish|sheet|tray|pan)|thermometer)$/

// How something is, rather than what.
const HOW = '(?:free|cage|grass|pasture|farm|wild|hand|hard|soft|store|high|low|reduced|no|full|part|extra|over|semi)[- ](?:range|free|fed|raised|caught|picked|boiled|bought|quality)|(?:low|reduced|no|full|part|extra|over|semi)-\\w+|(?:bone|skin|head|tail|shell)s?[- ](?:in|on|off)|(?:at )?room temp(?:erature)?|(?:short|medium|long)[- ]grain|x|but|just|very|firm|fresh|freshly|small|medium|sized?|extra|additional|virgin|jumbo|big|larger?|petite|fine|generous|good|quality|store|bought|homemade|favou?rite|your|my|our|of|choice|choosing|assorted|lean|seedless|pitted|shelled|deveined|trimmed|washed|unpeeled|thawed|defrosted|chilled|cooled|finely|roughly|coarsely|thinly|thickly|lightly|loosely|tightly|packed|heaping|heaped|scant|chopped|minced|diced|sliced|grated|shredded|crushed|cubed|cut|halved|quartered|torn|beaten|whisked|peeled|squeezed|juiced|zested|melted|softened|toasted|roasted|cooked|uncooked|boiled|steamed|raw|hot|cold|warm|thin|thick|organic|ripe|whole|plain|natural|unsweetened|sweetened|unsalted|salted|low|reduced|fat|free|sodium|gluten|vegan|boneless|skinless|bone|skin|drained|rinsed|frozen|canned|tinned|leftover|optional|each|few|couple|plus|about|to|a|an|the|some|cups?|tbsps?|tsps?|tb|tablespoons?|teaspoons?|ounces?|oz|lbs?|pounds?|grams?|g|kg|ml|inch|thumbs?|knobs?|cans?|tins?|jars?|bottles?|tubs?|cartons?|blocks?|ears?|cloves?|packs?|packages?|packets?|sachets?|bags?|box(?:es)?|bunch(?:es)?|(?:big |small )?handfuls?|heads?|sprigs?|stalks?|sticks?|pinch|dash|pieces?|slices?|wedges?|halves|chunks?|cubes?|strips?|rounds?|segments?|rashers?|sheets?|quarts?|pints?|loa(?:f|ves)|servings?|portions?|lea(?:f|ves)|\\d+(?:g|kg|ml|l|oz|lbs?|cm|mm)?'
const HOW_ALL = new RegExp(`\\b(?:${HOW})\\b`, 'gi')
const HOW_FIRST = new RegExp(`^[\\s.%/½⅓⅔¼¾-]*(?:${HOW})\\b[\\s.%/½⅓⅔¼¾-]*(?=[\\p{L}\\d])`, 'iu')
const HOW_LAST = new RegExp(`[\\s-]+(?:${HOW})$`, 'i')
// The same in Chinese: 新鲜的, 去皮, 泡好的, 切成小块.
const HOW_HAN = '新鲜|鲜活|冰鲜|冷冻|速冻|急冻|冰冻|有机|优质|普通|家用|自制|自备|现磨|现成|袋装|瓶装|罐装|盒装|散装|去[皮骨壳核籽头心芯蒂根]|带[皮骨壳]|无[盐糖骨皮籽]|[全低脱]脂|原味|切[成好小大片丝丁块段碎末条]*|[煮蒸炸炒烤泡洗打剥拍剁磨撕][熟好发软碎散净开]*|[大中小]号|熟透|[大小中整半熟生干鲜嫩老]|中等大小|剩下?|隔夜|备用|提前|融化|软化|过筛|室温|即可|的'
const HOW_HAN_ALL = new RegExp(HOW_HAN, 'g'), HOW_HAN_FIRST = new RegExp(`^(?:${HOW_HAN})(?=..)`)
// How much, among Chinese: 3厘米, 两大勺, 十二个, 1斤2两, 10多个, 适量.
const HOW_MUCH = /\s*各?(?:大?约\s*)?(?:(?:\d+(?:[.,/~～-]\d+)*|[¼-¾⅐-⅞]|[一二两三四五六七八九十半几]+)[多来余]?\s*[大中小整半]?(?:毫升|厘米|公分|毫米|公克|公斤|千克|茶匙|汤匙|大匙|小匙|[个只颗根片瓣条块把斤两瓶罐勺匙包袋盒朵棵头段碗杯克升滴撮支枝尾枚张串份盘碟板听樽桶壶捆扎束节截打对篮粒株寸圈]|(?:kg|g|ml|l|oz|lbs?|cm|mm|tbsp|tsp)(?![a-z]))半?(?:\s*[/／]\s*(?:每?[人份次]|per(?![a-z])))?\s*)+|各?(?:适量|少许|少量|若干|一点点?|一些|很多|不少)|(?:\s*[x×*]\s*|\s+|(?<=[\u4e00-\u9fff]))\d+(?:[.,/~～-]\d+)*(?=\s|$)/gi

export const isNothing = (text: string) => !/\p{L}/u.test(text.replace(HOW_ALL, ' ').replace(HOW_HAN_ALL, ' '))

// The food a name says, by the last word of it that the tables have, and what
// stands around that.
interface Said { food: string; word: string; before: string; after: string }

function said(text: string): Said | undefined {
  const known = lastKnown(text)
  let its = known && { food: known.kind, word: text.slice(known.before.length, text.length - known.after.length), before: known.before, after: known.after }
  // 牛肉丁 is 牛肉 cut up, not 肉丁: the one that starts first is the whole of it.
  const whole = PIECES.test(text) && lastKnown(text.slice(0, -1))
  if (whole && !whole.after && (!its || whole.before.length < its.before.length)) {
    its = { food: whole.kind, word: text.slice(whole.before.length, -1), before: whole.before, after: text.slice(-1) }
  }
  if (!its) return undefined
  const cut = PORK.get(its.word)
  if (cut ? ANIMAL.test(its.before) : CUT.test(its.word) && its.before) {
    const whose = cut && its.before.endsWith('素') ? 'plant based meat' : lastKnown(cut ? its.before.slice(-1) : its.before)?.kind
    // Its bones and the like aren't its meat.
    if (cut && (!whose || !IS_MEAT.test(cut))) return undefined
    if (whose && (cut || MEAT.test(whose))) return { ...its, food: whose }
  }
  return its
}

// The food, if a name says that and nothing else, but for how it is.
function just(text: string): string | undefined {
  const its = said(text)
  return its && !isJuice(text) && isNothing(beforeIt(its)) && isNothing(afterIt(its)) && one(text) === its.food ? its.food : undefined
}
// The 新 of 新鲜虾 isn't of the shrimp, 鲜虾, but of how they are.
const beforeIt = ({ before, word }: Said) => (before && isNothing(before + word[0]) ? '' : before)
const afterIt = ({ food, after }: Said) => (LEAFY.test(food) ? after.replace(LEAVES, '') : after).replace(CUT_UP, '')

// A food that isn't in the tables is known by its name alone, without how it is.
function byName(text: string): string {
  const bare = text.replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ')
  return (bare.replace(HOW_ALL, ' ').replace(/ +/g, ' ').trim() || bare.replace(/ +/g, ' ').trim() || text)
    .replace(HOW_HAN_FIRST, '').replace(/([^s])s$/, '$1').replace(/ie$/, 'y')
    .replace(/(?<=[\u4e00-\u9fff]{2})(?:片|丝|丁|块|段|末|碎|粒|条|泥|蓉)$/, '')
}

// What one thing is, its name written plainly.
function one(text: string): string {
  if (TOOL.test(text)) return 'tool'
  if (/^肉(?![\u4e00-\u9fff])/.test(text)) return 'pork'
  const its = said(text), named = lastFood(text)
  const powder = named && POWDER.exec(text.slice(0, text.length - named.after.length))
  const spice = categorizeIngredient(text) === 'Spices' && (!powder || lastFood(powder[1])?.kind === 'Spices' || HERBS.test(lastKnown(powder[1])?.kind ?? ''))
  if (its && ALWAYS.has(its.food) && !its.after) return its.food
  if (spice && DRY.test(text) && !(its && DRY.test(its.word))) return SPICE
  // A dried mango is something else to have; a dried bean isn't.
  if (named?.kind === 'Produce' && /\bdried\b/.test(text) && !(its && DRY.test(its.word))) return byName(text)
  if (its) {
    // Something else comes after it (chicken nuggets), or it's more than that (干辣椒).
    const after = afterIt(its)
    const more = named && (named.after.length < after.length || (named.after.length === after.length && named.before.length < its.before.length))
    if (!more || (named.kind === 'Meat & Seafood' && MEAT.test(its.food))) return its.food
  }
  return spice ? SPICE : byName(text)
}

// The thing itself, of "juice of 1 lemon" and "avocados for serving". After the
// first, it's no thing at all where that's only in what's said of it: "barberries,
// soaked in cold water", but not "bone in, skin on chicken".
function ofItself(part: string, i: number): string {
  const of = part.replace(PART_OF, ''), whole = saysAFood(of) ? of : part, itself = whole.replace(SAID_OF, '')
  return (saysAFood(itself) || !saysAFood(whole) || (i > 0 && whole.replace(HOW_FIRST, '') === whole) ? itself : whole).trim()
}

const isJuice = (text: string) => /^[^\p{L}]*(?:juice|zest)$/u.test(text)
const saysAFood = (text: string) => !isJuice(plainly(text)) && !!(lastKnown(plainly(text)) ?? lastFood(plainly(text)))
const isJust = (text: string) => just(plainly(text)) !== undefined

// A name without pictures, quotes, brackets and examples, in its own letters.
function bare(name: string): string {
  let text = name.replace(PICTURES, ' ').replace(QUOTED, '$1').replace(/[^\S\n]+/g, ' ')
  for (let i = 0; i < 3; i++) text = text.replace(BRACKETS, ' ')
  text = text.replace(OPEN, '').replace(STRAY, ' ').replace(SUCH_AS, '').replace(/[^\S\n]+/g, ' ').trim()
  return text || name.replace(/[()（）[\]【】]/g, ' ').trim()
}

// Into parts at something, those that say a food: "half and half" is one, and in
// "chicken or vegetable stock" the chicken is stock too.
function split(text: string, at: RegExp): string[] {
  const all = text.split(at).map((part) => part.trim())
  if (all.length < 2) return [text]
  const whole = said(plainly(text))
  if (whole && at.test(whole.word)) return [text]
  for (let i = all.length - 2; i >= 0; i--) {
    const shared = / (\S+)$/.exec(all[i + 1])?.[1]
    // Not "salted" of "salted or unsalted butter", nor the egg of "egg and egg white".
    if (!shared || !/^[a-z]+$/i.test(shared) || isNothing(all[i]) || plainly(all[i + 1]).includes(plainly(all[i]))) continue
    const full = `${all[i]} ${shared}`, known = said(plainly(full))
    if (known && !known.after && (known.word.length > shared.length || !saysAFood(all[i]))) all[i] = full
  }
  const foods = all.filter(saysAFood)
  return foods.length ? foods : [text]
}

// The things a Chinese name has one after another, 土豆 胡萝卜 or 葱姜蒜辣椒, without
// what's said of them, how much it is for one: 姜 3厘米, 牛腩 焯水.
function inARow(text: string): string[] {
  if (!HAN.test(text)) return [text]
  // 番茄酱 / 黑椒酱 is either of them, and 油 5ml / 50克面 how much there is for how much.
  const names = text.replace(HOW_MUCH, ' ').replace(/[/／]\s*\d/.test(text) ? /$^/ : / *([/／]) */g, '$1').trim() || text
  const words: string[] = []
  for (const word of names.split(/\s+/)) {
    const last = words.at(-1) ?? '', both = last && said(plainly(last + word))
    if (last && !HAN.test(last) && !HAN.test(word)) words.push(`${words.pop()} ${word}`)
    // One name for all the space in it: 日本 豆腐.
    else if (both && !both.food.includes('+') && !both.after && both.before.length < last.length && both.word.length > word.length) words.push(words.pop() + word)
    else words.push(word)
  }
  const things = words.flatMap((word) => {
    const plain = plainly(word), run = (just(plain) ?? '+').includes('+') ? RUN.exec(plain) : null
    if (!run || run[0].length > word.length) return [word]
    const rest = word.slice(run[0].length)
    return [...(word.slice(0, run[0].length).match(/\S[段片絲丝末花碎蓉泥粒米白瓣]?/g) ?? []), ...(isJust(rest) ? [rest] : [])]
  })
  const first = things.findIndex((thing) => saysAFood(thing) && !/味$/.test(thing) && (isJust(thing) || !/^[切剁拍洗去打泡焯磨撕掰刨剥压炒炸煮蒸烤腌用加放先需可按]/.test(thing)))
  return first < 0 ? [things.length > 1 ? things.join(' ') : things[0] || text] : [things[first], ...things.slice(first + 1).filter(isJust)]
}

// What to call it: its name without how it is, if that's still the same food.
function shortly(text: string, foods: string[]): string {
  const plain = plainly(text), its = plain.length === text.length ? said(plain) : undefined
  let short = text
  if (its && foods.join('|') === its.food) {
    const start = isNothing(beforeIt(its)) ? its.before.length : 0, end = isNothing(afterIt(its)) ? text.length - its.after.length : text.length
    if (HAN.test(text) || end - start === its.word.length) short = text.slice(start, end)
  }
  if (!HAN.test(text)) {
    const same = (less: string) => { const ones = eitherOf(less).flatMap(foodsOf); return foods.every((food) => ones.includes(food)) }
    // A word at a time: "can diced tomatoes" isn't to end up as plain tomatoes. No
    // real name has twenty of them, and one that's nothing else would take long.
    for (const how of [HOW_FIRST, HOW_LAST]) {
      for (let words = 0; words < 20; words++) {
        const less = short.replace(how, '').trim()
        if (!less || less === short || !same(less)) break
        short = less
      }
    }
  }
  return short.replace(/^[\s"'`*“”·•/-]+|[\s"'`*“”·•.。/-]+$/g, '') || text
}

// Something a recipe asks for: what to call it, and the foods that will do.
export interface Need { name: string; foods: string[] }

const foodsOf = (text: string) => one(plainly(text)).split('|')
const familyOf = (food: string) => food.split(/[/>~]/)[0]
const known = new Map<string, Need[]>()

// What a name asks for: 葱、姜、蒜 are three things, and "butter or oil" is one
// thing, for which either will do.
export function needsOf(name: string): Need[] {
  let needs = known.get(name)
  if (!needs) {
    needs = asked(bare(name.slice(0, 300)))
    if (known.size > 20_000) known.clear()
    known.set(name, needs)
  }
  return needs
}

// The things there are in a name someone typed, with nothing but spaces between
// them: 鸡蛋 番茄 葱, "eggs milk butter". One that isn't in the tables is a thing all
// the same, unless it's how another is: 冷冻 虾仁, 五花肉 切片.
export function thingsIn(typed: string): string[] {
  const words = typed.split(/\s+/)
  if (!HAN.test(typed)) return inLatin(words) ?? [typed]
  const things: string[] = []
  let first = '' // of a name: 日本 of 日本 豆腐, Maggi of Maggi 面
  words.forEach((word, i) => {
    const last = things.at(-1), isPart = isNothing(word) || (!HAN.test(word) && !isJust(word))
    if (!last || first || isPart) {
      if (last && !first && (isNothing(word) || i === words.length - 1)) things[things.length - 1] += ` ${word}`
      else if (isPart && i < words.length - 1) first += `${word} `
      else {
        things.push(first + word)
        first = ''
      }
      return
    }
    // One name for all the space in it, as neither half is a thing: 红 萝卜, "oat
    // milk". Or the maker's and the thing's: Maggi 面.
    const both = isJust(last) && isJust(word) && HAN.test(word) ? undefined : said(plainly(`${last}${HAN.test(word) ? '' : ' '}${word}`))
    const isMade = HAN.test(word) && !HAN.test(last) && foodsOf(last).some((food) => familyOf(food) === familyOf(foodsOf(word)[0]))
    if (isMade || (both && !both.after && both.word.length > plainly(word).length)) things[things.length - 1] += ` ${word}`
    else things.push(word)
  })
  return things.flatMap((thing) => {
    const both = thing.split(AND).map((part) => part.trim())
    return both.length > 1 && both.every(isJust) ? both : RUN.test(plainly(thing)) ? needsOf(thing).map((need) => need.name) : [thing]
  })
}

// Foods only, and several of them for sure: "chicken rice" may well be one.
function inLatin(words: string[]): string[] | undefined {
  const text = words.join(' '), both = text.split(AND).map((part) => part.trim())
  if (both.length > 1 && both.every(isJust)) return both
  const things: string[] = []
  for (let i = 0; i < words.length;) {
    let until = Math.min(words.length, i + 4)
    while (until > i && !isJust(words.slice(i, until).join(' '))) until--
    if (until === i) return undefined
    things.push(words.slice(i, until).join(' '))
    i = until
  }
  return things.length > 2 || (things.length === 2 && /s$/i.test(things[0])) ? things : undefined
}

function asked(whole: string): Need[] {
  // 肉类：五花肉 is the latter, unlike 土豆：切块.
  const [, listed] = TITLED.exec(whole) ?? [], text = listed && eitherOf(listed.split(NOTES)[0].split(AND)[0]).every(isJust) ? listed : whole
  const parts = text.split(NOTES).map(ofItself).filter(Boolean)
  const from = Math.max(parts.findIndex(saysAFood), 0), needs: Need[] = []
  const add = (name: string, foods: string[]) => {
    if (!needs.some((need) => need.foods.join('|') === foods.join('|'))) needs.push({ name: shortly(name, foods), foods })
  }
  for (let i = from; i < Math.max(parts.length, 1); i++) {
    const part = parts[i] ?? text, next = parts[i + 1], isFirst = i === from
    // "Beans, black", but not "tomatoes, diced".
    const its = next && !HAN.test(text) && !isNothing(next) && !OR.test(next) && !/^and | and /i.test(next) ? said(plainly(part)) : undefined
    const turned = its && `${next} ${its.word}`
    if (turned && (said(plainly(turned))?.word.length ?? 0) > its.word.length) {
      add(turned, foodsOf(turned))
      i++
      continue
    }
    const either = eitherOf(part)
    if (either.length > 1 || /^(?:or |或)/i.test(part)) {
      // "Beef, pork or chicken" is any of the three.
      const before = parts.slice(from, i), isList = !isFirst && [...before, ...either].every(isJust)
      if (!isFirst && !isList) continue
      const any = isList ? eitherOf([...before, part.replace(/^or /i, '')].join(' or ')) : either, foods = [...new Set(any.flatMap(foodsOf))]
      if (isList) needs.length = 0
      add(foods.length === 1 ? any.at(-1)! : [...before, part].join(HAN.test(part) ? '、' : ', '), foods)
      continue
    }
    const things = split(either[0], AND).flatMap(inARow)
    if (!isFirst && !things.every(isJust)) continue
    for (const thing of things) {
      const foods = [...new Set(split(thing, STROKE).flatMap(foodsOf))]
      if (foods.length === 1 && foods[0].includes('+')) for (const food of foods[0].split('+')) add(thing, [food])
      else add(thing, foods.map((food) => food || thing))
    }
  }
  // Said twice, as what it is and as which, it's one thing: 鱼，鲈鱼.
  const [one, two] = needs.map((need) => need.foods[0])
  if (needs.length === 2 && needs.every((need) => need.foods.length === 1) && !AND.test(text) && familyOf(one) === familyOf(two)) {
    if (two === familyOf(two)) needs.pop()
    else if (one === familyOf(one)) needs.shift()
  }
  return needs
}

// What there's a choice of in it.
const eitherOf = (text: string) => (OR.test(text) ? split(text, OR).flatMap((any) => split(any, STROKE)).flatMap((any) => split(any, /、/)) : [text])

// Whether it's a food in the tables, rather than one known only by its name.
export const isKnown = (need: Need) => need.foods.some((food) => LISTED.has(food))
// Whether its name is that of the food as such, 鱼 or 三文鱼, and not one it has for
// itself: 翘嘴鱼.
export const isAsListed = (need: Need) => !isKnown(need) || need.foods.length > 1 || isJust(need.name)
// What a kitchen is taken to have: salt for one, or either of butter or oil.
export const isStaple = (need: Need) => need.foods.some((food) => ALWAYS.has(food) || food === 'tool')
// One that a recipe had better mention: not salt, but star anise.
export const isWorthAMention = (need: Need) => isStaple(need) && !need.foods.some((food) => BASICS.has(food) || food === 'tool')
