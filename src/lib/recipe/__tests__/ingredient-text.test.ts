import { describe, expect, it } from 'vitest'
import { translate, type Locale } from '@/lib/i18n'
import { VALID_UNITS } from '@/lib/unit-options'
import { amountText, readAmount, readRow, settle, shownAs, splitLine, type From, type Typed } from '@/lib/recipe/ingredient-text'

const zh = (key: string) => translate('zh', key)
const en = (key: string) => translate('en', key)
const typed = (name: string, amount = ''): Typed => ({ name, amount })

describe('a line with the amount typed along', () => {
  it.each([
    ['鸡胸 200g', '鸡胸', '200', 'g'],
    ['鸡胸200克', '鸡胸', '200', 'g'],
    ['200g 鸡胸', '鸡胸', '200', 'g'],
    ['葱 1根', '葱', '1', 'piece'],
    ['2个鸡蛋', '鸡蛋', '2', 'piece'],
    ['2鸡蛋', '鸡蛋', '2', ''],
    ['2香菇', '香菇', '2', ''],
    ['番茄2', '番茄', '2', ''],
    ['鸡蛋2个（打散）', '鸡蛋（打散）', '2', 'piece'],
    ['半杯糖', '糖', '0.5', 'cup'],
    ['牛奶 2盒', '牛奶（盒）', '2', ''],
    ['盐 少许', '盐', '', 'to taste'],
    ['salt to taste', 'salt', '', 'to taste'],
    ['Salt and pepper, to taste', 'Salt and pepper', '', 'to taste'],
    ['2 eggs', 'eggs', '2', ''],
    ['eggs 2', 'eggs', '2', ''],
    ['half cup sugar', 'sugar', '0.5', 'cup'],
    ['flour 2 cups', 'flour', '2', 'cup'],
    ['salt ½ tsp', 'salt', '0.5', 'tsp'],
    ['ayam 500g', 'ayam', '500', 'g'],
    ['13香 1勺', '13香', '1', 'tbsp'],
    ['3合1咖啡 2包', '3合1咖啡（包）', '2', ''],
    ['80/20 ground beef 1 lb', '80/20 ground beef', '1', 'lb'],
    ['小米椒 3,4个', '小米椒', '4', 'piece'],
    ['豆腐 ~200g', '豆腐', '200', 'g'],
    ['2箱牛奶', '牛奶（箱）', '2', ''],
    ['可乐 330ml x 6', '可乐 330ml', '6', ''],
    ['可乐 330ml*6', '可乐 330ml', '6', ''],
    ['coke 330ml x6', 'coke 330ml', '6', ''],
  ])('%s', (line, name, qty, unit) => {
    expect(splitLine(line)).toEqual({ name, qty, unit })
  })

  // Nothing told, or a number that belongs to the name.
  it.each(['油', '葱花', '五花肉', '7喜', '100plus', '4ever 2', '5香粉', '13香', '7 up', '1斤半排骨', '2碗半水', '84消毒液', '502胶水', '999感冒灵', '6寸蛋糕', '12/31 蛋糕', 'vitamin D 1000', 'diapers size 4', '3M 胶带', '9层塔', '5号电池', 'flour 00', 'Chinese 5 spice', '200g', '两个', '适量', 'to taste', '', '  ',
    '番茄 2个 大的', '鸡胸 200g，葱 1根'])('%s stays as it is', (line) => {
    expect(splitLine(line)).toBeNull()
  })

  it('takes only an amount that says what of, where there’s one already', () => {
    expect(splitLine('鸡胸 300g', true)).toEqual({ name: '鸡胸', qty: '300', unit: 'g' })
    expect(splitLine('牛奶 3盒', true)).toEqual({ name: '牛奶（盒）', qty: '3', unit: '' })
    for (const line of ['番茄2', '2 eggs', 'eggs 2', '雪碧 7']) expect(splitLine(line, true)).toBeNull()
  })
})

describe('an amount in its own box', () => {
  it.each([
    ['200g', 200, 'g', ''], ['200 克', 200, 'g', ''], ['2', 2, null, ''], ['½', 0.5, null, ''], ['1½ 茶匙', 1.5, 'tsp', ''], ['1/2杯', 0.5, 'cup', ''],
    ['2只', 2, 'piece', ''], ['两个', 2, 'piece', ''], ['一个半', 1.5, 'piece', ''], ['2-3', 3, null, ''], ['２ 个', 2, 'piece', ''],
    ['适量', null, 'to taste', ''], ['to taste', null, 'to taste', ''], ['a pinch', 1, 'pinch', ''], ['half cup', 0.5, 'cup', ''], ['3 cloves', 3, 'clove', ''],
    ['2盒', 2, null, '（盒）'], ['一大把', 1, null, '（大把）'], ['2盅', 2, null, '（盅）'], ['1 can', 1, null, ' (can)'], ['2个（打散）', 2, 'piece', '（打散）'],
  ])('%s', (text, quantity, unit, more) => {
    expect(readAmount(text)).toEqual({ quantity, unit, more })
  })

  it.each(['', ' ', '一撮撮', 'some', 'a handful or so', '随便', '0', '0 克', '999999999 g', '-3'])('“%s” isn’t one', (text) => {
    expect(readAmount(text)).toBeNull()
  })
})

describe('how much, in words', () => {
  it('says more than one of a thing so in English', () => {
    expect([[1, 'cup'], [2, 'cup'], [0.5, 'cup'], [1.5, 'pinch'], [200, 'g'], [3, ''], [null, 'to taste'], [null, '']].map(([n, unit]) => amountText(n as number, unit as 'g', en)))
      .toEqual(['1 cup', '2 cups', '½ cup', '1½ pinches', '200 g', '3', 'to taste', ''])
    expect(amountText(2, 'cup', zh)).toBe('2 杯')
  })
})

// Everything the database can hold comes back from the form the way it went in,
// and what's shown of it is read for what it is.
describe.each(['en', 'zh'] as Locale[])('what’s stored, in %s', (locale) => {
  const t = (key: string) => translate(locale, key)
  const QUANTITIES = ['', '0', '0.33333333', '0.125', '0.5', '1', '1.25', '2', '3.14159', '12', '200', '1234.567', '100000']

  it('is sent as it came when nobody touches it, whatever it is', () => {
    for (const unit of ['', ...VALID_UNITS, 'weird']) for (const qty of QUANTITIES) for (const name of ['鸡胸', '牛奶（盒）', 'tomatoes (can)', '五花肉 500克', '  ', '', '（盒）', '葱（一撮撮）']) {
      const stored = { name, qty, unit }
      const row = shownAs(stored, t)
      if (name.trim() === row.typed.name && name) expect(readRow(row.typed, row)).toBe(stored)
      expect(settle(row.typed, row, t).typed.amount).toBe(row.typed.amount)
    }
  })

  it('reads the same again once it’s typed the way it’s shown', () => {
    for (const unit of ['', ...VALID_UNITS]) for (const qty of unit === 'to taste' ? [''] : ['0.125', '0.5', '1', '1.25', '2', '12', '200', '1234.5']) {
      const stored = { name: '鸡胸', qty, unit }
      expect(readRow(shownAs(stored, t).typed)).toEqual(stored)
    }
    for (const stored of [{ name: '牛奶（盒）', qty: '2', unit: '' }, { name: 'tomatoes (can)', qty: '1', unit: '' }]) {
      const { typed } = shownAs(stored, t)
      expect(typed).toEqual(stored.qty === '2' ? { name: '牛奶', amount: '2 盒' } : { name: 'tomatoes', amount: '1 can' })
      expect(readRow(typed)).toEqual(stored)
    }
  })
})

describe('a row, as it’s typed in', () => {
  const from = (name: string, qty: string, unit: string): From => shownAs({ name, qty, unit }, zh)

  it('is split once they’re done with it, and not before', () => {
    const row = settle(typed(' 鸡胸 200g '), undefined, zh)
    expect(row.typed).toEqual(typed('鸡胸', '200 克'))
    expect(readRow(row.typed, row.from)).toEqual({ name: '鸡胸', qty: '200', unit: 'g' })
    // Sent before that, it comes to the same.
    expect(readRow(typed('鸡胸 200g'))).toEqual({ name: '鸡胸', qty: '200', unit: 'g' })
  })

  it('takes an amount out of a name only once: typed again, it belongs there', () => {
    const row = settle(typed('雪碧2'), undefined, zh)
    expect(row.typed).toEqual(typed('雪碧', '2'))
    const again = settle(typed('雪碧2', '2'), row.from, zh)
    expect(again.typed).toEqual(typed('雪碧2', '2'))
    const alone = settle(typed('雪碧2', ''), again.from, zh)
    expect(alone.typed).toEqual(typed('雪碧2'))
    expect(readRow(alone.typed, alone.from)).toEqual({ name: '雪碧2', qty: '', unit: '' })
  })

  it('takes a new amount typed after the name over the one it had', () => {
    const was = from('鸡胸', '200', 'g')
    expect(readRow(typed('鸡胸 300g', '200 克'), was)).toEqual({ name: '鸡胸', qty: '300', unit: 'g' })
    expect(settle(typed('鸡胸 300g', '200 克'), was, zh).typed).toEqual(typed('鸡胸', '300 克'))
    // A number alone isn't sure to be one.
    expect(readRow(typed('鸡胸 2', '200 克'), was)).toEqual({ name: '鸡胸 2', qty: '200', unit: 'g' })
    expect(readRow(typed('盐 3g', '适量'), from('盐', '', 'to taste'))).toEqual({ name: '盐', qty: '3', unit: 'g' })
    expect(readRow(typed('盐 适量', '3 克'), from('盐', '3', 'g'))).toEqual({ name: '盐', qty: '', unit: 'to taste' })
  })

  it('takes none that’s how big it is, or beside one that’s only just been typed', () => {
    const kept = { name: '牛奶 250ml（盒）', qty: '2', unit: '' }
    for (const was of [undefined, from('牛奶（盒）', '2', ''), from('牛奶（瓶）', '1', '')]) {
      expect(readRow(typed('牛奶 250ml', '2 盒'), was)).toEqual(kept)
      const row = settle(typed('牛奶 250ml', '2盒'), was, zh)
      expect(row.typed).toEqual(typed('牛奶 250ml', '2 盒'))
      expect(readRow(row.typed, row.from)).toEqual(kept)
    }
    // Nor once it has a size, as it's changed.
    expect(readRow(typed('牛奶 300ml', '2 盒'), from('牛奶 250ml（盒）', '2', ''))).toEqual({ ...kept, name: '牛奶 300ml（盒）' })
    expect(readRow(typed('鸡胸 300g', '两大片'), from('鸡胸', '200', 'g'))).toEqual({ name: '鸡胸 300g', qty: '2', unit: 'slice' })
  })

  it('tells two amounts of one thing together, as they’re written', () => {
    const flour = from('plus 2 tablespoons flour', '1', 'cup')
    expect(flour.typed).toEqual(typed('flour', '1 杯 plus 2 tablespoons'))
    expect(readRow(typed('bread flour', flour.typed.amount), flour)).toEqual({ name: 'plus 2 tablespoons bread flour', qty: '1', unit: 'cup' })
    expect(readRow(typed('flour', '2 cups plus 1 tbsp'), flour)).toEqual({ name: 'plus 1 tbsp flour', qty: '2', unit: 'cup' })
    expect(readRow(typed('flour', '2 cups'), flour)).toEqual({ name: 'flour', qty: '2', unit: 'cup' })
    expect(settle(typed('1杯2汤匙面粉'), undefined, zh).typed).toEqual(typed('面粉', '1 杯 2汤匙'))
    expect(settle(typed('1 lb 4 oz mince'), undefined, en).typed).toEqual(typed('mince', '1 lb 4 oz'))
    // Two things, or how much there is in one.
    for (const name of ['2个番茄', '200ml can', '5 spice powder']) expect(from(name, '1', 'kg').typed.name).toBe(name)
    // 两 are a different part of a 斤 from one country to the next.
    for (const text of ['一斤二两', '1斤2两']) {
      expect(readRow(typed('牛肉', text))).toEqual({ name: `牛肉（${text}）`, qty: '', unit: '' })
      expect(splitLine(`牛肉 ${text}`)).toBeNull()
      expect(splitLine(`${text}牛肉`)).toBeNull()
    }
  })

  it('keeps how much there is exactly when only the name is changed, and the other way round', () => {
    const third = from('糖', '0.33333333', 'cup')
    expect(third.typed.amount).toBe('⅓ 杯')
    expect(readRow(typed('红糖', '⅓ 杯'), third)).toEqual({ name: '红糖', qty: '0.33333333', unit: 'cup' })
    expect(readRow(typed('糖', '1 杯'), third)).toEqual({ name: '糖', qty: '1', unit: 'cup' })
    const milk = from('牛奶（盒）', '2', '')
    expect(readRow(typed('豆奶', '2 盒'), milk)).toEqual({ name: '豆奶（盒）', qty: '2', unit: '' })
    expect(readRow(typed('牛奶', '3 瓶'), milk)).toEqual({ name: '牛奶（瓶）', qty: '3', unit: '' })
    expect(readRow(typed('牛奶', '300 ml'), milk)).toEqual({ name: '牛奶', qty: '300', unit: 'ml' })
  })

  it('loses nothing that can’t be told to be an amount', () => {
    expect(readRow(typed('葱', '一撮撮'))).toEqual({ name: '葱（一撮撮）', qty: '', unit: '' })
    expect(readRow(typed('chives', 'some'))).toEqual({ name: 'chives (some)', qty: '', unit: '' })
    expect(settle(typed('葱', '一撮撮'), undefined, zh).typed).toEqual(typed('葱', '一撮撮'))
    expect(readRow(typed('', '鸡胸 200g'))).toEqual({ name: '鸡胸', qty: '200', unit: 'g' })
    expect(readRow(typed('', '200g'))).toEqual({ name: '200g', qty: '', unit: '' })
  })

  it('is gone with its name', () => {
    expect(readRow(typed('', '200 克'), from('鸡胸', '200', 'g'))).toEqual({ name: '', qty: '', unit: '' })
    expect(readRow(typed('鸡胸', ''), from('鸡胸', '200', 'g'))).toEqual({ name: '鸡胸', qty: '', unit: '' })
  })
})
