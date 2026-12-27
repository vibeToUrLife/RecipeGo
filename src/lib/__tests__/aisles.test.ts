// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { categorizeIngredient, AISLE_ORDER } from '@/lib/aisles'

// What someone would look for in each aisle.
const ENGLISH: Record<string, string> = {
  'Produce': '2 cloves garlic; garlic cloves; fresh spinach; tomatoes; eggplant; watermelon; butternut squash; bell pepper; peppers; green beans; snow peas; oyster mushrooms; jalapeño; fresh chillies; sweet potato; coriander leaves; lemon juice; juice of 1 lime; strawberries; firm tofu',
  'Meat & Seafood': 'chicken breast; salmon fillet; ground beef; chicken thighs, skin on; king prawns; fish balls; anchovies',
  'Dairy & Eggs': 'Parmesan cheese; large eggs; egg yolks; whole milk; butter, melted; cream cheese; buttermilk; crème fraîche',
  'Bakery': 'sourdough bread; hot dog buns; corn tortillas; bread rolls',
  'Frozen': 'frozen peas; frozen prawns; vanilla ice cream; ice cubes; puff pastry',
  'Pantry': 'spaghetti; olive oil; tomato paste; tomato puree; corn syrup; corn starch; creamed corn; chicken stock; soy sauce; fish sauce; rice vinegar; coconut milk; peanut butter; peanuts; bread flour; egg noodles; baking soda; canned tuna; tuna in olive oil; chocolate chips; sun-dried tomatoes',
  'Spices': 'ground cumin; black pepper; ground pepper; peppercorns; salt and pepper; red pepper flakes; garlic powder; ground ginger; dried basil; dried thyme; bay leaves; cloves',
  'Beverages': 'sparkling water; orange juice; white wine; ground coffee; green tea; lemonade',
}
const CHINESE: Record<string, string> = {
  'Produce': '番茄; 蒜末; 姜片; 葱花; 香菜; 土豆; 玉米; 茄子; 青椒; 四季豆; 香菇; 嫩豆腐; 柠檬汁; 牛油果; 高麗菜; 蔥',
  'Meat & Seafood': '五花肉; 肉末; 鸡胸肉; 鸡翅; 排骨; 虾仁; 鲈鱼; 牛肉丸; 雞腿',
  'Dairy & Eggs': '鸡蛋; 蛋黄; 牛奶; 淡奶油; 黄油; 芝士片; 雞蛋',
  'Bakery': '面包; 吐司; 蛋糕; 麵包',
  'Frozen': '冷冻虾仁; 速冻水饺; 冰淇淋; 冷凍豌豆',
  'Pantry': '大米; 面粉; 玉米淀粉; 白糖; 食用油; 酱油; 生抽; 蚝油; 鱼露; 料酒; 番茄酱; 豆瓣酱; 椰奶; 鸡汤; 意大利面; 花生; 腰果; 榨菜; 醬油; 麵粉',
  'Spices': '盐; 盐适量; 白胡椒粉; 花椒; 八角; 香叶; 孜然粉; 干辣椒; 辣椒粉; 鸡精; 鹽',
  'Beverages': '清水; 绿茶; 茶叶; 橙汁; 红酒; 啤酒; 豆浆',
}
const cases = (foods: Record<string, string>) => Object.entries(foods).flatMap(([aisle, names]) => names.split('; ').map((name) => [name, aisle]))

describe('categorizeIngredient', () => {
  it.each(cases(ENGLISH))('files “%s” under %s', (name, aisle) => {
    expect(categorizeIngredient(name)).toBe(aisle)
  })

  it.each(cases(CHINESE))('files %s under %s', (name, aisle) => {
    expect(categorizeIngredient(name)).toBe(aisle)
  })

  it('goes by the food, not what’s done with it or what it’s for', () => {
    expect(categorizeIngredient('onions, for frying in butter')).toBe('Produce')
    expect(categorizeIngredient('oil to grease the bread tin')).toBe('Pantry')
    expect(categorizeIngredient('面粉（和蛋液用）')).toBe('Pantry')
  })

  it('defaults unknown to Other', () => {
    for (const name of ['moon dust', 'toothpicks', '牙签', '']) expect(categorizeIngredient(name)).toBe('Other')
  })

  it('AISLE_ORDER ends with Other and starts with Produce', () => {
    expect(AISLE_ORDER[0]).toBe('Produce')
    expect(AISLE_ORDER[AISLE_ORDER.length - 1]).toBe('Other')
  })
})
