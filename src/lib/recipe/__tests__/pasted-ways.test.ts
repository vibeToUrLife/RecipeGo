// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { pastedRecipe } from '@/lib/recipe/pasted'

// The ways people write a recipe in a message. Each of these once lost some of
// what it says, or took it for something else.
function read(text: string) {
  const recipe = pastedRecipe(text)
  return recipe && [recipe.name, recipe.ingredients, recipe.instructions, ...(recipe.description ? [recipe.description] : [])]
}

const ways: [what: string, text: string, name: string, ingredients: string[], steps: string[], notes?: string][] = [
  // Only what goes with the main ones has a heading.
  ['the main ones right under the title', '红烧肉\n五花肉500克\n土豆2个\n调料：\n生抽2勺\n冰糖20克\n做法：\n五花肉焯水\n炒糖色，加水炖40分钟',
    '红烧肉', ['五花肉500克', '土豆2个', '生抽2勺', '冰糖20克'], ['五花肉焯水', '炒糖色，加水炖40分钟']],
  ['the main ones with no amounts', '凉拌黄瓜\n\n黄瓜\n大蒜\n\n酱汁：\n香醋\n香油\n\n开始做\n黄瓜拍碎切段\n淋在黄瓜上',
    '凉拌黄瓜', ['黄瓜', '大蒜', '香醋', '香油'], ['黄瓜拍碎切段', '淋在黄瓜上']],
  ['the main ones in English', 'Beef stew\n500 g beef chuck\n3 potatoes\nSauce ingredients:\n2 tbsp soy sauce\nMethod\nBrown the beef.\nSimmer it for 1 hour.',
    'Beef stew', ['500 g beef chuck', '3 potatoes', '2 tbsp soy sauce'], ['Brown the beef.', 'Simmer it for 1 hour.']],
  ['a part of them with only its name over it', 'Noodles\nIngredients\n200 g noodles\n\nSauce\n2 tbsp soy sauce\n1 tsp sugar\n\nFor the topping\nSpring onions\n\nMethod\nBoil the noodles.\nToss with the sauce.',
    'Noodles', ['200 g noodles', '2 tbsp soy sauce', '1 tsp sugar', 'Spring onions'], ['Boil the noodles.', 'Toss with the sauce.']],
  ['a part of them all on its line', 'Salad\nIngredients: Cucumber, garlic\nFor the dressing: Rice vinegar, sesame oil, sugar\nMethod\nSmash the cucumber.\nToss it all together.',
    'Salad', ['Cucumber', 'garlic', 'Rice vinegar', 'sesame oil', 'sugar'], ['Smash the cucumber.', 'Toss it all together.']],

  // With no headings, or none for the ingredients.
  ['only names, one to a line', '番茄炒蛋\n番茄\n鸡蛋\n番茄切块\n鸡蛋打散\n一起炒熟', '番茄炒蛋', ['番茄', '鸡蛋'], ['番茄切块', '鸡蛋打散', '一起炒熟']],
  ['only names, on one line', '凉拌黄瓜\n懒人必学，10分钟搞定\n黄瓜、大蒜、香醋、香油、盐\n- 黄瓜拍碎切段\n- 大蒜切末\n- 淋在黄瓜上\nTips：1. 要用热水\n2. 糖别放太多',
    '凉拌黄瓜', ['黄瓜', '大蒜', '香醋', '香油', '盐'], ['黄瓜拍碎切段', '大蒜切末', '淋在黄瓜上'], '1. 要用热水\n2. 糖别放太多'],
  ['only names, in English', 'Pesto pasta\nSuper easy and ready in 20 minutes\nPasta\nBasil\nPine nuts (toasted)\nMethod\nBoil the pasta.\nBlend the rest.',
    'Pesto pasta', ['Pasta', 'Basil', 'Pine nuts (toasted)'], ['Boil the pasta.', 'Blend the rest.']],
  ['only names, and the method in one', 'Lasagne\n\nZucchini\nBasil\nPine nuts\n\nFor the pesto blend the basil with the pine nuts. Slice the zucchini and layer it all in a dish.', 'Lasagne', ['Zucchini', 'Basil', 'Pine nuts'], ['For the pesto blend the basil with the pine nuts.', 'Slice the zucchini and layer it all in a dish.']],
  ['numbered headings with it all on their line', '番茄炒蛋\n一、食材：番茄2个、鸡蛋3个、盐适量\n二、做法：番茄切块，鸡蛋打散。先炒鸡蛋，再炒番茄。\n三、小贴士：用热水。', '番茄炒蛋', ['番茄2个', '鸡蛋3个', '盐适量'], ['番茄切块，鸡蛋打散。', '先炒鸡蛋，再炒番茄。'], '用热水。'],
  ['the same in English', 'Tomato and eggs\n1. Ingredients: 2 tomatoes, 3 eggs, salt\n2. Method: Cut the tomatoes and beat the eggs. Fry the eggs, then the tomatoes.', 'Tomato and eggs', ['2 tomatoes', '3 eggs', 'salt'], ['Cut the tomatoes and beat the eggs.', 'Fry the eggs, then the tomatoes.']],
  ['a first step with the word of a heading', '番茄炒蛋\n番茄2个\n鸡蛋3个\n第一步：准备食材：番茄切成小块，鸡蛋打散备用。\n第二步：下锅炒：先炒鸡蛋，再炒番茄。', '番茄炒蛋', ['番茄2个', '鸡蛋3个'], ['准备食材：番茄切成小块，鸡蛋打散备用。', '下锅炒：先炒鸡蛋，再炒番茄。']],
  ['steps with titles on lines of their own', '可乐鸡翅\n食材\n鸡翅10个\n可乐1罐\n第一步：准备食材\n鸡翅洗净，两面划几刀。\n第二步：下锅\n煎到两面金黄，倒入可乐。', '可乐鸡翅', ['鸡翅10个', '可乐1罐'], ['准备食材：鸡翅洗净，两面划几刀。', '下锅：煎到两面金黄，倒入可乐。']],
  ['the same in English, but not where the line was full', 'Pancakes\n200 g flour\n2 eggs\nStep 1: Make the batter\nWhisk it all together.\nStep 2: Fry\nHeat the butter in a pan.\nStep 3: Sprinkle them with the\nParmesan you like best.', 'Pancakes', ['200 g flour', '2 eggs'], ['Make the batter: Whisk it all together.', 'Fry: Heat the butter in a pan.', 'Sprinkle them with the Parmesan you like best.']],
  ['a tip among the numbered steps', 'Pancakes\n200 g flour\n2 eggs\n1. Mix the flour and the eggs.\n2. Tip: let the batter rest.\n3. Fry them one at a time.', 'Pancakes', ['200 g flour', '2 eggs'], ['Mix the flour and the eggs.', 'Tip: let the batter rest.', 'Fry them one at a time.']],
  ['names with numbers', '凉拌黄瓜的做法\n\n1. 黄瓜\n\n2. 大蒜\n\n调料\n1. 香醋\n2. 香油\n\n第一步：黄瓜拍碎切段\n第二步：所有调料拌匀',
    '凉拌黄瓜', ['黄瓜', '大蒜', '香醋', '香油'], ['黄瓜拍碎切段', '所有调料拌匀']],
  ['no title', '- 500 g beef\n- 3 potatoes\n- 2 tbsp soy sauce\nBrown the beef.\nSimmer it for 1 hour.', '', ['500 g beef', '3 potatoes', '2 tbsp soy sauce'], ['Brown the beef.', 'Simmer it for 1 hour.']],

  // Headings, and what only looks like one.
  ['headings with numbers', '红烧排骨\n一、食材\n排骨500克\n生抽2勺\n二、做法\n1. 准备食材\n2. 排骨焯水\n3. 加水炖40分钟', '红烧排骨', ['排骨500克', '生抽2勺'], ['准备食材', '排骨焯水', '加水炖40分钟']],
  ['how many there are after a heading', '拌面\n食材：2样\n面条200克\n生抽2勺\n做法：3步\n水开下面\n捞出过凉水\n拌匀', '拌面', ['面条200克', '生抽2勺'], ['水开下面', '捞出过凉水', '拌匀']],
  ['steps with the words of a heading', '拌面\n食材：\n面条200克\n生抽2勺\n做法：\n准备食材\n水开下调料\n放入所有食材\n重复以上步骤\n装盘', '拌面', ['面条200克', '生抽2勺'], ['准备食材', '水开下调料', '放入所有食材', '重复以上步骤', '装盘']],
  ['nutritional yeast', 'Vegan mac\nIngredients\n200 g pasta\nNutritional yeast\n2 cups cashews\nMethod\nBoil the pasta.\nBlend the rest.', 'Vegan mac', ['200 g pasta', 'Nutritional yeast', '2 cups cashews'], ['Boil the pasta.', 'Blend the rest.']],
  ['a step to save some of it', 'Pasta\nIngredients\n200 g pasta\n1 lemon\nMethod\nBoil the pasta.\nSave it for the sauce.\nToss it all together.', 'Pasta', ['200 g pasta', '1 lemon'], ['Boil the pasta.', 'Save it for the sauce.', 'Toss it all together.']],
  ['everything in bold', '**Beef stew**\n**500 g beef**\n**3 potatoes**\n**Brown the beef**\n**Simmer for 1 hour**', 'Beef stew', ['500 g beef', '3 potatoes'], ['Brown the beef', 'Simmer for 1 hour']],
  ['a shopping list as well', 'Tea eggs\nIngredients\n6 eggs\n2 tea bags\nMethod\nBoil the eggs.\nSteep them overnight.\nShopping list\n6 eggs\n2 tea bags', 'Tea eggs', ['6 eggs', '2 tea bags'], ['Boil the eggs.', 'Steep them overnight.']],

  // A tip in between is only its own line.
  ['a tip between the steps', '炖肉\n食材：\n五花肉500克\n生抽2勺\n做法：\n1. 五花肉焯水\n小贴士：火不要太大\n2. 加水炖40分钟\n3. 大火收汁', '炖肉', ['五花肉500克', '生抽2勺'], ['五花肉焯水。小贴士：火不要太大', '加水炖40分钟', '大火收汁']],
  ['a tip between steps with no numbers', 'Oats\nIngredients\n1/2 cup oats\n1/2 cup milk\nMethod\nCombine it all in a jar.\nTip: use a clean one.\nRefrigerate overnight.\nIn the morning top with honey.\nTips\nKeeps for 3 days', 'Oats',
    ['1/2 cup oats', '1/2 cup milk'], ['Combine it all in a jar.', 'Tip: use a clean one.', 'Refrigerate overnight.', 'In the morning top with honey.'], 'Keeps for 3 days'],
  ['a tip between the ingredients', 'Soup\nIngredients\n1 onion\nTip: a red one is sweeter\n2 carrots\nMethod\nChop it all.\nSimmer for 20 minutes.', 'Soup', ['1 onion', '2 carrots'], ['Chop it all.', 'Simmer for 20 minutes.'], 'a red one is sweeter'],

  // Amounts.
  ['a name, a colon and an amount', '红烧肉\n五花肉：500克，葱：2根，姜：3片\n五花肉焯水。\n加水炖40分钟。', '红烧肉', ['五花肉：500克', '葱：2根', '姜：3片'], ['五花肉焯水。', '加水炖40分钟。']],
  ['the same in English', 'Fried rice\nCooked rice: 3 cups, Chicken breast: 200g, Eggs: 2, Frozen peas: 1/2 cup\nScramble the eggs.\nAdd the rest and toss.', 'Fried rice', ['Cooked rice: 3 cups', 'Chicken breast: 200g', 'Eggs: 2', 'Frozen peas: 1/2 cup'], ['Scramble the eggs.', 'Add the rest and toss.']],
  ['amounts in brackets', 'Stew\nBeef chuck (500 g), Potatoes (3), Onion (1)\nBrown the beef.\nSimmer it.', 'Stew', ['Beef chuck (500 g)', 'Potatoes (3)', 'Onion (1)'], ['Brown the beef.', 'Simmer it.']],
  ['portions of something', 'Ramen\nServes 2\n2 servings noodles\n4 cups stock\nBoil the noodles.\nAdd the stock.', 'Ramen', ['2 servings noodles', '4 cups stock'], ['Boil the noodles.', 'Add the stock.']],
  ['steps with an amount in them', '蒸蛋\n鸡蛋2个\n盐少许\n鸡蛋打散\n加水200ml\n水开后蒸8分钟\n切成4块', '蒸蛋', ['鸡蛋2个', '盐少许'], ['鸡蛋打散', '加水200ml', '水开后蒸8分钟', '切成4块']],
  ['the same in English, short', 'Bread\n500 g flour\n300 ml water\nMix\nCut into 6 slices\nBake', 'Bread', ['500 g flour', '300 ml water'], ['Mix', 'Cut into 6 slices', 'Bake']],
  ['ingredients with a link', 'Chilli noodles\nIngredients\n200 g noodles\n2 tbsp [chilli oil](https://shop.test/oil)\n1 tsp salt (https://shop.test/salt)\nMethod\nBoil the noodles.\nToss it all together.', 'Chilli noodles', ['200 g noodles', '2 tbsp chilli oil', '1 tsp salt'], ['Boil the noodles.', 'Toss it all together.']],

  // The end of it.
  ['a last step that starts like a farewell', '煎饼\n面粉200克\n鸡蛋2个\n加水搅匀\n倒入锅中煎至两面金黄\n喜欢吃辣的可以刷一点辣椒酱', '煎饼', ['面粉200克', '鸡蛋2个'], ['加水搅匀', '倒入锅中煎至两面金黄', '喜欢吃辣的可以刷一点辣椒酱']],
  ['farewells and tags', '番茄炒蛋\n番茄2个\n鸡蛋3个\n番茄切块\n炒熟\n快去试试吧！\n#家常菜#晚餐吃什么', '番茄炒蛋', ['番茄2个', '鸡蛋3个'], ['番茄切块', '炒熟']],
  ['the same in English', 'Oats\n1/2 cup oats\n1/2 cup milk\nStir well\nRefrigerate overnight\nLet me know if you try it!\n#oats #easyrecipes', 'Oats', ['1/2 cup oats', '1/2 cup milk'], ['Stir well', 'Refrigerate overnight']],
  ['the times of a video', 'Garlic chicken\nIngredients\n500 g chicken\n4 cloves garlic\n0:00 Intro\n0:45 Marinate the chicken\n1:30 Fry the garlic\n3:10 Add the chicken', 'Garlic chicken', ['500 g chicken', '4 cloves garlic'], ['Marinate the chicken', 'Fry the garlic', 'Add the chicken']],

  // Steps that are as long as each other, or come after ones with bullets.
  ['steps of one length', 'Oats\nIngredients\n1/2 cup oats\n1/2 cup milk\nPreparation\nCombine oats, milk and chia seeds in a jar\nStir well and refrigerate overnight\nIn the morning top with honey and blueberries\n\nHope you like it!', 'Oats', ['1/2 cup oats', '1/2 cup milk'], ['Combine oats, milk and chia seeds in a jar', 'Stir well and refrigerate overnight', 'In the morning top with honey and blueberries']],
  ['steps after others with bullets', 'Buns\nIngredients\n- 300 g flour\n- 100 ml milk\nMethod\n- Mix the flour\nand the milk.\n- Knead the dough.\nRoll it out.\nBake for 20 minutes.', 'Buns', ['300 g flour', '100 ml milk'], ['Mix the flour and the milk.', 'Knead the dough.', 'Roll it out.', 'Bake for 20 minutes.']],
]

describe('pastedRecipe, as people write them', () => {
  it.each(ways)('%s', (_, text, name, ingredients, steps, notes) => {
    expect(read(text)).toEqual([name, ingredients, steps, ...(notes ? [notes] : [])])
  })
})

// And every way of laying one out with every other, picked at random: whatever
// they are, all the ingredients and all the steps are there.
describe('pastedRecipe, in any layout', () => {
  interface Layouts {
    title: ((title: string) => string)[]
    intro: string[]
    main: string[]
    sauce: string[]
    items: ((item: string, n: number) => string)[]
    method: string[]
    steps: ((step: string, n: number) => string)[]
    tail: string[]
    recipes: [title: string, main: string[], sauce: string[], steps: string[]][]
  }
  const layouts: Record<'zh' | 'en', Layouts> = {
    zh: {
      title: [(t: string) => t, (t: string) => `【${t}】`, (t: string) => `${t}的做法`],
      intro: ['', '今天分享一道超级下饭的家常菜！', '家人们这个真的绝了😋', '懒人必学，10分钟搞定'],
      main: ['', '食材：', '主料', '【食材】', '用料（2人份）', '准备食材'], sauce: ['', '调料：', '调料', '酱汁：', '【调料】', '辅料'],
      items: [(i: string) => i, (i: string) => i, (i: string) => `- ${i}`, (i: string) => `🥩${i}`, (i: string, n: number) => `${n}. ${i}`],
      method: ['', '做法：', '步骤', '【做法】', '开始做'], tail: ['', '喜欢的点个赞吧～\n#家常菜 #美食', '快去试试吧！', '#家常菜#晚餐吃什么'],
      steps: [(s: string) => s, (s: string, n: number) => `${n}. ${s}`, (s: string, n: number) => `${n}、${s}。`, (s: string, n: number) => `第${'一二三四五'[n - 1]}步：${s}`, (s: string) => `- ${s}；`, (s: string, n: number) => `${n}\uFE0F\u20E3${s}`],
      recipes: [
        ['红烧肉', ['五花肉500克', '土豆2个'], ['生抽2勺', '冰糖20克'], ['五花肉切块焯水', '锅里放油炒糖色', '加入调料和热水炖40分钟', '大火收汁即可']],
        ['凉拌黄瓜', ['黄瓜', '大蒜'], ['香醋', '香油', '盐'], ['黄瓜拍碎切段', '大蒜切末', '所有调料拌匀', '淋在黄瓜上']],
        ['番茄炒蛋', ['番茄：2个', '鸡蛋：3个'], ['盐：适量', '糖：半勺'], ['番茄切块，鸡蛋打散', '下番茄炒出汁', '倒回鸡蛋，加盐和糖炒匀']],
      ],
    },
    en: {
      title: [(t: string) => t, (t: string) => `**${t}**`, (t: string) => `Recipe: ${t}`],
      intro: ['', 'This is my go-to weeknight dinner!', "Hi! Here's the recipe you asked for 😊", 'Super easy and ready in 20 minutes', 'Serves 4\nPrep: 10 min | Cook: 30 min'],
      main: ['', 'Ingredients:', 'INGREDIENTS', '**Ingredients**', "You'll need:", '🛒 Ingredients'], sauce: ['', 'For the sauce:', 'Sauce', 'Marinade:', 'For the dressing', 'SAUCE'],
      items: [(i: string) => i, (i: string) => i, (i: string) => `- ${i}`, (i: string) => `🥩 ${i}`, (i: string, n: number) => `${n}. ${i}`],
      method: ['', 'Method:', 'Instructions', '**Method**', 'How to make it:', 'Preparation'], tail: ['', 'Enjoy! 😋', 'Let me know if you try it!', 'Follow me for more recipes'],
      steps: [(s: string) => s, (s: string) => `${s}.`, (s: string, n: number) => `${n}. ${s}`, (s: string, n: number) => `Step ${n}: ${s}.`, (s: string) => `- ${s}`, (s: string, n: number) => `${n}\uFE0F\u20E3 ${s}`],
      recipes: [
        ['Beef stew', ['500 g beef chuck', '3 potatoes'], ['2 tbsp soy sauce', 'Salt'], ['Brown the beef in a large pot', 'Stir in the soy sauce', 'Cover with water and simmer for 1 hour', 'Season and serve']],
        ['Cucumber salad', ['Cucumber', 'Garlic'], ['Rice vinegar', 'Sesame oil', 'Sugar'], ['Smash the cucumber', 'Mince the garlic', 'Mix everything together', 'Chill before serving']],
        ['Overnight oats', ['Rolled oats: 1/2 cup', 'Milk: 1/2 cup'], ['Honey: 1 tsp', 'Blueberries: a handful'], ['Combine the oats and milk in a jar', 'Stir well and refrigerate overnight', 'In the morning top with honey and blueberries']],
      ],
    },
  }
  // The same ones each time.
  let seed = Number(process.env.SEED ?? 5)
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    const t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    return (((t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t) >>> 14) / 262144
  }
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]

  it.each(['zh', 'en'] as const)('loses nothing of it (%s)', (language) => {
    const of = layouts[language], letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]/gu, '')
    for (let i = 0; i < Number(process.env.RUNS ?? 1500); i++) {
      const [title, main, sauce, steps] = pick(of.recipes)
      const [line, item, step] = [pick(['\n', '\n', '\n\n']), pick(of.items), pick(of.steps)], over = pick(of.sauce)
      const list = (all: string[], one: (text: string, n: number) => string) => all.map((text, n) => one(text, n + 1)).join(line)
      const text = [
        pick(of.title)(title), pick(of.intro), pick(of.main), ...(over ? [list(main, item), over, list(sauce, item)] : [list([...main, ...sauce], item)]),
        pick(of.method), list(steps, step), pick(of.tail),
      ].filter(Boolean).join(pick(['\n', '\n\n']))
      const recipe = pastedRecipe(text)!
      expect([recipe.name, recipe.ingredients.map(letters), recipe.instructions.map(letters)], text).toEqual([title, [...main, ...sauce].map(letters), steps.map(letters)])
    }
  })
})
