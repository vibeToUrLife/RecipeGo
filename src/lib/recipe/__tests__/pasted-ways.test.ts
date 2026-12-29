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

  // What's said over, under and between them.
  ['more under a numbered step', '红烧排骨\n食材\n排骨500克\n生抽2勺\n做法\n1. 排骨冷水下锅焯水。\n捞出备用\n图1\n2. 炒糖色。\n下排骨\n3. 加水炖40分钟。', '红烧排骨', ['排骨500克', '生抽2勺'], ['排骨冷水下锅焯水。捞出备用', '炒糖色。下排骨', '加水炖40分钟。']],
  ['the same in English', 'Ribs\nIngredients\n500 g ribs\n2 tbsp soy sauce\nMethod\n1. Boil the ribs.\nDrain them\nPhoto 1\n2. Fry them.\n@ribs', 'Ribs', ['500 g ribs', '2 tbsp soy sauce'], ['Boil the ribs. Drain them', 'Fry them.']],
  ['the name of a part between the numbers', '蛋挞\n食材\n面粉200克\n鸡蛋3个\n做法\n蛋挞皮\n1. 揉面。\n蛋挞液\n2. 鸡蛋打散。', '蛋挞', ['面粉200克', '鸡蛋3个'], ['揉面。', '鸡蛋打散。']],
  ['more over the first number', '红豆汤\n食材\n红豆200克\n冰糖20克\n做法\n一共三步，很好记\n1. 红豆加水煮开\n2. 转小火煮40分钟\n3. 加冰糖拌匀', '红豆汤', ['红豆200克', '冰糖20克'], ['红豆加水煮开', '转小火煮40分钟', '加冰糖拌匀'], '一共三步，很好记'],
  ['notes with empty lines between them', '红豆汤\n食材\n红豆200克\n冰糖20克\n做法\n1. 红豆加水煮开。\n2. 加冰糖拌匀。\n\n小贴士\n\n红豆不用泡太久\n\n三天内吃完\n\n喜欢的点个赞吧～', '红豆汤', ['红豆200克', '冰糖20克'], ['红豆加水煮开。', '加冰糖拌匀。'], '红豆不用泡太久\n三天内吃完'],
  ['a tip after the first of the steps', 'Fish\nIngredients\n1 sea bass\n3 slices ginger\nMethod\nSteam it for 8 minutes.\n\nTip: keep the heat low.\n\nServe hot.', 'Fish', ['1 sea bass', '3 slices ginger'], ['Steam it for 8 minutes.', 'Tip: keep the heat low.', 'Serve hot.']],
  ['what to do before the rest', '红豆汤\n红豆提前一晚泡水\n\n红豆200克\n冰糖20克\n\n红豆加水煮开\n转小火煮40分钟', '红豆汤', ['红豆200克', '冰糖20克'], ['红豆提前一晚泡水', '红豆加水煮开', '转小火煮40分钟']],
  ['the only step, with numbers after it', 'Lasagne\n\nZucchini\nBasil\nPine nuts\n\nBlend the basil with the pine nuts. Slice the zucchini and layer it all in a dish.\n\n12 likes\n\n3 shares', 'Lasagne', ['Zucchini', 'Basil', 'Pine nuts'], ['Blend the basil with the pine nuts. Slice the zucchini and layer it all in a dish.', '12 likes', '3 shares']],
  ['the same, and many of them over the first heading', '红烧排骨\n红豆提前一晚泡水\n\n清水1升\n盐适量\n红豆200克\n洋葱半个，切丝\n胡椒粉少许\n料酒1勺\n葱1根\n腌料：\n排骨500克\n生抽2勺\n\n排骨焯水洗净\n大火收汁', '红烧排骨',
    ['清水1升', '盐适量', '红豆200克', '洋葱半个，切丝', '胡椒粉少许', '料酒1勺', '葱1根', '排骨500克', '生抽2勺'], ['红豆提前一晚泡水', '排骨焯水洗净', '大火收汁']],
  ['the same over a heading', 'Cake\nPreheat the oven to 180°C\nIngredients\n200 g flour\n3 eggs\nMethod\nBeat the eggs.\nFold in the flour.', 'Cake', ['200 g flour', '3 eggs'], ['Preheat the oven to 180°C', 'Beat the eggs.', 'Fold in the flour.']],
  ['a heading that nobody knows', '炖牛腩\n\n牛腩500克\n食用油\n\n配菜：\n土豆1个\n胡萝卜1根\n\n牛腩焯水\n加水炖40分钟', '炖牛腩', ['牛腩500克', '食用油', '土豆1个', '胡萝卜1根'], ['牛腩焯水', '加水炖40分钟']],
  ['names with empty lines between them', '红烧排骨\n孩子最爱吃的一道菜\n\n- 盐\n\n- 食用油\n\n- 排骨500克\n\n做法\n- 排骨焯水\n\n- 加水炖40分钟', '红烧排骨', ['盐', '食用油', '排骨500克'], ['排骨焯水', '加水炖40分钟']],
  ['a note in brackets after the last of them', 'Bean soup\n\n200 g beans\n2 star anise\n(leave it out if you have none)\n\nBoil the beans.\nSimmer for 40 minutes.', 'Bean soup', ['200 g beans', '2 star anise (leave it out if you have none)'], ['Boil the beans.', 'Simmer for 40 minutes.']],
  ['a half, cut up, as the last of a part', '凉拌木耳\n食材\n木耳200克\n洋葱半个，切丝\n酱汁：\n生抽2勺\n香醋1勺\n做法\n木耳焯水\n拌匀', '凉拌木耳', ['木耳200克', '洋葱半个，切丝', '生抽2勺', '香醋1勺'], ['木耳焯水', '拌匀']],

  // And some that only just hold together.
  ['what to get ready, under a heading of its own', '番茄炒蛋\n食材\n番茄2个\n鸡蛋3个\n油2勺\n葱1根\n备料\n番茄切成小块，鸡蛋打散备用，葱切成葱花放一边。\n开始制作\n锅里放油，先把鸡蛋炒熟盛出来，再炒番茄炒出汁水。\n装盘\n把鸡蛋倒回锅里一起炒匀，撒上葱花就可以吃了。', '番茄炒蛋', ['番茄2个', '鸡蛋3个', '油2勺', '葱1根'], ['番茄切成小块，鸡蛋打散备用，葱切成葱花放一边。', '锅里放油，先把鸡蛋炒熟盛出来，再炒番茄炒出汁水。', '装盘', '把鸡蛋倒回锅里一起炒匀，撒上葱花就可以吃了。']],
  ['amounts in brackets with only gaps between them', '红烧肉\n食材：五花肉 (500克) 葱 (2根) 姜 (3片) 生抽 (2勺) 糖 (半勺) 盐 (适量)\n做法：五花肉切块焯水。\n锅中放油炒香葱姜。\n加生抽和水炖40分钟。', '红烧肉', ['五花肉 (500克)', '葱 (2根)', '姜 (3片)', '生抽 (2勺)', '糖 (半勺)', '盐 (适量)'], ['五花肉切块焯水。', '锅中放油炒香葱姜。', '加生抽和水炖40分钟。']],
  ['a name with the word of a step in it', '某某菜\n面条200克、备用油、青菜1把、盐适量\n水开下面\n捞出装盘', '某某菜', ['面条200克', '备用油', '青菜1把', '盐适量'], ['水开下面', '捞出装盘']],
  ['names with commas, under a line of praise', '【凉拌黄瓜】\n懒人必学，10分钟搞定\n黄瓜，大蒜，香醋，香油，盐\n【做法】\n黄瓜拍碎切段\n大蒜切末\n所有调料拌匀\n淋在黄瓜上', '凉拌黄瓜', ['黄瓜', '大蒜', '香醋', '香油', '盐'], ['黄瓜拍碎切段', '大蒜切末', '所有调料拌匀', '淋在黄瓜上']],
  ['how long it takes, after the last number', '番茄炒蛋\n\n番茄2个\n鸡蛋3个\n\n做法\n1. 锅里放油炒糖色\n\n2. 洗净切块\n\n大概五分钟就好', '番茄炒蛋', ['番茄2个', '鸡蛋3个'], ['锅里放油炒糖色', '洗净切块'], '大概五分钟就好'],
  ['a list set apart, its first with no amount', '红豆汤\n\n白胡椒\n八角2颗\n\n- 转小火煮40分钟。\n- 大火收汁。', '红豆汤', ['白胡椒', '八角2颗'], ['转小火煮40分钟。', '大火收汁。']],
  ['facts over the headings, and no name', 'Serves 4\nPrep: 10 min | Cook: 30 min\nINGREDIENTS\nCucumber\nGarlic\nRice vinegar\nSesame oil\nSugar\nDirections:\n1. Smash the cucumber.\n2. Mince the garlic.\n3. Mix everything together.\n4. Chill before serving.', '', ['Cucumber', 'Garlic', 'Rice vinegar', 'Sesame oil', 'Sugar'], ['Smash the cucumber.', 'Mince the garlic.', 'Mix everything together.', 'Chill before serving.']],
  ['names and no title', '黄瓜、大蒜\n酱汁：\n香醋、香油、盐\n开始做\n黄瓜拍碎切段；\n大蒜切末；\n小贴士：火不要太大\n所有调料拌匀；\n淋在黄瓜上；\n喜欢的点个赞吧～\n#家常菜 #美食', '', ['黄瓜', '大蒜', '香醋', '香油', '盐'], ['黄瓜拍碎切段；', '大蒜切末；', '小贴士：火不要太大', '所有调料拌匀；', '淋在黄瓜上；']],
  ['the same as a list', '- 黄瓜\n\n- 大蒜\n\n- 香醋\n\n- 香油\n\n- 盐\n\n开始做\n黄瓜拍碎切段\n\n大蒜切末\n\n所有调料拌匀\n\n淋在黄瓜上\n\n#家常菜#晚餐吃什么', '', ['黄瓜', '大蒜', '香醋', '香油', '盐'], ['黄瓜拍碎切段', '大蒜切末', '所有调料拌匀', '淋在黄瓜上']],
  ['a part with only its name in capitals', 'Cucumber salad\n\nYou\'ll need:\nCucumber, garlic\n\nSAUCE\nRice vinegar, sesame oil, sugar\n\nInstructions\n1) Smash the cucumber\n2) Mince the garlic\n3) Mix everything together\n4) Chill before serving', 'Cucumber salad', ['Cucumber', 'garlic', 'Rice vinegar', 'sesame oil', 'sugar'], ['Smash the cucumber', 'Mince the garlic', 'Mix everything together', 'Chill before serving']],
  ['such a name on a line of its own', '某某菜\n面条200克\n备用油\n青菜1把\n盐适量\n水开下面\n捞出装盘', '某某菜', ['面条200克', '备用油', '青菜1把', '盐适量'], ['水开下面', '捞出装盘']],
  ['what to do first, right over the list', '红豆汤\n烤箱先预热180度。\n• 盐\n• 生抽2勺\n以上是两人份\n1. 大火收汁。\n2. 红豆加水煮开。\n3. 红豆加水煮开。\n小贴士：\n- 红豆不用泡太久。\n- 用老冰糖更香。\n甜度可以自己调。', '红豆汤', ['盐', '生抽2勺', '以上是两人份'], ['烤箱先预热180度。', '大火收汁。', '红豆加水煮开。', '红豆加水煮开。'], '红豆不用泡太久。\n用老冰糖更香。\n甜度可以自己调。'],
  ['two names with a gap, under a line of praise', '家人们这个真的绝了😋\n黄瓜 大蒜\n调料：\n香醋 香油 盐\n做法：\n1️⃣黄瓜拍碎切段；\n2️⃣大蒜切末；\n3️⃣所有调料拌匀；\n4️⃣淋在黄瓜上；', '', ['黄瓜', '大蒜', '香醋', '香油', '盐'], ['黄瓜拍碎切段；', '大蒜切末；', '所有调料拌匀；', '淋在黄瓜上；']],
  ['all on one line with nothing between them', 'Soy chicken\nIngredients: chicken thighs 500 g soy sauce 3 tbsp eggs 2 pizza dough 1/2 cup garlic 4 cloves salt 1 tsp\nMethod: Cut the chicken into pieces.\nFry the garlic until golden.\nAdd the soy sauce and simmer for 20 minutes.', 'Soy chicken', ['chicken thighs 500 g soy sauce 3 tbsp eggs 2 pizza dough 1/2 cup garlic 4 cloves salt 1 tsp'], ['Cut the chicken into pieces.', 'Fry the garlic until golden.', 'Add the soy sauce and simmer for 20 minutes.']],
  ['what to do first, over only one with an amount', '红豆汤\n红豆提前一晚泡水。\n\n盐\n胡椒粉少许\n\n1. 排骨焯水洗净。\n2. 加冰糖拌匀。', '红豆汤', ['盐', '胡椒粉少许'], ['红豆提前一晚泡水。', '排骨焯水洗净。', '加冰糖拌匀。']],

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

  it.each(['zh', 'en'] as const)('loses nothing of it (%s)', { timeout: 30_000 }, (language) => {
    const of = layouts[language], letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]/gu, '')
    for (let i = 0; i < Number(process.env.RUNS ?? 1000); i++) {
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

// Steps with more under them, and what's said around the ingredients: all of it
// has to be somewhere, and what's needed where it belongs.
describe('pastedRecipe, with more to say', () => {
  const words = {
    zh: {
      title: ['红豆汤', '红烧排骨', '蒸鱼'], heads: [['食材', '做法'], ['食材：', '做法：'], ['', '做法'], ['', '']], early: ['红豆提前一晚泡水', '排骨提前一小时腌好', '烤箱先预热180度'],
      items: ['红豆200克', '排骨500克', '冰糖20克', '鸡蛋3个', '盐适量', '清水1升', '葱1根', '黄油50克（融化）', '蒜3瓣，切末', '洋葱半个，切丝', '牛奶100ml（或水）'], part: ['酱汁：', '腌料：', '配菜：'],
      steps: ['红豆加水煮开', '转小火煮40分钟', '排骨冷水下锅焯水', '大火收汁', '鸡蛋打散，加一点盐', '倒掉盘子里的水，淋上蒸鱼豉油'], numbers: ['1. ', '1、', '第一步：', '①', '', '- '], stop: '。',
      more: ['捞出备用', '关火', '放凉', '翻面', '撒葱花', '下排骨', '这个时候要不停翻动，不然很容易糊底', '（这样更嫩）', '孩子特别喜欢这个味道', '约10分钟', '小贴士：火不要太大', '- 盖上锅盖', '- 加盐'],
      over: ['小贴士：', '小贴士', '注意事项：', 'Tips'], notes: ['红豆不用泡太久', '用老冰糖更香', '没吃完放冰箱，三天内吃完', '甜度可以自己调'],
    },
    en: {
      title: ['Red bean soup', 'Braised ribs', 'Steamed fish'], heads: [['Ingredients', 'Method'], ['Ingredients:', 'Method:'], ['', 'Method'], ['', '']], early: ['Soak the beans in water the night before', 'Marinate the ribs an hour ahead', 'Preheat the oven to 180°C'],
      items: ['200 g red beans', '500 g ribs', '20 g sugar', '3 eggs', '1 pinch salt', '1 litre water', '2 tbsp soy sauce', '50 g butter (melted)', '3 cloves garlic, minced', '1/2 onion, sliced', '100 ml milk (or water)'], part: ['For the sauce:', 'Marinade:', 'Topping:'],
      steps: ['Boil the beans in the water', 'Simmer on low for 40 minutes', 'Blanch the ribs and rinse them', 'Turn up the heat', 'Beat the eggs with a pinch of salt', 'Pour off the water and drizzle over the soy sauce'], numbers: ['1. ', '1) ', 'Step 1: ', '①', '', '- '], stop: '.',
      more: ['Drain them', 'Set aside', 'Cover', 'Stir well', 'Add ribs', 'Serve hot', 'Keep stirring all the time or it sticks to the bottom', '(this keeps it soft)', 'The kids love this one', 'About 10 minutes', 'Tip: keep the heat low', '- Let it cool', '- Add salt'],
      over: ['Notes:', 'Notes', 'Tips:', 'Tip'], notes: ['The beans need no long soak', 'Rock sugar tastes better', 'Keeps for three days in the fridge', 'As sweet as you like it'],
    },
  }
  let seed = Number(process.env.SEED ?? 11)
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    const t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    return (((t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t) >>> 14) / 262144
  }
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]
  // None of them twice.
  const some = (list: string[], least: number, most: number) => list.map((one) => ({ one, at: random() })).sort((a, b) => a.at - b.at).slice(0, least + Math.floor(random() * (most - least + 1))).map(({ one }) => one)

  it.each(['zh', 'en'] as const)('loses nothing of it (%s)', { timeout: 30_000 }, (language) => {
    const of = words[language], letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]/gu, '')
    for (let i = 0; i < Number(process.env.RUNS ?? 1000); i++) {
      const [head, method] = pick(of.heads), numbers = pick(of.numbers), stop = pick(['', of.stop]), bullet = pick(['', '', '- ', '• '])
      const [line, under, between] = [pick(['\n', '\n', '\n\n']), pick(['\n', '\n', '\n\n']), pick(['\n', '\n', '\n\n'])]
      const early = some(of.early, 0, 1), all = some(of.items, 5, 8), items = all.slice(0, pick([2, 3, 4, 5])), part = random() < 0.3 ? all.slice(5) : [], notes = some(of.notes, 0, 2)
      const steps = some(of.steps, 2, 4).map((step) => [step, ...(random() < 0.5 ? some(of.more, 1, 2) : [])])
      const text = [
        [pick(of.title), ...early].join('\n'),
        [head, [...items.map((item) => bullet + item), ...(part.length ? [pick(of.part), ...part.map((item) => bullet + item)] : [])].join(line)].filter(Boolean).join('\n'),
        [method, steps.map((step, n) => numbers.replace(/[1一]/, (one) => (one === '1' ? String(n + 1) : '一二三四'[n])).replace('①', '①②③④'[n]) + step.map((one) => one + stop).join(under)).join(between)].filter(Boolean).join('\n'),
        ...(notes.length ? [[pick(of.over), ...notes].join(line)] : []),
      ].join('\n\n')
      const recipe = pastedRecipe(text)!
      expect(recipe.ingredients.map(letters), text).toEqual([...items, ...part].map(letters))
      const told = letters([...recipe.instructions, recipe.description ?? ''].join(' '))
      expect([...early, ...steps.flat(), ...notes].filter((one) => !told.includes(letters(one.replace(/^(?:小贴士：|Tip: )/, '')))), text).toEqual([])
    }
  })
})
