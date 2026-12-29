// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { homeThings, isOneOf, kitchen, matchRecipes, normalizeIng, notThere, type CookRecipe, type HomeRow } from '@/lib/cook/match'

// By the foods alone: "egg", "pan?" for one that needn't be, "butter|oil" for either.
const recipe = (title: string, ...foods: string[]): CookRecipe => ({
  id: title, title, staples: ['salt', 'flour'], also: [],
  needs: foods.map((food) => ({ name: food, foods: food.replace('?', '').split('|'), ...(food.endsWith('?') && { optional: true }) })),
})
const row = (name: string, ...foods: string[]): HomeRow => ({ name, amount: null, short: name, foods: foods.length ? foods : [name], keys: foods.length ? foods : [name] })
const home = (...names: string[]) => homeThings(names.map((name) => row(name)))
const match = (recipes: CookRecipe[], have: string[], picked: string[] = [], locale: 'en' | 'zh' = 'en') => {
  const things = home(...have)
  const { ready, almost, more } = matchRecipes(recipes, things, things.filter((thing) => picked.includes(thing.name)), locale)
  return { ready: ready.map((r) => r.title), almost: almost.map((r) => r.title), more: more.map((r) => r.title), all: [...ready, ...almost, ...more] }
}

it('normalizes a name', () => expect(normalizeIng('  Flour ')).toBe('flour'))

describe('a kitchen', () => {
  it('has a food as such if there’s any kind of it, and any kind if there’s that, but one kind isn’t another', () => {
    const has = kitchen(['chicken/breast', 'pork'])
    expect([['chicken/breast'], ['chicken'], ['pork/belly'], ['beef', 'pork']].map(has)).toEqual([true, true, true, true])
    expect([['chicken/wing'], ['beef'], []].map(has)).toEqual([false, false, false])
  })

  it('has any sort of it that’s wanted if there’s another', () => {
    const has = kitchen(['stock~beef', 'mushroom/shiitake~dried'])
    expect([['stock~chicken'], ['stock'], ['mushroom/shiitake'], ['mushroom'], ['mushroom/oyster']].map(has)).toEqual([true, true, true, true, false])
  })

  // Pork may be ribs, but whoever has only ribs hasn't any pork.
  it('has a cut that’s a thing of its own if there’s the meat, but not the other way round', () => {
    expect(kitchen(['pork'])(['pork>rib'])).toBe(true)
    expect([['pork'], ['pork/belly'], ['pork>rib']].map(kitchen(['pork>rib']))).toEqual([false, false, true])
  })

  it('has a food where one of the things is it, or a kind of it, not where one would only do for it', () => {
    const things = home('chicken', 'fish/cod', 'pork>rib', 'stock~beef')
    expect(['chicken', 'chicken/breast', 'chicken>wing', 'fish', 'fish/cod', 'fish/tuna', 'pork', 'pork>rib', 'stock', 'egg'].filter((food) => isOneOf(food, things)))
      .toEqual(['chicken', 'fish', 'fish/cod', 'pork>rib', 'stock'])
  })
})

describe('what there is at home', () => {
  it('is one thing however many names it’s there under, by the shortest', () => {
    expect(homeThings([{ ...row('西红柿', 'tomato'), amount: '2个' }, row('葱姜', 'spring onion', 'ginger'), { ...row('番茄', 'tomato'), amount: '一盒' }, row('姜葱', 'ginger', 'spring onion')])).toEqual([
      { name: '番茄', amount: '2个 + 一盒', foods: ['tomato'], keys: ['tomato'], names: ['西红柿', '番茄'] },
      { name: '葱姜', amount: '', foods: ['spring onion', 'ginger'], keys: ['spring onion', 'ginger'], names: ['葱姜', '姜葱'] },
    ])
  })

  it('is several where they’re only of one food', () => {
    expect(homeThings([row('鸡蛋', 'egg'), { ...row('土鸡蛋', 'egg'), keys: ['egg=土鸡蛋'] }]).map((thing) => thing.name)).toEqual(['鸡蛋', '土鸡蛋'])
  })

  it('has some things in it already, under whatever name', () => {
    const [eggs, both, milk] = [row('鸡蛋', 'egg'), row('eggs and milk', 'egg', 'milk'), row('milk')]
    expect(notThere([eggs, both, milk], [row('eggs', 'egg')])).toEqual([both, milk])
  })
})

describe('what can be cooked', () => {
  const omelette = recipe('Omelette', 'egg', 'butter|oil', 'chive?'), pancakes = recipe('Pancakes', 'egg', 'milk'), stew = recipe('Stew', 'beef', 'carrot', 'potato', 'onion', 'stock')

  it('is all there for, whichever of two will do, and without what needn’t be', () => {
    expect(match([omelette, pancakes, stew], ['egg', 'oil'])).toMatchObject({ ready: ['Omelette'], almost: ['Pancakes'], more: [] })
  })

  it('says what of it is there and what’s missing', () => {
    const [found] = match([omelette], ['egg', 'chive']).all
    expect([found.uses.map((need) => need.name), found.missing.map((need) => need.name)]).toEqual([['egg', 'chive?'], ['butter|oil']])
  })

  it('or wants up to three things, or more, but nothing if none of it is there', () => {
    expect(match([stew], ['onion', 'stock'])).toMatchObject({ almost: ['Stew'], more: [] })
    expect(match([stew], ['onion'])).toMatchObject({ almost: [], more: ['Stew'] })
    expect(match([stew, pancakes], ['fish'])).toMatchObject({ ready: [], almost: [], more: [] })
  })

  it('comes with the least missing first, then what uses the most up, then by its title in the page’s language', () => {
    const recipes = [recipe('酱油炒饭', 'rice', 'x'), recipe('米汤', 'rice', 'y'), recipe('白粥', 'rice', 'z'), recipe('three', 'rice', 'egg', 'x'), recipe('two', 'rice', 'x', 'y')]
    expect(match(recipes, ['rice', 'egg'], [], 'zh').almost).toEqual(['three', '白粥', '酱油炒饭', '米汤', 'two'])
  })

  it('is only what uses what’s picked, that with the most of it first', () => {
    const recipes = [recipe('Egg drop soup', 'egg', 'stock', 'x'), recipe('Boiled egg', 'egg'), recipe('Egg and tomato', 'egg', 'tomato', 'y'), recipe('Fried rice', 'rice'), recipe('Tomato salad', 'tomato', 'x')]
    const have = ['egg', 'tomato', 'rice', 'stock']
    expect(match(recipes, have, ['egg'])).toMatchObject({ ready: ['Boiled egg'], almost: ['Egg and tomato', 'Egg drop soup'] })
    expect(match(recipes, have, ['egg', 'tomato'])).toMatchObject({ ready: ['Boiled egg'], almost: ['Egg and tomato', 'Egg drop soup', 'Tomato salad'] })
    expect(match(recipes, have, ['stock'])).toMatchObject({ ready: [], almost: ['Egg drop soup'] })
  })

  // Nobody has to note it, but some do, and want to know what to bake.
  it('goes by what every kitchen has only when it’s picked', () => {
    expect(match([stew, pancakes], ['flour'])).toMatchObject({ almost: [], more: [] })
    expect(match([stew, pancakes], ['flour'], ['flour'])).toMatchObject({ almost: ['Pancakes'], more: ['Stew'] })
  })
})
