// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { atHomeFor, cookRecipes, homeRows, ideasFrom, isNoFood, toUseUp, typedFoods, usedOf, usesOf } from '@/lib/cook/at-home'
import { typedThings } from '@/lib/cook/typed'

const recipe = (id: string, ...ingredients: string[]) => ({ id, title: id, ingredients })
const at = (...names: string[]) => names.map((name) => ({ name, amount: null }))

describe('what a recipe takes', () => {
  const [braised] = cookRecipes([recipe('红烧肉', '五花肉 500克', '葱、姜、蒜', '冰糖 30g', '生抽 2勺', '八角 2个', '料酒', '香菜（可选）', '鸡蛋 2个（可不放）')])

  it('is each thing once, by its short name, but for what every kitchen has', () => {
    expect(braised.needs).toEqual([
      { name: '五花肉', foods: ['pork/belly'] },
      { name: '葱', foods: ['spring onion'] },
      { name: '姜', foods: ['ginger'] },
      { name: '蒜', foods: ['garlic'] },
      { name: '香菜', foods: ['cilantro'], optional: true },
      { name: '鸡蛋', foods: ['egg'], optional: true },
    ])
    expect(braised.staples.sort()).toEqual(['cooking wine', 'soy sauce', 'spice', 'sugar'])
  })

  it('mentions the seasonings that aren’t in every kitchen', () => {
    expect(braised.also).toEqual(['八角', '料酒'])
  })

  it('counts what’s asked for twice once, and in earnest if it is once', () => {
    const [salad] = cookRecipes([recipe('salad', 'eggs (optional)', '2 eggs', 'tomatoes', 'chopped tomatoes, to serve')])
    expect(salad.needs).toEqual([{ name: 'eggs', foods: ['egg'] }, { name: 'tomatoes', foods: ['tomato'] }, { name: 'chopped tomatoes', foods: ['tomato>canned'], optional: true }])
  })

  it.each([
    '香菜（可选）', '葱花（可不放）', '薄荷叶（装饰用）', '熟芝麻 可选', '可选：香菜', 'parsley, optional', 'fresh basil for garnish', 'lime wedges, to serve', 'avocado, if desired', 'cheddar (if using)', 'optional: chopped walnuts',
  ])('needn’t have %s', (row) => expect(cookRecipes([recipe('a', row)])[0].needs.every((need) => need.optional)).toBe(true))

  // What's optional here is a little more of it, or what else will do.
  it.each([
    '牛肉（可选牛腩肉或牛尾肉）', '鸡腿肉（可选用鸡胸肉代替）', '草莓，留几颗装饰', 'cold butter, plus more for topping', 'parmesan cheese, plus more for serving', 'yogurt (plus more for garnish)', 'butter (if using salted butter, leave out the salt)', 'pumpkin puree, if using canned',
  ])('but must have %s', (row) => expect(cookRecipes([recipe('a', row)])[0].needs.map((need) => !!need.optional)).toEqual([false]))

  it('leaves out the names of its parts, and recipes that say nothing', () => {
    expect(cookRecipes([recipe('empty')])).toEqual([])
    expect(cookRecipes([recipe('cake', 'For the frosting:', '调料：', '2 eggs', 'for the chicken', '【主料】', 'To serve', '注：鸡蛋要新鲜')])[0].needs.map((need) => need.name)).toEqual(['eggs'])
    // Nor is a line between two parts.
    expect(cookRecipes([recipe('cake', '-----', '2 eggs', '* * *', '=====', '——', ' ', '🥬')])[0].needs.map((need) => need.name)).toEqual(['eggs', '🥬'])
    // Where most of them end in a colon, that says nothing.
    expect(cookRecipes([recipe('stew', '鸡肉：', '洋葱：', '椰浆')])[0].needs.map((need) => need.name)).toEqual(['鸡肉', '洋葱', '椰浆'])
  })

  it('and so does a list of things to buy, one at a time', () => {
    expect(['For the sauce', '调料：', '酱汁:', '-----', 'Notes: use fresh basil'].filter((row) => !isNoFood(row))).toEqual([])
    expect(['鸡肉：', '酱油', 'sauce', 'eggs'].filter(isNoFood)).toEqual([])
  })
})

describe('what there is at home', () => {
  it('has its short name, the foods it is, and what tells it from others', () => {
    expect(homeRows([{ name: 'boneless skinless chicken thighs', amount: '500 g' }, { name: '西红柿', amount: null }, { name: '葱、姜', amount: null }, { name: '土鸡蛋', amount: null }, { name: '黄油或植物油', amount: null }])).toEqual([
      { name: 'boneless skinless chicken thighs', amount: '500 g', short: 'Chicken thighs', foods: ['chicken/leg'], keys: ['chicken/leg'] },
      { name: '西红柿', amount: null, short: '西红柿', foods: ['tomato'], keys: ['tomato'] },
      { name: '葱、姜', amount: null, short: '葱、姜', foods: ['spring onion', 'ginger'], keys: ['spring onion', 'ginger'] },
      // One the tables have only the general word for is a thing of its own.
      { name: '土鸡蛋', amount: null, short: '土鸡蛋', foods: ['egg'], keys: ['egg=土鸡蛋'] },
      { name: '黄油或植物油', amount: null, short: '黄油或植物油', foods: ['butter', 'oil'], keys: ['butter|oil'] },
    ])
  })

  it('is found for the names on a list, or in a recipe', () => {
    const home = atHomeFor(['番茄，切块', '鸡胸肉', '葱、姜、蒜', '牛奶', 'constructor'], at('西红柿', '鸡肉', '姜', '小葱', '盐'))
    expect([...home].map(([name, things]) => [name, things.map((thing) => thing.name)])).toEqual([['番茄，切块', ['西红柿']], ['鸡胸肉', ['鸡肉']], ['葱、姜、蒜', ['姜', '小葱']]])
  })
})

// The page makes a first guess at it (lib/cook/typed.ts); this one knows its foods.
describe('what’s typed to say what there is at home', () => {
  const read = (typed: string) => typedFoods(typed).map(({ name, amount }) => (amount === null ? name : `${name}: ${amount}`))

  it.each([
    // How it is isn't a thing of its own, nor is half a name.
    ['冷冻 虾仁 一包', ['冷冻 虾仁: 一包']], ['五花肉 切片', ['五花肉 切片']], ['豆腐 一盒 嫩', ['豆腐 嫩: 一盒']], ['日本 豆腐', ['日本 豆腐']], ['红 萝卜', ['红 萝卜']], ['Maggi 面 2包', ['Maggi 面: 2包']],
    // More than one.
    ['鸡蛋和番茄', ['鸡蛋', '番茄']], ['葱姜蒜 鸡蛋', ['葱', '姜', '蒜', '鸡蛋']], ['鸡蛋 butter 牛奶', ['鸡蛋', 'butter', '牛奶']], ['折耳根 鸡蛋', ['折耳根', '鸡蛋']], ['老干妈 辣酱', ['老干妈', '辣酱']],
    ['有机 菠菜 一把 豆腐', ['有机 菠菜: 一把', '豆腐']], ['速冻 水饺 2包', ['速冻 水饺: 2包']],
    ['eggs milk butter', ['eggs', 'milk', 'butter']], ['chicken breast eggs milk', ['chicken breast', 'eggs', 'milk']], ['eggs and milk', ['eggs', 'milk']], ['red onion garlic ginger', ['red onion', 'garlic', 'ginger']],
    // One, for all its words.
    ['oat milk', ['oat milk']], ['half and half', ['half and half']], ['mac and cheese', ['mac and cheese']], ['bread milk', ['bread milk']], ['chicken noodle soup', ['chicken noodle soup']], ['和牛 A5', ['和牛 A5']], ['7 up', ['7 up']],
  ])('%s', (typed, things) => expect(read(typed)).toEqual(things))

  it('is a thing, whatever it is, and nothing without a name', () => {
    expect(['折耳根', 'zorbel', '5号电池', '🥬'].map(read)).toEqual([['折耳根'], ['zorbel'], ['5号电池'], []])
    expect(['', ' ', '、', '500g', '很多'].flatMap(typedFoods)).toEqual([])
  })

  it('is what the page took it for, where that’s plain', () => {
    for (const typed of ['鸡蛋6个番茄2个', '鸡蛋、番茄 3个', '鸡蛋 番茄', '2 eggs, 1 onion', 'eggs 12 pcs', 'telur 10 biji']) expect(typedFoods(typed)).toEqual(typedThings(typed))
  })
})

describe('what there is at home to choose a dish by', () => {
  it('is neither what every kitchen has, nor what goes with everything', () => {
    expect(toUseUp(at('盐', '酱油', 'olive oil', '姜', '葱', 'garlic', '香菜', '小米辣'))).toEqual([])
    expect(toUseUp(at('盐', '番茄', '西红柿', '姜', '鸡腿')).map((thing) => thing.names)).toEqual([['番茄', '西红柿'], ['鸡腿']])
  })

  const recipes = [
    { id: 'eggs', title: '番茄炒蛋', ingredients: ['番茄 2个', '鸡蛋 3个', '盐', '葱花（可选）'] },
    { id: 'wings', title: '可乐鸡翅', ingredients: ['鸡中翅', '可乐', '姜', '生抽'] },
    { id: 'soup', title: '姜茶', ingredients: ['姜', '红糖'] },
    { id: 'none', title: '空', ingredients: [] },
  ]

  it('tells what each recipe uses of it, and how much it wants besides', () => {
    expect(usesOf(recipes, at('西红柿', '鸡肉', '姜'))).toEqual(new Map([
      ['eggs', { uses: ['西红柿'], missing: 1 }], // eggs; the green onion may be left out
      ['wings', { uses: ['鸡肉'], missing: 1 }], // the cola; ginger is there
    ]))
    expect(usesOf(recipes, at('鸡蛋', '番茄')).get('eggs')).toEqual({ uses: ['鸡蛋', '番茄'], missing: 0 })
  })

  it('is nothing with nothing there', () => {
    expect(usesOf(recipes, [])).toEqual(new Map())
    expect(usesOf(recipes, at('姜', '盐'))).toEqual(new Map())
  })
})

describe('what a meal took of what’s at home', () => {
  const stew = ['调料：', '盐', '五花肉 500克，切块', '土豆', '葱、姜、蒜', '香菜（可选）']

  it('is each thing it takes, in the recipe’s order, as it’s kept', () => {
    const home = [...at('姜', '盐', '牛奶', '香菜', '猪肉'), { name: '马铃薯', amount: '2个' }, { name: '土豆', amount: '1袋' }]
    expect(usedOf(stew, home)).toEqual([
      { name: '猪肉', amount: '', rows: at('猪肉') },
      { name: '土豆', amount: '2个 + 1袋', rows: [{ name: '马铃薯', amount: '2个' }, { name: '土豆', amount: '1袋' }] },
      { name: '姜', amount: '', rows: at('姜') },
      { name: '香菜', amount: '', rows: at('香菜') },
    ])
  })

  it('may be nothing', () => {
    expect(usedOf(stew, at('牛奶', '盐'))).toEqual([])
    expect(usedOf(stew, [])).toEqual([])
    expect(usedOf([], at('土豆'))).toEqual([])
  })
})

describe('what to say is at home with a tap', () => {
  it('is what the most recipes take, by the name most of them have for it', () => {
    const ideas = ideasFrom(cookRecipes([recipe('a', '西红柿', '鸡蛋', '盐'), recipe('b', '番茄', '鸡蛋', '鸡腿'), recipe('c', '番茄，切块', '鸡蛋', '鸡翅', '黄油或牛奶')]))
    // A cut of chicken is as good as another, but for its wings.
    expect(ideas).toEqual([{ name: '鸡蛋', food: 'egg' }, { name: '番茄', food: 'tomato' }, { name: '鸡肉', food: 'chicken' }, { name: '鸡翅', food: 'chicken>wing' }])
  })

  it('has what goes with everything last', () => {
    expect(ideasFrom(cookRecipes([recipe('a', '葱、姜、蒜', '小米辣', '香菜', '土豆'), recipe('b', '葱', '姜', '洋葱')])).map((idea) => idea.name)).toEqual(['洋葱', '土豆', '姜', '葱', '小米辣', '香菜', '蒜'])
  })

  it('is in the language of the recipes, and starts with a capital', () => {
    expect(ideasFrom(cookRecipes([recipe('a', '2 chicken breasts', 'large eggs')])).map((idea) => idea.name)).toEqual(['Chicken', 'Eggs'])
  })
})
