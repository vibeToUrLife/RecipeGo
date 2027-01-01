import 'server-only'
import { isAsListed, isKnown, isNothing, isStaple, isWorthAMention, needsOf, thingsIn, type Need } from '@/lib/cook/food'
import { capital, homeThings, kitchen, normalizeIng, sortless, type AtHome, type CookNeed, type CookRecipe, type HomeRow, type HomeThing, type Idea, type RecipeIngredients, type UsedThing } from '@/lib/cook/match'
import { each, typedParts } from '@/lib/cook/typed'

// Gets what's at home and the recipes ready to be compared (lib/cook/match.ts):
// every name with the foods it stands for (lib/cook/food.ts).

const OPTIONAL = /\boptional\b|\b(?:to|for) (?:serve|serving|garnish(?:ing)?|decorat(?:e|ion|ing)|toppings?)\b|\bas (?:a )?garnish\b|\bif (?:desired|you like|available)\b|\bif using\W*$|^\W*(?:toppings?|garnish(?:es)?)[^:：]*[:：]|可选(?![\u4e00-\u9fff])|可选[的项配料加放]|可不[放加用]|可以不[放加用]|可无|可省|可有可无|选[配加]|装饰|点缀|摆盘|没有可以不|没有就不|没有也/i
// Of the thing itself, that is, and not of a little more of it: "butter, plus more
// for topping", 草莓，留几颗装饰.
const MORE_OF_IT = /\b(?:plus|and|with)(?: \w+)? (?:more|extra|additional|some)\b(?! virgin)[^()（）]*|留[^，,。；;）)]*|[和及与、][^，,。；;）)、]{0,6}(?:装饰|点缀|摆盘)/gi
// The name of a part of the recipe, or a note, rather than something in it, and a
// line between two. A colon is no sign of that where most have one.
const HEADING = /^\s*for (?:the|a|an|your) [^:：]*[:：]?\s*$|^\s*(?:to|for) (?:serv(?:e|ing)|finish(?:ing)?|garnish|decorat(?:e|ion)|assembl[ey]|top(?:ping)?)\s*$|^\s*(?:【[^【】]*】|\[[^[\]]*\]|(?:主|辅|配|用|原|材|调|小|必须配|可选配|进阶配)料|食材|工具)\s*[:：]?\s*$|^\W*(?:注意?|备注|提示|小?贴士|说明|(?:chef'?s )?(?:notes?|tips?))\s*[:：]/i, COLON = /[:：]\s*$/, LINE = /^[\s\p{P}\p{Sm}\p{Sk}]*$/u

const isHeading = (row: string) => LINE.test(row) || HEADING.test(row)
// On its own, on a shopping list say, there's no telling what the others have.
export const isNoFood = (row: string) => isHeading(row) || (COLON.test(row) && !needsOf(row).some(isKnown))

export function cookRecipes(recipes: Omit<RecipeIngredients, 'room_id'>[]): CookRecipe[] {
  return recipes.flatMap(({ id, title, image_path, kind, ingredients }) => {
    if (ingredients.length === 0) return []
    const needs = new Map<string, CookNeed>(), staples = new Set<string>(), also = new Set<string>()
    const colons = ingredients.filter((row) => COLON.test(row)).length > ingredients.length / 2
    for (const row of ingredients) {
      if (isHeading(row) || (COLON.test(row) && !colons)) continue
      const its = needsOf(row), optional = OPTIONAL.test(row.replace(MORE_OF_IT, ''))
      for (const need of its) {
        if (isStaple(need)) {
          for (const food of need.foods) staples.add(food)
          if (!optional && isWorthAMention(need)) also.add(need.name)
          continue
        }
        const key = need.foods.join('|'), had = needs.get(key)
        // Asked for twice, and once in earnest, it's not optional.
        if (had && (!had.optional || optional)) continue
        needs.set(key, { ...need, ...(optional && { optional }) })
      }
    }
    return [{ id, title, image_path, kind, needs: [...needs.values()], staples: [...staples], also: [...also] }]
  })
}

export function homeRows(rows: AtHome[]): HomeRow[] {
  return rows.map((row) => {
    const needs = needsOf(row.name)
    return {
      ...row,
      short: capital(needs.length === 1 ? needs[0].name : row.name),
      foods: [...new Set(needs.flatMap((need) => need.foods))],
      keys: needs.map((need) => need.foods.join('|') + (isAsListed(need) ? '' : `=${normalizeIng(need.name)}`)),
    }
  })
}

// What's typed to say what there is at home, by who knows what's a food and what
// only says how one is: 冷冻 虾仁, 豆腐 一盒 嫩.
export function typedFoods(typed: string): AtHome[] {
  const things: AtHome[] = []
  for (const its of typedParts(typed)) {
    const last = things.at(-1)
    if (last && isNothing(its.name)) last.name += ` ${its.name}`
    else things.push(...each(thingsIn(its.name), its))
  }
  return things
}

// What there is at home of each of these, by its name as it's given: those of a
// shopping list, or a recipe.
export function atHomeFor(names: string[], rows: AtHome[]): Map<string, HomeThing[]> {
  const things = homeThings(homeRows(rows)).map((thing) => ({ thing, is: kitchen(thing.foods) }))
  return new Map(names.flatMap((name): [string, HomeThing[]][] => {
    const needs = needsOf(name), words = normalizeIng(name)
    const there = things.filter(({ is }) => needs.some((need) => is(need.foods))).map(({ thing }): HomeThing => {
      const said = needs.length === 1 && needs[0].foods.length === 1 && [normalizeIng(thing.name), ...thing.names].some((its) => words.includes(its))
      return said ? { ...thing, said } : thing
    })
    return there.length === 0 ? [] : [[name, there]]
  }))
}

// What a meal took of what there is at home, in the order its recipe has it: to
// ask which of it is used up. That's not asked of what every kitchen has.
export function usedOf(ingredients: string[], rows: AtHome[]): UsedThing[] {
  const needs = cookRecipes([{ id: '', title: '', ingredients }])[0]?.needs ?? []
  return homeThings(homeRows(rows))
    .map((thing) => ({ ...thing, at: needs.findIndex((need) => kitchen(thing.foods)(need.foods)) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ name, amount, names }) => ({ name, amount, rows: rows.filter((row) => names.includes(row.name)) }))
}

// These go with nearly everything: no dish is chosen for using them up.
const ALONG = /^(?:spring onion|ginger|garlic|chilli|cilantro)(?:[/~]|$)/

// What there is at home to choose a dish by.
export function toUseUp(rows: AtHome[]): HomeThing[] {
  const food = rows.filter((row) => !needsOf(row.name).every(isStaple))
  return homeThings(homeRows(food)).filter((thing) => !thing.foods.every((its) => ALONG.test(its)))
}

// What each recipe uses of that, and how many things it wants that aren't there,
// by the recipe's id; those that use nothing are left out. For the random fill
// (lib/plan/random-fill.ts).
export function usesOf(recipes: Parameters<typeof cookRecipes>[0], rows: AtHome[]): Map<string, { uses: string[]; missing: number }> {
  const things = toUseUp(rows).map((thing) => ({ key: thing.names[0], is: kitchen(thing.foods) }))
  if (things.length === 0) return new Map()
  const isThere = kitchen(homeRows(rows).flatMap((row) => row.foods))
  return new Map(cookRecipes(recipes).flatMap(({ id, needs }): [string, { uses: string[]; missing: number }][] => {
    const uses = things.filter(({ is }) => needs.some((need) => is(need.foods))).map(({ key }) => key)
    const missing = needs.filter((need) => !need.optional && !isThere(need.foods)).length
    return uses.length === 0 ? [] : [[id, { uses, missing }]]
  }))
}

// Of these, a cut is as good as another to look for something to cook, but for
// those that are a thing of their own: chicken wings, ribs.
const WHOLE: Record<string, { en: string; zh: string }> = {
  chicken: { en: 'Chicken', zh: '鸡肉' }, pork: { en: 'Pork', zh: '猪肉' }, beef: { en: 'Beef', zh: '牛肉' },
}
const MOST_IDEAS = 200

// The foods the recipes take, those that most of them do first, each by the name
// they have for it most often.
export function ideasFrom(recipes: CookRecipe[]): Idea[] {
  const foods = new Map<string, { uses: number; names: Map<string, number> }>()
  for (const { needs } of recipes) {
    const here = new Map<string, Need>()
    for (const need of needs) {
      if (need.foods.length > 1) continue
      const its = sortless(need.foods[0]), family = its.split('/')[0], food = WHOLE[family] ? family : its
      if (!here.has(food)) here.set(food, need)
    }
    for (const [food, need] of here) {
      const its = foods.get(food) ?? { uses: 0, names: new Map<string, number>() }, name = normalizeIng(need.name)
      its.uses++
      its.names.set(name, (its.names.get(name) ?? 0) + 1)
      foods.set(food, its)
    }
  }
  const before = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return [...foods]
    .sort(([a, { uses: m }], [b, { uses: n }]) => n - m || before(a, b))
    .slice(0, MOST_IDEAS)
    // What goes with everything is of little use to choose by.
    .sort(([a], [b]) => Number(ALONG.test(a)) - Number(ALONG.test(b)))
    .map(([food, { names }]) => {
      const [name] = [...names].sort(([a, m], [b, n]) => n - m || a.length - b.length || before(a, b))[0]
      return { name: WHOLE[food]?.[/\p{Script=Han}/u.test(name) ? 'zh' : 'en'] ?? capital(name), food }
    })
}
