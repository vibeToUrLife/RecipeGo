import { describe, expect, it } from 'vitest'
import { asFilter, isQuick, kindsAmong, matches, NO_FILTER, searched } from '@/lib/recipe/filter'
import { aRecipe } from '@/lib/__tests__/a-recipe'

describe('isQuick', () => {
  const quick = (title: string, prep_minutes: number | null = null, cook_minutes: number | null = null) =>
    isQuick(aRecipe({ title, prep_minutes, cook_minutes }))

  it('goes by the prep and the cooking together, up to half an hour', () => {
    expect(quick('Soup', 10, 20)).toBe(true)
    expect(quick('Soup', 10, 21)).toBe(false)
    expect(quick('Soup', null, 30)).toBe(true)
    expect(quick('Soup', 5, null)).toBe(true)
  })

  it('goes by the name of one without times', () => {
    for (const title of ['快手早餐', '10分钟炒面', '10分鐘炒麵', '30 分钟晚餐', '15-Minute Pasta', '20 min noodles', 'Quick fried rice']) expect(quick(title), title).toBe(true)
    for (const title of ['Soup', '红烧肉', '90分钟慢炖牛腩', '45-minute lasagne', 'Quicke Lorraine']) expect(quick(title), title).toBe(false)
  })

  it('but believes the times over the name', () => {
    expect(quick('Quick beef stew', 20, 90)).toBe(false)
    expect(quick('10分钟炒面', 10, 40)).toBe(false)
    // Nought is as good as none.
    expect(quick('快手早餐', 0, 0)).toBe(true)
  })
})

describe('matches', () => {
  const soup = aRecipe({ kind: 'soup', cook_minutes: 20, favourite: true })
  const stew = aRecipe({ kind: 'meat', cook_minutes: 120 })

  it('lets everything through until something is chosen', () => {
    expect([soup, stew].filter((r) => matches(r, NO_FILTER))).toEqual([soup, stew])
  })

  it('wants all that’s chosen', () => {
    expect([soup, stew].filter((r) => matches(r, { favourite: true, quick: true, category: 'soup' }))).toEqual([soup])
    expect([soup, stew].filter((r) => matches(r, { favourite: true, quick: false, category: 'meat' }))).toEqual([])
    expect([soup, stew].filter((r) => matches(r, { favourite: false, quick: false, category: 'meat' }))).toEqual([stew])
  })
})

describe('searched', () => {
  const recipe = aRecipe({ title: '番茄炒蛋', ingredient_names: ['番茄', '鸡蛋', 'Crème fraîche'] })

  it('finds a recipe by its name, or by an ingredient, which it names', () => {
    expect(searched(recipe, '炒蛋')).toEqual({})
    expect(searched(recipe, '鸡蛋')).toEqual({ via: '鸡蛋' })
    expect(searched(recipe, '牛肉')).toBeNull()
    // Both: no need to explain.
    expect(searched(recipe, '番茄')).toEqual({})
  })

  it('whatever the capitals, accents, spaces around it and kind of characters', () => {
    expect(searched(recipe, '  CREME Fraiche ')).toEqual({ via: 'Crème fraîche' })
    expect(searched(recipe, '雞蛋')).toEqual({ via: '鸡蛋' })
    expect(searched(aRecipe({ title: '雞湯' }), '鸡汤')).toEqual({})
  })

  it('finds every one while nothing is typed', () => {
    expect(searched(recipe, '')).toEqual({})
    expect(searched(recipe, '  ')).toEqual({})
  })
})

describe('kindsAmong', () => {
  it('names each kind once, always in the same order', () => {
    expect(kindsAmong([aRecipe({ kind: 'dessert' }), aRecipe({ kind: 'meat' }), aRecipe({ kind: 'dessert' })])).toEqual(['meat', 'dessert'])
  })

  it('has nothing to choose by when they’re all of one', () => {
    expect(kindsAmong([aRecipe({ kind: 'soup' }), aRecipe({ kind: 'soup' })])).toEqual([])
    expect(kindsAmong([])).toEqual([])
  })
})

describe('asFilter', () => {
  it('takes one back as it was', () => {
    const filter = { favourite: true, quick: true, category: 'soup' as const }
    expect(asFilter(JSON.parse(JSON.stringify(filter)))).toEqual(filter)
  })

  it('makes nothing of what it can’t be', () => {
    for (const odd of [null, undefined, 'soup', 7, [], { category: 'pudding' }, { favourite: 1, quick: 'yes', category: ['soup'] }]) {
      expect(asFilter(odd)).toEqual(NO_FILTER)
    }
    expect(asFilter({ quick: true, category: '__proto__', extra: 1 })).toEqual({ ...NO_FILTER, quick: true })
  })
})
