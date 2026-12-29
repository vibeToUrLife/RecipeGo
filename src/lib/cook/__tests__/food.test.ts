// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { homeRows } from '@/lib/cook/at-home'
import { isStaple, isWorthAMention, needsOf } from '@/lib/cook/food'
import { BASIC, FOODS, STAPLES } from '@/lib/cook/food-names'
import { homeThings, kitchen } from '@/lib/cook/match'

// What a name stands for: a + between things that are all asked for, a | between
// those of which any will do.
const foods = (name: string) => needsOf(name).map((need) => need.foods.join('|')).join(' + ')
const names = (name: string) => needsOf(name).map((need) => need.name).join(' + ')
// Lines of names, with / between them.
const lines = (text: string) => text.trim().split('\n').map((line) => line.trim().split(' / '))
const rows = (all: string[]) => homeRows(all.map((name) => ({ name, amount: null })))

describe('which food a name is', () => {
  it.each([
    ['onion', ['onion', 'Onions', '1 large onion', 'onions, finely chopped', 'yellow onion (diced)', '洋葱', '洋葱，切丝', '洋葱半个', '洋葱（切丁）', '半个洋葱', 'bawang besar']],
    ['tomato', ['番茄', '西红柿', '西红柿 2个', '新鲜番茄', 'ripe tomatoes', 'tomatoes, peeled and cut up', 'TOMATO']],
    ['egg', ['鸡蛋', '鸡蛋液', '蛋黄', 'egg yolks', '2 eggs, beaten', 'egg(s)', 'telur']],
    ['potato', ['土豆', '马铃薯', 'russet potatoes', 'potatoes (peeled, cubed)', 'kentang']],
    ['spring onion', ['葱', '葱花', '小葱', '葱段', 'scallions', 'green onions, sliced']],
    ['chicken/breast', ['鸡胸肉', '鸡胸肉，切丁', '鸡胸肉丁', 'boneless skinless chicken breasts', 'chicken breast fillets', 'dada ayam']],
    ['chicken/leg', ['鸡腿', '去骨鸡腿肉', 'bone-in chicken thighs', 'chicken drumsticks']],
    ['pork/belly', ['五花肉', '带皮五花肉', 'pork belly, sliced']],
    ['pork/minced', ['肉末', '猪肉馅', 'ground pork']],
    ['garlic', ['蒜', '大蒜', '蒜末', '蒜瓣', 'cloves garlic, minced', 'garlic cloves', 'bawang putih']],
    ['lemon', ['lemon juice', 'juice of 1 lemon', 'Juice from half a lemon', 'lemon, zested', '柠檬汁']],
    ['cilantro', ['香菜', 'fresh cilantro leaves', 'coriander, chopped']],
    ['milk', ['牛奶', 'whole milk', 'milk of choice']],
    ['rice/cooked', ['米饭', '隔夜饭', 'cooked rice', 'nasi']],
    // In traditional characters.
    ['pork/minced', ['豬絞肉', '豬肉餡']], ['fish/salmon', ['鮭魚', '煙燻鮭魚']], ['pineapple', ['鳳梨']], ['apple', ['蘋果', '蘋果（去皮）']], ['spring onion', ['蔥花', '蔥 2根']],
  ])('%s', (food, called) => {
    for (const name of called) expect([name, foods(name)]).toEqual([name, food])
  })

  // The last words of these say another food than they are.
  it.each([
    ['chicken stock', 'stock~chicken'], ['鸡汤', 'stock~chicken'], ['番茄酱', 'ketchup'], ['tomato paste', 'tomato paste'], ['peanut butter', 'peanut butter'], ['花生酱', 'peanut butter'],
    ['coconut milk', 'coconut milk'], ['椰奶', 'coconut milk'], ['almond milk', 'plant milk/almond'], ['sweet potato', 'sweet potato'], ['皮蛋', 'century egg'], ['豆腐乳', 'fermented tofu'],
    ['fish sauce', 'fish sauce'], ['oyster sauce', 'oyster sauce'], ['oyster mushrooms', 'mushroom/oyster'], ['牛油果', 'avocado'], ['牛油', 'butter'], ['火锅底料', 'hotpot base'],
    ['rice vinegar', 'vinegar'], ['rice noodles', 'rice noodle'], ['米粉', 'rice noodle/vermicelli'], ['cream cheese', 'cream cheese'], ['sour cream', 'sour cream'], ['ice cream', 'ice cream'],
    ['corn starch', 'starch'], ['鸡精', 'spice'], ['辣椒粉', 'spice'], ['干辣椒', 'spice'], ['garlic powder', 'spice'], ['dried thyme', 'spice'], ['ground ginger', 'spice'], ['ground beef', 'beef/minced'],
    ['凉粉', 'grass jelly|starch jelly'], ['木瓜', 'papaya'], ['木耳', 'wood ear'], ['crushed red pepper', 'spice'], ['red pepper', 'bell pepper~red'],
    // What it's measured in isn't a tool to cook with.
    ['米饭一碗', 'rice/cooked'], ['生抽 2勺', 'soy sauce'], ['牛奶1杯', 'milk'],
  ])('%s is %s', (name, food) => expect(foods(name)).toBe(food))

  // The cuts all animals have are pork's in Chinese, unless it says whose.
  it.each([
    ['肉丁', 'pork'], ['肉片', 'pork'], ['里脊', 'pork'], ['牛肉丁', 'beef'], ['羊肉丝', 'lamb'], ['鸡肉丁', 'chicken'], ['鱼肉片', 'fish'], ['牛肉末', 'beef/minced'], ['牛里脊肉丝', 'beef'], ['羊排骨', 'lamb'],
    ['素肉末', 'plant based meat'], ['turkey mince', 'turkey'], ['lamb shoulder', 'lamb'],
  ])('whose meat it is: %s is %s', (name, food) => expect(foods(name).split(/[/>]/)[0]).toBe(food.split('/')[0]))

  it('goes by its name where it isn’t in the tables, however it’s written', () => {
    for (const name of ['Zorbels', 'zorbel', 'fresh zorbels, chopped', '2 cups zorbels']) expect([name, foods(name)]).toEqual([name, 'zorbel'])
    for (const name of ['仙人掌', '仙人掌片', '新鲜仙人掌（去刺）']) expect([name, foods(name)]).toEqual([name, '仙人掌'])
  })

  it('makes something of any name at all', () => {
    for (const name of ['?', '()', '，', '（）', '  ', '500', '🌶', 'or', '、', '和', 'a', '/', ')(', 'x'.repeat(3000)]) {
      const [need, ...more] = needsOf(name)
      expect(need.foods.length).toBeGreaterThan(0)
      expect(more).toEqual([])
    }
  })
})

// Bought by one name and asked for by another, it's still there once.
describe('at home', () => {
  it.each(lines(`
    番茄 / 西红柿 / tomatoes / 蕃茄 / 番茄，切块 / 2个西红柿
    菠萝 / 黄梨 / 凤梨 / pineapple / nanas
    西兰花 / 西蓝花 / 青花菜 / broccoli florets
    卷心菜 / 包菜 / 圆白菜 / 高丽菜 / cabbage
    椰浆 / coconut milk / santan
    秋葵 / okra / lady's fingers / 羊角豆 / bendi
    江鱼仔 / ikan bilis / dried anchovies
    虾米 / dried shrimp / udang kering
    牛肉 / 牛肉丁 / 牛肉片 / 新鲜 牛肉
    椰糖 / gula melaka / palm sugar
  `))('a thing is one by any of its names: %s, %s…', (...all) => {
    expect(homeThings(rows(all)).map((thing) => thing.names)).toEqual([all])
  })

  it.each(lines(`
    生菜 / 油麦菜 / 苋菜 / 茼蒿 / 芥菜 / 菠菜 / 空心菜 / 芥兰 / 菜心 / 上海青
    猪肝 / 猪血 / 猪肚 / 猪腰 / 肥肠 / 牛肚 / 猪皮
    面条 / 乌冬面 / 拉面 / 方便面 / 荞麦面 / 面线
    酸菜 / 榨菜 / 梅菜 / 雪菜 / 橄榄菜 / 泡菜
    米粉 / 河粉 / 米线 / 粉丝
    青椒 / 红椒 / 黄椒 / 尖椒 / 小米椒
    鲈鱼 / 黄鱼 / 草鱼 / 带鱼 / 鳕鱼 / 三文鱼 / 翘嘴鱼
    鸡胸肉丁 / 牛肉丁 / 羊肉丁 / 肉丁
    豆腐干 / 千张 / 腐竹 / 豆腐泡 / 老豆腐 / 嫩豆腐
    鸡蛋 / 鹌鹑蛋 / 皮蛋 / 咸蛋 / 土鸡蛋
    red curry paste / green curry paste / 咖喱块
    rum / vodka / brandy / whisky
  `))('and those that are only alike are each there: %s, %s…', (...all) => {
    expect(homeThings(rows(all))).toHaveLength(all.length)
  })

  const willDo = (have: string, need: string) => needsOf(need).every((its) => kitchen(rows([have]).flatMap((row) => row.foods))(its.foods))
  it.each(lines(`
    鸡肉 / 鸡腿肉丁 / chicken breast / 鸡翅
    鸡胸肉 / 鸡胸肉丁 / 鸡肉
    牛肉 / 牛肉丝 / 肥牛 / 牛里脊
    青椒 / 红椒 / 彩椒 / bell pepper
    青菜 / 上海青 / 菠菜
    番茄 / 小番茄 / canned tomatoes
    米 / 米饭 / 剩饭
    豆腐 / 嫩豆腐 / 老豆腐
    蟹味菇 / 蘑菇
    butter / salted or unsalted butter / cold butter, plus more for topping
  `))('%s will do for %s…', (have, ...needs) => expect(needs.filter((need) => !willDo(have, need))).toEqual([]))

  it.each(lines(`
    猪肉 / 牛肉丁 / 羊肉丝 / 鸡胸肉丁 / 鱼肉片 / 猪肝 / 猪蹄
    鸡翅 / 鸡胸肉 / 鸡肉
    canned tomatoes / 番茄 / 小番茄
    梨 / 黄梨 / 牛油果
    米 / 米粉 / 小米 / 糯米 / chocolate rice / 姜 3厘米
    柠檬 / 柠檬草 / 柠檬叶
    花菜 / 青花菜 / 西兰花
    鱼 / 咸鱼 / 墨鱼 / 鲍鱼 / 鱼露 / 鱼丸
    鸡肉 / 鸡蛋 / 鸡精 / 鸡腿菇 / chicken stock / 田鸡 / kiub ayam
    daging / serbuk kari daging
    牛奶 / 椰奶 / 豆奶 / 奶粉 / buttermilk
    玉米 / 玉米淀粉 / 玉米油
    五花肉 / 五花茶
    white chocolate / dark chocolate chips
  `))('but %s won’t for %s…', (have, ...needs) => expect(needs.filter((need) => willDo(have, need))).toEqual([]))
})

describe('several in one name', () => {
  it.each([
    ['葱、姜、蒜', 'spring onion + ginger + garlic'], ['葱姜蒜', 'spring onion + ginger + garlic'], ['葱姜蒜末', 'spring onion + ginger + garlic'], ['葱姜各适量', 'spring onion + ginger'],
    ['葱 姜 蒜', 'spring onion + ginger + garlic'], ['葱段姜片', 'spring onion + ginger'], ['葱姜蒜辣椒', 'spring onion + ginger + garlic + chilli'],
    ['姜蒜末', 'ginger + garlic'], ['ginger garlic paste', 'ginger + garlic'], ['salt and pepper', 'salt + pepper'], ['盐和糖', 'salt + sugar'], ['cornstarch + water', 'starch + water'],
    ['garlic & ginger', 'garlic + ginger'], ['土豆，胡萝卜，洋葱', 'potato + carrot + onion'], ['番茄 鸡蛋', 'tomato + egg'], ['土豆 胡萝卜 切块', 'potato + carrot'], ['lettuce, tomato and cheese', 'greens/lettuce + tomato + cheese'],
  ])('all of them: %s', (name, all) => expect(foods(name)).toBe(all))

  it.each([
    ['butter or oil', 'butter|oil'], ['黄油或植物油', 'butter|oil'], ['黄油/植物油', 'butter|oil'], ['chicken or vegetable stock', 'stock~chicken|stock~vegetable'], ['beef or lamb', 'beef|lamb'],
    ['鸡腿或鸡翅', 'chicken/leg|chicken>wing'], ['牛奶、淡奶油或酸奶', 'milk|cream|yogurt'], ['beef, pork or chicken', 'beef|pork|chicken'],
  ])('any of them: %s', (name, any) => expect(foods(name)).toBe(any))

  it.each([
    ['half and half', 'cream~half and half'], ['mac and cheese', 'mac and cheese'], ['bread and butter pickles', 'pickle'], ['1/2 onion', 'onion'], ['小麦/面粉 200g', 'flour'], ['和牛', 'beef'], ['番茄 tomato', 'tomato'],
  ])('but one: %s', (name, food) => expect(foods(name).split('|').at(-1)).toBe(food))

  // What's done with it, how much it is, or what it's for, after a space or a comma.
  it.each([
    ['牛腩 焯水', 'beef/brisket'], ['豆腐 切小块焯水', 'tofu'], ['五花肉 冷水下锅', 'pork/belly'], ['鸡腿 用盐腌10分钟', 'chicken/leg'], ['虾 去壳去虾线，加盐和料酒腌', 'shrimp'], ['姜 3厘米', 'ginger'], ['姜3厘米', 'ginger'],
    ['鱼，去鳞去内脏', 'fish'], ['chicken, cut into pieces with bone', 'chicken'], ['barberries, soaked in cold water', 'barberry'], ['青菜，如菠菜、生菜', 'greens'],
  ])('and nothing of what’s only said of it: %s', (name, food) => expect(foods(name)).toBe(food))

  it('names each', () => {
    expect(names('葱、姜、蒜 各适量')).toBe('葱 + 姜 + 蒜')
    expect(names('葱姜蒜')).toBe('葱 + 姜 + 蒜')
    expect(names('薑蔥蒜末')).toBe('薑 + 蔥 + 蒜')
    expect(names('- 葱姜蒜适量')).toBe('葱 + 姜 + 蒜')
    expect(names('butter or oil')).toBe('butter or oil')
  })
})

describe('what to call it for short', () => {
  it.each([
    ['1 large onion, finely chopped', 'onion'], ['boneless skinless chicken thighs', 'chicken thighs'], ['boneless, skinless chicken thighs', 'chicken thighs'], ['洋葱半个', '洋葱'], ['五花肉 500克', '五花肉'], ['鸡蛋（打散）', '鸡蛋'],
    ['4个鸡蛋', '鸡蛋'], ['两大勺花生酱', '花生酱'], ['一小块姜', '姜'], ['三文鱼', '三文鱼'], ['九层塔', '九层塔'], ['排骨 用料酒腌制', '排骨'], ['日本 豆腐', '日本豆腐'],
    ['2 x 7g sachets dried yeast', 'dried yeast'], ['ripe but firm bananas', 'bananas'], ['🥛 牛奶 200ml', '牛奶'], ['鸡蛋🥚', '鸡蛋'], ['1 (14 oz) can coconut milk', 'coconut milk'],
    ['Parmesan cheese, grated', 'Parmesan cheese'], ['fresh cilantro', 'cilantro'], ['unsalted butter', 'butter'], ['fresh or frozen blueberries', 'blueberries'], ['6" corn tortillas', 'corn tortillas'],
    ['“老干妈”豆豉 2勺', '老干妈豆豉'], ['tipo "00" flour', 'tipo 00 flour'], ['cauliflower "rice"', 'cauliflower rice'],
    // Without how it is, it would be something else.
    ['minced beef', 'minced beef'], ['can diced tomatoes', 'diced tomatoes'], ['crushed red pepper', 'crushed red pepper'], ['dried shrimp', 'dried shrimp'], ['salted fish', 'salted fish'], ['hot dog buns', 'hot dog buns'],
  ])('%s: %s', (name, short) => {
    expect(names(name)).toBe(short)
    expect(foods(short)).toBe(foods(name))
  })
})

describe('what every kitchen has', () => {
  const kind = (name: string) => needsOf(name).map((need) => (isWorthAMention(need) ? 'mentioned' : isStaple(need) ? 'there' : 'needed')).join(' + ')
  it.each([
    ['盐', 'there'], ['海盐，适量', 'there'], ['生抽', 'there'], ['olive oil', 'there'], ['细砂糖', 'there'], ['all-purpose flour', 'there'], ['淀粉', 'there'], ['热水', 'there'], ['平底锅', 'there'], ['parchment paper', 'there'], ['garam', 'there'],
    ['八角', 'mentioned'], ['料酒', 'mentioned'], ['蚝油', 'mentioned'], ['ground cumin', 'mentioned'], ['baking powder', 'mentioned'], ['酵母', 'mentioned'], ['vanilla extract', 'mentioned'], ['serbuk kari ikan', 'mentioned'],
    ['葱', 'needed'], ['姜', 'needed'], ['鸡蛋', 'needed'], ['butter', 'needed'], ['豆瓣酱', 'needed'], ['火锅底料', 'needed'], ['黄油或植物油', 'there'], ['salt and lemon', 'there + needed'],
    // These only sound like it.
    ['花生粉', 'needed'], ['糯米粉', 'needed'], ['coconut water', 'needed'], ['milk powder', 'needed'], ['cocoa powder', 'needed'], ['水果', 'needed'], ['油条', 'needed'], ['糖果', 'needed'], ['chicken skewers', 'needed'], ['自嗨锅', 'needed'],
  ])('%s: %s', (name, is) => expect(kind(name)).toBe(is))
})

// A name listed twice, or shadowed by one of another food, would never be found.
it('finds every food in the tables by each of its names, however it’s written', () => {
  // Fresh, these are something else: 新鲜金枪鱼 isn't from a can, nor is 新鲜姜黄 ground.
  const OTHER_FRESH = ['金枪鱼', '虾片', '奶油块', '鸡汤块', 'turmeric', '姜黄', '辣椒碎']
  const wrong: string[] = [], seen = new Map<string, string>()
  for (const line of (FOODS + STAPLES + BASIC).split('\n').filter(Boolean)) {
    const [food, listed = ''] = line.split(': ')
    for (const name of [...(/[/>~|+]/.test(food) ? [] : [food]), ...listed.split(', ').filter(Boolean)]) {
      if (seen.has(name)) wrong.push(`${name}: ${seen.get(name)} and ${food}`)
      seen.set(name, food)
      const [fresh, ...written] = /\p{Script=Han}/u.test(name)
        ? [`新鲜${name}`, name, `${name}（切碎）`, `${name}，切丝`, `${name} 200克`]
        : [`fresh ${name}, chopped`, name, `2 ${name}`, `${name} (about 200 g)`, name.toUpperCase()]
      if (!OTHER_FRESH.includes(name)) written.push(fresh)
      for (const one of written) if (needsOf(one).map((need) => need.foods.join('|')).join('+') !== food) wrong.push(`${one}: ${foods(one)}, not ${food}`)
    }
  }
  expect(wrong).toEqual([])
}, 30_000)
