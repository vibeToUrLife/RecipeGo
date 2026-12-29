// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { MAX_AMOUNT } from '@/lib/cook/match'
import { MAX_TYPED, typedThings } from '@/lib/cook/typed'

const read = (typed: string) => typedThings(typed).map(({ name, amount }) => (amount === null ? name : `${name}: ${amount}`))

describe('what’s typed to say what there is at home', () => {
  it.each([
    ['鸡肉 500g', '鸡肉: 500g'], ['鸡肉500g', '鸡肉: 500g'], ['500g鸡肉', '鸡肉: 500g'], ['500 g 鸡肉', '鸡肉: 500 g'], ['鸡蛋 6 个', '鸡蛋: 6 个'], ['鸡蛋6', '鸡蛋: 6'], ['两个番茄', '番茄: 两个'],
    ['番茄两个', '番茄: 两个'], ['半只鸡', '鸡: 半只'], ['葱一把', '葱: 一把'], ['约10个鸡蛋', '鸡蛋: 约10个'], ['盐 少许', '盐: 少许'],
    ['6 eggs', 'eggs: 6'], ['eggs 6', 'eggs: 6'], ['eggs x 6', 'eggs: 6'], ['2 cups milk', 'milk: 2 cups'], ['chicken breast 500 g', 'chicken breast: 500 g'], ['½ onion', 'onion: ½'], ['telur 6 biji', 'telur: 6 biji'],
    ['鸡蛋十二个', '鸡蛋: 十二个'], ['土豆 三四个', '土豆: 三四个'], ['鸡蛋 10多个', '鸡蛋: 10多个'], ['一打鸡蛋', '鸡蛋: 一打'], ['还剩3个鸡蛋', '鸡蛋: 还剩3个'], ['鸡蛋还有3个', '鸡蛋: 还有3个'], ['牛肉 1斤2两', '牛肉: 1斤2两'], ['牛肉一斤半', '牛肉: 一斤半'],
    ['牛肉 500克左右', '牛肉: 500克左右'], ['牛奶 250ml*4', '牛奶: 250ml*4'], ['鸡蛋 1盒（12个）', '鸡蛋: 1盒 12个'], ['牛奶快没了', '牛奶: 快没了'], ['很多鸡蛋', '鸡蛋: 很多'], ['一包半熟芝士', '半熟芝士: 一包'],
    ['a dozen eggs', 'eggs: a dozen'], ['2 cans of coconut milk', 'coconut milk: 2 cans'], ['half a cabbage', 'cabbage: half'], ['beef 1 1/2 kg', 'beef: 1 1/2 kg'], ['beef 1,5 kg', 'beef: 1,5 kg'], ['1,000 g rice', 'rice: 1,000 g'], ['lots of garlic', 'garlic: lots'],
    ['tofu x2', 'tofu: 2'], ['eggs: 6', 'eggs: 6'], ['seekor ayam', 'ayam: seekor'],
    // Said to someone, rather than listed.
    ['家里有鸡蛋', '鸡蛋'], ['some milk', 'milk'], ['a chicken', 'chicken'],
  ])('has how much there is of it in it: %s', (typed, thing) => expect(read(typed)).toEqual([thing]))

  it.each(['三文鱼', '五花肉', '八角', '十三香', '四季豆', '千层面', '和牛 A5', 'A2 牛奶', '牛奶 2%', '3合1咖啡', '100%果汁', '7up', 'olive oil', 'mac and cheese', 'T-bone steak', '有盐黄油', '有机菜', '一口肠', '千张', '2% milk', '7 up', 'half and half', '3 in 1 coffee', 'chinese 5 spice', '5号电池'])(
    'or the number is part of the name: %s', (typed) => expect(read(typed)).toEqual([typed]))

  it.each([
    ['鸡蛋、番茄，葱', ['鸡蛋', '番茄', '葱']], ['鸡蛋 番茄 葱', ['鸡蛋', '番茄', '葱']], ['鸡蛋 6个 番茄 2 个 葱', ['鸡蛋: 6个', '番茄: 2 个', '葱']], ['半斤虾 2个洋葱 牛奶', ['虾: 半斤', '洋葱: 2个', '牛奶']],
    ['eggs, 2 l milk, butter 250 g', ['eggs', 'milk: 2 l', 'butter: 250 g']], ['鸡蛋、', ['鸡蛋']],
    ['鸡蛋6个番茄2个葱1把', ['鸡蛋: 6个', '番茄: 2个', '葱: 1把']], ['番茄2鸡蛋3', ['番茄: 2', '鸡蛋: 3']], ['鸡蛋6,番茄2', ['鸡蛋: 6', '番茄: 2']], ['鸡蛋/番茄+葱', ['鸡蛋', '番茄', '葱']], ['鸡蛋 和 番茄', ['鸡蛋', '番茄']], ['鸡蛋跟番茄还有葱', ['鸡蛋', '番茄', '葱']],
    ['2 eggs 1 onion', ['eggs: 2', 'onion: 1']], ['6 eggs and 2 onions', ['eggs: 6', 'onions: 2']], ['1 kg chicken breast 6 eggs', ['chicken breast: 1 kg', 'eggs: 6']],
    // Copied from a list.
    ['1、鸡蛋 2、番茄', ['鸡蛋', '番茄']], ['1. eggs\n2. milk', ['eggs', 'milk']], ['- 鸡蛋\n- 牛奶 2盒', ['鸡蛋', '牛奶: 2盒']], ['• eggs\n• milk x2', ['eggs', 'milk: 2']],
  ])('or it’s several: %s', (typed, things) => expect(read(typed)).toEqual(things))

  it('is nothing without a name', () => {
    for (const typed of ['', '  ', '、', '500g', '两个', '-', '。。']) expect(read(typed)).toEqual([])
  })

  // Typed or pasted as long as the field takes it, and looked at with every letter.
  it('is read in no time, however strange it is', () => {
    const start = performance.now()
    for (const bit of ['一', '1', '1 ', '一个', '1个', '还有', '一二三四', '1.', ',1', 'x1', '1x', '1/', '(1)', '（', 'a ', 'half a ', '有', '家里有', '和 ', '很多', ' 1斤2两', '～', '\n', '1、鸡']) typedThings(bit.repeat(MAX_TYPED).slice(0, MAX_TYPED))
    expect(performance.now() - start).toBeLessThan(2000)
  })

  it('has no amount that’s longer than one can be', () => {
    const digits = `1${'0'.repeat(MAX_AMOUNT)}`
    expect(typedThings(`rice ${digits}`)).toEqual([{ name: `rice ${digits}`, amount: null }])
  })
})
