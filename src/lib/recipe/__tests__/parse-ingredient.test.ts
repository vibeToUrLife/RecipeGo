// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { isAmount, isAmountFirst, isNumberFirst, parseIngredientLine } from '../parse-ingredient'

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
      ['2 cups (250g) flour', 2, 'cup', 'flour'],
      ['2 cups (about 250 g/9 oz) flour', 2, 'cup', 'flour'],
      ['2杯（约250克）面粉', 2, 'cup', '面粉'],
      // Not what one of them weighs.
      ['2 slices (60 g) ham', 2, 'slice', '(60 g) ham'],
      ['1 cup (packed) brown sugar', 1, 'cup', '(packed) brown sugar'],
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
      ['1、排骨500克', 500, 'g', '排骨'],
      ['1.鸡翅10个', 10, 'piece', '鸡翅'],
      ['①排骨500克', 500, 'g', '排骨'],
      ['（1）排骨500克', 500, 'g', '排骨'],
      ['1.5个鸡蛋', 1.5, 'piece', '鸡蛋'],
      ['2 cups - flour', 2, 'cup', 'flour'],
      ['2 – eggs', 2, null, 'eggs'],
    ])
  })

  // Not a hundred and eighty cups.
  describe('knows how hot from how much', () => {
    reads([
      ['180C fan oven', null, null, '180°C fan oven'],
      ['80 c water', null, null, '80°C water'],
      ['2 c flour', 2, 'cup', 'flour'],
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
      ['1罐番茄', 1, null, '番茄（罐）'],
      // How much a 斤 is depends on where you are.
      ['1斤五花肉', 1, null, '五花肉（斤）'],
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
      ['面粉200g左右', 200, 'g', '面粉'],
      ['水 约300毫升', 300, 'ml', '水'],
      ['米 1杯半', 1.5, 'cup', '米'],
      ['糖=20g', 20, 'g', '糖'],
      ['盐 各1/2茶匙', 0.5, 'tsp', '盐'],
      ['蒜头一整颗', 1, 'piece', '蒜头'],
      ['五花肉一条（约600克）', 1, 'piece', '五花肉（约600克）'],
      ['五花肉（500克）', 500, 'g', '五花肉'],
      ['五花肉(约500g左右)', 500, 'g', '五花肉'],
      ['鸡蛋（2个，打散）', 2, 'piece', '鸡蛋（打散）'],
      ['Butter (100g), softened', 100, 'g', 'Butter, softened'],
      ['糖（半勺）', 0.5, 'tbsp', '糖'],
      ['洋葱半个，切丝', 0.5, 'piece', '洋葱，切丝'],
      ['姜一块，拍扁', 1, null, '姜（块），拍扁'],
      // What's done to it, with nothing but a gap before it, or not even that.
      ['土豆 2个 切块', 2, 'piece', '土豆，切块'],
      ['葱1根切段', 1, 'piece', '葱，切段'],
      ['黄油 50克 室温软化', 50, 'g', '黄油，室温软化'],
      ['葱 两根 切段', 2, 'piece', '葱，切段'],
      ['鸡蛋三个打散', null, null, '鸡蛋三个打散'],
      ['optional: 75g dried cherries', null, null, 'optional: 75g dried cherries'],
      ['鸡蛋2～3个', 3, 'piece', '鸡蛋'],
      ['2〜3个鸡蛋', 3, 'piece', '鸡蛋'],
      ['盐：适量', null, 'to taste', '盐'],
      ['盐 — 适量', null, 'to taste', '盐'],
      ['盐（少许）', null, 'to taste', '盐'],
    ])
  })

  describe('reads how many there are after the name', () => {
    reads([
      ['番茄2', 2, null, '番茄'],
      ['鸡蛋x2', 2, null, '鸡蛋'],
      ['鸡蛋×2个', 2, 'piece', '鸡蛋'],
      ['eggs x 2', 2, null, 'eggs'],
      ['Eggs: 3', 3, null, 'Eggs'],
      ['Eggs - 4', 4, null, 'Eggs'],
      ['Onions, 1', 1, null, 'Onions'],
      // Not every number at the end is one.
      ['Weetabix 2', null, null, 'Weetabix 2'],
      ['vitamin b12', null, null, 'vitamin b12'],
    ])
  })

  // So that it's still an amount, and can be made for more people.
  describe('keeps what it’s counted in with the name, where that’s no unit of the app', () => {
    reads([
      ['可乐1罐', 1, null, '可乐（罐）'],
      ['粉丝1把', 1, null, '粉丝（把）'],
      ['姜1小块', 1, null, '姜（小块）'],
      ['米饭 2碗（隔夜）', 2, null, '米饭（碗）（隔夜）'],
      ['五花肉一斤', 1, null, '五花肉（斤）'],
      ['两包面', 2, null, '面（包）'],
      // Names that start with one of those.
      ['2 包子', 2, null, '包子'],
    ])
  })

  describe('reads numbers written out', () => {
    reads([
      ['half an onion', 0.5, null, 'onion'],
      ['two eggs', 2, null, 'eggs'],
      ['a pinch of salt', 1, 'pinch', 'salt'],
      ['one tbsp honey', 1, 'tbsp', 'honey'],
      ['a little oil', null, null, 'a little oil'],
      ['a few basil leaves', null, null, 'a few basil leaves'],
      ['ten-minute noodles', null, null, 'ten-minute noodles'],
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

// After 五花肉： in a line that has them all.
describe('isAmountFirst', () => {
  it.each(['500克，葱：2根', '3个（打散）', '2勺 盐：适量', '适量、糖', '200g'])('finds one in “%s”', (text) => expect(isAmountFirst(text)).toBe(true))
  it.each(['500克面粉', '2 cups flour', '葱2根', '半根葱', ''])('finds none in “%s”', (text) => expect(isAmountFirst(text)).toBe(false))
})

describe('isNumberFirst', () => {
  it.each(['2勺生抽', '两根切段', '约200克', '½杯水'])('knows “%s” starts with one', (text) => expect(isNumberFirst(text)).toBe(true))
  it.each(['三文鱼200克', '五花肉', '八角', '葱2根'])('knows “%s” doesn’t', (text) => expect(isNumberFirst(text)).toBe(false))
})
