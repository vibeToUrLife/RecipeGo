// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { isAmount, parseIngredientLine } from '../parse-ingredient'

describe('parseIngredientLine', () => {
  it('parses attached unit (200g flour)', () => {
    expect(parseIngredientLine('200g flour')).toEqual({ quantity: 200, unit: 'g', name: 'flour' })
  })
  it('parses spaced unit (200 g flour)', () => {
    expect(parseIngredientLine('200 g flour')).toEqual({ quantity: 200, unit: 'g', name: 'flour' })
  })
  it('parses cloves', () => {
    expect(parseIngredientLine('2 cloves garlic')).toEqual({ quantity: 2, unit: 'clove', name: 'garlic' })
  })
  it('parses fraction (1/2 cup sugar)', () => {
    expect(parseIngredientLine('1/2 cup sugar')).toEqual({ quantity: 0.5, unit: 'cup', name: 'sugar' })
  })
  it('parses tablespoon abbreviation', () => {
    expect(parseIngredientLine('3 tbsp olive oil')).toEqual({ quantity: 3, unit: 'tbsp', name: 'olive oil' })
  })
  it('parses decimal (1.5 kg potatoes)', () => {
    expect(parseIngredientLine('1.5 kg potatoes')).toEqual({ quantity: 1.5, unit: 'kg', name: 'potatoes' })
  })
  it('parses mixed number (1 1/2 cups flour)', () => {
    expect(parseIngredientLine('1 1/2 cups flour')).toEqual({ quantity: 1.5, unit: 'cup', name: 'flour' })
  })
  it('parses quantity without known unit (2 eggs)', () => {
    expect(parseIngredientLine('2 eggs')).toEqual({ quantity: 2, unit: null, name: 'eggs' })
  })
  it('returns raw line when no leading number (Salt to taste)', () => {
    expect(parseIngredientLine('Salt to taste')).toEqual({ quantity: null, unit: null, name: 'Salt to taste' })
  })

  // Each line with what it's read as: how much, of which unit, of what.
  const reads = (lines: [string, number | null, string | null, string][]) =>
    it.each(lines)('%s', (line, quantity, unit, name) => {
      const read = parseIngredientLine(line)
      expect({ ...read, quantity: read.quantity && Math.round(read.quantity * 1000) / 1000 }).toEqual({ quantity, unit, name })
    })

  describe('reads numbers as recipes write them', () => {
    reads([
      ['½ cup sugar', 0.5, 'cup', 'sugar'],
      ['1½ cups flour', 1.5, 'cup', 'flour'],
      ['2 ⅓ cups flour', 2.333, 'cup', 'flour'],
      ['1⁄2 cup milk', 0.5, 'cup', 'milk'],
      ['1-1/2 cups flour', 1.5, 'cup', 'flour'],
      ['2 and 1/4 cups flour', 2.25, 'cup', 'flour'],
      ['1 & 1/2 cups flour', 1.5, 'cup', 'flour'],
      ['.5 cup milk', 0.5, 'cup', 'milk'],
      ['1,5 kg potatoes', 1.5, 'kg', 'potatoes'],
      ['1,000 g flour', 1000, 'g', 'flour'],
      ['about 2 cups flour', 2, 'cup', 'flour'],
      ['１００克面粉', 100, 'g', '面粉'],
    ])
  })

  describe('takes the higher end of a range', () => {
    reads([
      ['2-3 cloves garlic', 3, 'clove', 'garlic'],
      ['100–150g rice', 150, 'g', 'rice'],
      ['4 to 6 cups stock', 6, 'cup', 'stock'],
      ['1/4 to 1/2 teaspoon chilli flakes', 0.5, 'tsp', 'chilli flakes'],
      ['1-1½ cups stock', 1.5, 'cup', 'stock'],
      ['2 or 3 carrots', 3, null, 'carrots'],
      ['3-4片姜', 4, 'slice', '姜'],
    ])
  })

  describe('knows the units however they’re spelled', () => {
    reads([
      ['2 tbsp. butter', 2, 'tbsp', 'butter'],
      ['1 tsp.vanilla', 1, 'tsp', 'vanilla'],
      ['2 T oil', 2, 'tbsp', 'oil'],
      ['1 t salt', 1, 'tsp', 'salt'],
      ['1 c. sugar', 1, 'cup', 'sugar'],
      ['200 gr flour', 200, 'g', 'flour'],
      ['2 L water', 2, 'l', 'water'],
      ['2 cups of flour', 2, 'cup', 'flour'],
      ['1 T-bone steak', 1, null, 'T-bone steak'],
      ['2 cupcakes', 2, null, 'cupcakes'],
      ['2 c. à soupe d’huile', 2, null, 'c. à soupe d’huile'],
      ['1 fl oz rum', 1, null, 'fl oz rum'],
    ])
  })

  describe('drops the same amount in other units', () => {
    reads([
      ['200g/7oz plain flour', 200, 'g', 'plain flour'],
      ['1kg/2lb 4oz potatoes', 1, 'kg', 'potatoes'],
      ['100ml/3½fl oz milk', 100, 'ml', 'milk'],
      ['1 cup / 240ml milk', 1, 'cup', 'milk'],
      ['1 cup / 2 large eggs', 1, 'cup', '/ 2 large eggs'],
    ])
  })

  describe('leaves a number that’s no amount in the name', () => {
    reads([
      ['1/2-inch piece of ginger', null, null, '1/2-inch piece of ginger'],
      ['100% cocoa', null, null, '100% cocoa'],
      ['1/0 cup x', null, null, '1/0 cup x'],
      ['1杯半牛奶', null, null, '1杯半牛奶'],
      ['2 x 400g tins tomatoes', 2, null, 'x 400g tins tomatoes'],
      ['1 14-oz can tomatoes', 1, null, '14-oz can tomatoes'],
    ])
  })

  // An ingredient without a name isn't saved.
  describe('never leaves the name empty', () => {
    reads([
      ['4 cloves', 4, null, 'cloves'],
      ['5 cloves, crushed', 5, null, 'cloves, crushed'],
      ['6 cloves (lavang)', 6, null, 'cloves (lavang)'],
      ['适量', null, null, '适量'],
    ])
  })

  describe('drops the list’s own bullets and numbers', () => {
    reads([
      ['• 2 cups flour', 2, 'cup', 'flour'],
      ['▢2 cups flour', 2, 'cup', 'flour'],
      ['▪ 2 eggs', 2, null, 'eggs'],
      ['- 1 egg', 1, null, 'egg'],
      ['1. 2 cups flour', 2, 'cup', 'flour'],
      ['1.5 cups flour', 1.5, 'cup', 'flour'],
    ])
  })

  describe('reads Chinese', () => {
    reads([
      ['500克五花肉', 500, 'g', '五花肉'],
      ['2个鸡蛋', 2, 'piece', '鸡蛋'],
      ['1大勺生抽', 1, 'tbsp', '生抽'],
      ['两勺酱油', 2, 'tbsp', '酱油'],
      ['半杯糖', 0.5, 'cup', '糖'],
      ['一小撮盐', 1, 'pinch', '盐'],
      ['适量盐', null, 'to taste', '盐'],
      ['3根葱', 3, 'piece', '葱'],
      ['一只鸡', 1, 'piece', '鸡'],
      ['1罐番茄', 1, null, '罐番茄'],
      // How much a 斤 is depends on where you are.
      ['1斤五花肉', 1, null, '斤五花肉'],
      // Names that start with a number.
      ['五花肉', null, null, '五花肉'],
      ['三文鱼 200克', 200, 'g', '三文鱼'],
      ['八角', null, null, '八角'],
    ])
  })

  describe('reads the amount after the name', () => {
    reads([
      ['面粉 200克', 200, 'g', '面粉'],
      ['五花肉500g', 500, 'g', '五花肉'],
      ['酱油：2汤匙', 2, 'tbsp', '酱油'],
      ['鸡蛋 2个（约100克）', 2, 'piece', '鸡蛋（约100克）'],
      ['姜 3-4片', 4, 'slice', '姜'],
      ['盐 适量', null, 'to taste', '盐'],
      ['Olive oil – 2 tbsp', 2, 'tbsp', 'Olive oil'],
      ['蛋黄 5粒（A蛋）', 5, 'piece', '蛋黄（A蛋）'],
      ['低筋面粉 100克，过筛', 100, 'g', '低筋面粉，过筛'],
      ['姜丝10克，葱丝20克', null, null, '姜丝10克，葱丝20克'],
      ['白糖 半勺', 0.5, 'tbsp', '白糖'],
      ['水 一杯半', 1.5, 'cup', '水'],
      ['三文鱼一片', 1, 'slice', '三文鱼'],
      ['00 flour 200g', 200, 'g', '00 flour'],
      ['100% cocoa 20 g', 20, 'g', '100% cocoa'],
      ['Juice of 2 lemons', null, null, 'Juice of 2 lemons'],
    ])
  })

  describe('reads Malay', () => {
    reads([
      ['2 sudu besar minyak', 2, 'tbsp', 'minyak'],
      ['1/2 sudu teh garam', 0.5, 'tsp', 'garam'],
      ['1 cawan santan', 1, 'cup', 'santan'],
      ['3 ulas bawang putih', 3, 'clove', 'bawang putih'],
      ['1 ekor ayam', 1, 'piece', 'ayam'],
      ['2 biji telur', 2, 'piece', 'telur'],
      ['Garam secukup rasa', null, 'to taste', 'Garam'],
      ['2 sudu kecil gula', 2, null, 'sudu kecil gula'],
    ])
  })
})

describe('isAmount', () => {
  it.each(['200 g', '2', '1½ cups', '约 200克', '半根', '3罐', '适量', '2-3 tbsp.'])('knows %s is all amount', (text) => expect(isAmount(text)).toBe(true))
  it.each(['200 g flour', 'flour', '半根葱', '', 'g', 'Step 1'])('knows “%s” isn’t', (text) => expect(isAmount(text)).toBe(false))
})
