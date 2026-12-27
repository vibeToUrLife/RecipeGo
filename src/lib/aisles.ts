import type { Aisle } from '@/lib/types'

export const AISLE_ORDER: Aisle[] = [
  'Produce', 'Meat & Seafood', 'Dairy & Eggs', 'Bakery',
  'Frozen', 'Pantry', 'Spices', 'Beverages', 'Other',
]

// The foods people buy, by the aisle they're found in. A name is filed by the
// last of these in it, as that's what the thing is: chicken stock is stock, and
// 番茄酱 is 酱. Of those that end together it's the longest: ice cream isn't
// cream, nor 玉米 米. So a general word (酱, sauce) covers most of its kind, and
// only the exceptions need listing.
const FOODS: Record<Exclude<Aisle, 'Other'>, string> = {
  'Produce': `
    tomato, tomatillo, garlic, garlic clove, onion, scallion, shallot, leek, chive, potato, yam, taro, cassava,
    carrot, parsnip, turnip, swede, beetroot, beet, radish, daikon, celery, celery rib, celeriac, fennel, cucumber,
    zucchini, courgette, eggplant, aubergine, squash, pumpkin, gourd, okra, bell pepper, sweet pepper, red pepper,
    green pepper, yellow pepper, orange pepper, peppers, capsicum, jalapeno, chilli, chili, chile, corn, sweetcorn,
    pea, edamame, green bean, french bean, runner bean, string bean, long bean, sprout, beansprout, cabbage,
    bok choy, pak choy, pak choi, choy sum, kai lan, kailan, kangkung, lettuce, romaine, spinach, kale, chard,
    rocket, arugula, watercress, salad, endive, greens, broccoli, cauliflower, asparagus, artichoke, bamboo shoot,
    lotus root, mushroom, shiitake, enoki, ginger, galangal, lemongrass, herb, basil, parsley, cilantro, coriander,
    mint, dill, curry leaf, pandan, tofu, tempeh, vegetable, veg, fruit, apple, banana, plantain, orange, lemon,
    lemon juice, lime, lime juice, grapefruit, mandarin, tangerine, clementine, grape, berry, strawberry,
    blueberry, raspberry, blackberry, cherry, peach, nectarine, plum, apricot, pear, mango, papaya, pineapple,
    kiwi, melon, watermelon, avocado, pomegranate, fig, lychee, persimmon,
    菜, 葱, 蒜, 姜, 瓜, 茄, 椒, 小米辣, 土豆, 薯, 芋, 萝卜, 山药, 淮山, 笋, 藕, 玉米, 秋葵, 牛蒡, 芽, 苗, 豆角,
    豌豆, 毛豆, 四季豆, 荷兰豆, 扁豆, 豇豆, 蚕豆, 菇, 菌, 木耳, 豆腐, 豆干, 香干, 豆皮, 西兰花, 芦荟, 叶, 蘑,
    上海青, 芥兰, 葫芦, 茭白, 荸荠, 马蹄, 千张, 薄荷, 罗勒, 紫苏, 香茅, 九层塔, 欧芹, 莳萝, 果, 果肉, 柠檬, 柠檬汁,
    青柠, 青柠汁, 姜汁, 橙, 橘, 桔, 柚, 梨, 葡萄, 提子, 莓, 桃, 车厘子, 李子, 蕉, 菠萝, 榴莲, 荔枝, 龙眼, 椰子,
    石榴, 柿, 甘蔗`,
  'Meat & Seafood': `
    meat, chicken, beef, pork, lamb, mutton, veal, turkey, duck, goose, bacon, ham, sausage, chorizo, salami,
    pepperoni, prosciutto, pancetta, hot dog, meatball, mince, steak, fillet, rib, ribeye, sirloin, brisket, chop,
    loin, tenderloin, drumstick, thigh, wing, breast, liver, oxtail, fish, fish cake, salmon, tuna, cod, haddock,
    halibut, tilapia, trout, bass, snapper, mackerel, sardine, anchovy, eel, sole, catfish, swordfish, seafood,
    shrimp, prawn, ikan bilis, crab, lobster, clam, mussel, oyster, scallop, squid, calamari, octopus, cuttlefish,
    肉, 猪, 牛, 羊, 鸡, 鸭, 鹅, 骨, 里脊, 五花, 腿, 翅, 培根, 肠, 丸, 鱼, 虾, 蟹, 贝, 蛤, 花甲, 蛏, 蚝, 牡蛎, 海鲜,
    海参`,
  'Dairy & Eggs': `
    egg, milk, buttermilk, butter, ghee, margarine, cream, creme fraiche, half and half, yogurt, yoghurt, kefir,
    cheese, parmesan, cheddar, mozzarella, feta, ricotta, mascarpone, brie, gruyere, gouda, halloumi, paneer,
    pecorino,
    蛋, 奶, 奶油, 黄油, 牛油, 芝士, 乳酪, 起司, 马斯卡彭, 优格`,
  'Bakery': `
    bread, sourdough, baguette, ciabatta, focaccia, brioche, bun, roll, bagel, croissant, muffin, toast, tortilla,
    pita, pitta, naan, roti, cake,
    面包, 吐司, 馒头, 包子, 花卷, 法棍, 贝果, 可颂, 汉堡包, 汉堡胚, 蛋糕, 饼`,
  'Frozen': `
    ice, ice cream, sorbet, pastry, filo, pizza, dumpling, gyoza, wonton, wrapper, spring roll, fries,
    冰, 雪糕, 饺, 馄饨, 云吞, 汤圆, 春卷, 蛋挞`,
  'Pantry': `
    pasta, spaghetti, penne, macaroni, fusilli, linguine, fettuccine, tagliatelle, lasagne, lasagna, orzo, gnocchi,
    noodle, ramen, udon, soba, vermicelli, rice, basmati, arborio, rice cake, flour, cornflour, starch, cornstarch,
    sugar, syrup, honey, molasses, gula melaka, oil, cooking spray, vinegar, sauce, soy, kicap, ketchup, puree,
    mustard, dijon, mayonnaise, mayo, chutney, pickle, jam, jelly, marmalade, peanut butter, almond butter,
    nutella, tahini, paste, passata, pesto, salsa, guacamole, gravy, dressing, miso, mirin, rice wine,
    cooking wine, shaoxing wine, sriracha, harissa, chili crisp, chilli crisp, hoisin, gochujang, doubanjiang,
    sambal, belacan, santan, tamarind, stock, broth, bouillon, dashi, soup, bean, lentil, chickpea, split pea,
    black eyed pea, hummus, creamed corn, oat, oatmeal, cereal, granola, cornflake, corn flake, quinoa, couscous,
    bulgur, barley, polenta, semolina, cornmeal, breadcrumb, bread crumb, panko, cracker, biscuit, cookie, chip,
    popcorn, nut, peanut, almond, walnut, pecan, cashew, pistachio, hazelnut, chestnut, coconut, coconut milk,
    coconut cream, condensed milk, evaporated milk, milk powder, protein powder, matcha powder, stock powder, seed,
    flaxseed, raisin, sultana, currant, date, prune, olive, caper, seaweed, nori, kombu, yeast, baking powder,
    baking soda, bicarbonate of soda, cream of tartar, gelatin, gelatine, gelatin powder, agar, agar powder,
    tapioca, cocoa, cocoa powder, custard powder, chocolate, marshmallow, vanilla, extract, essence,
    米, 饭, 面, 粉, 年糕, 麦, 糖, 蜜, 油, 生抽, 老抽, 味极鲜, 醋, 酱, 沙司, 酱汁, 汤汁, 露, 豉, 腐乳, 腐竹, 味噌,
    味淋, 料酒, 米酒, 黄酒, 绍兴酒, 绍酒, 花雕酒, 花雕, 沙茶, 卤水, 枧水, 剁椒, 泡椒, 汤, 椰浆, 桂花, 椰奶, 椰汁,
    椰蓉, 椰丝, 炼乳, 炼奶, 豆, 花生, 核桃, 杏仁, 坚果, 腰果, 开心果, 松子, 瓜子, 栗子, 板栗, 芝麻, 莲子, 枣, 枸杞,
    桂圆, 银耳, 百合, 干, 虾皮, 干贝, 瑶柱, 木鱼花, 柴鱼片, 肉松, 午餐肉, 榨菜, 酸菜, 泡菜, 梅菜, 梅干菜, 雪菜,
    紫菜, 裙带菜, 海带, 海苔, 昆布, 酵母, 苏打, 碱, 吉利丁, 明胶, 可可, 巧克力, 果冻, 面包糠, 香草精, 香草荚, 芥末,
    咖喱块, 罐头`,
  'Spices': `
    salt, pepper, peppercorn, pepper flake, chilli flake, chili flake, chile flake, powder, cumin, paprika,
    cayenne, cinnamon, nutmeg, mace, clove, allspice, cardamom, anise, turmeric, saffron, sumac, curry, masala,
    za'atar, spice, seasoning, bouquet garni, oregano, thyme, rosemary, sage, marjoram, tarragon, bay leaf, msg,
    cumin seed, coriander seed, fennel seed, mustard seed, caraway seed, celery seed, fenugreek,
    盐, 胡椒, 花椒, 麻椒, 干辣椒, 椒粉, 辣椒面, 辣椒碎, 八角, 大料, 茴香, 桂皮, 肉桂, 肉桂粉, 香叶, 月桂叶, 丁香,
    豆蔻, 草果, 陈皮, 甘草, 孜然, 孜然粉, 姜黄, 姜黄粉, 姜粉, 蒜粉, 洋葱粉, 五香粉, 十三香, 咖喱, 咖喱粉, 藏红花,
    迷迭香, 百里香, 牛至, 干罗勒, 罗勒碎, 欧芹碎, 香草, 味精, 鸡精, 鸡粉, 香料, 调料, 调味料`,
  'Beverages': `
    water, juice, wine, champagne, prosecco, sherry, sake, beer, ale, cider, vodka, gin, rum, whisky, whiskey,
    brandy, tequila, liqueur, soda, cola, coke, lemonade, tonic, coffee, coffee bean, espresso, tea, hot chocolate,
    drink,
    水, 汁, 酒, 威士忌, 茶, 茶叶, 咖啡, 咖啡豆, 可乐, 豆浆, 豆奶, 饮料`,
}

const AISLE_OF = new Map<string, Aisle>()
for (const [aisle, foods] of Object.entries(FOODS)) {
  for (const food of foods.split(',')) AISLE_OF.set(food.trim(), aisle as Aisle)
}
// Their plurals too, but for one listed as something else: pepper is a spice,
// peppers are vegetables.
for (const [food, aisle] of [...AISLE_OF]) {
  for (const plural of [food + 's', food + 'es', food.replace(/y$/, 'ies'), food.replace(/f$/, 'ves')]) {
    if (!AISLE_OF.has(plural)) AISLE_OF.set(plural, aisle)
  }
}
const LONGEST = Math.max(...[...AISLE_OF.keys()].map((food) => food.length))

// The words above are in simplified characters: each with its traditional one before it.
const SIMPLIFIED = new Map((
  '絲丝 優优 蘭兰 興兴 凍冻 鳳凤 葉叶 薑姜 塊块 堅坚 頭头 帶带 乾干 開开 條条 棗枣 梘枧 鹼碱 檸柠 歐欧 漢汉 ' +
  '湯汤 滷卤 鹵卤 漿浆 煉炼 豬猪 瑤瑶 鹽盐 筍笋 薺荠 紅红 紹绍 羅罗 腸肠 膠胶 蘆芦 蘇苏 莢荚 薈荟 藥药 蓮莲 ' +
  '蒔莳 蘿萝 蔔卜 蔥葱 蝦虾 蠶蚕 蠔蚝 蠣蛎 蟶蛏 裝装 調调 貝贝 車车 醬酱 銀银 陳陈 張张 麵面 餛馄 飩饨 飯饭 ' +
  '飲饮 餃饺 餅饼 饅馒 馬马 撻挞 魚鱼 鮮鲜 雞鸡 鴨鸭 鵝鹅 麥麦 黃黄 龍龙 雲云 圓圆 極极'
).split(' ').map((pair) => [pair[0], pair[1]]))

const FROZEN = /\bfrozen\b|冷冻|速冻|急冻|冰冻|^冻/
const TINNED = /\b(?:canned|tinned|(?:can|tin)s? of|in (?:\w+ ){0,2}(?:oil|water|brine|syrup))\b|罐装/
// What follows says what's done with it, or what it's for.
const NOTES = /[,;(（，；、]| for | to /
// Fresh, these are with the vegetables; dried or ground, with the spices.
const HERB = /\b(?:basil|parsley|cilantro|coriander|mint|dill|chives?|thyme|rosemary|oregano|sage|marjoram|tarragon|bay|ginger|galangal|turmeric|lemongrass|garlic|onions?|shallots?|chil(?:li|i|e)(?:e?s)?)\b/

export function categorizeIngredient(name: string): Aisle {
  const text = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s/-]+/g, ' ').replace(/[\u4e00-\u9fff]/g, (c) => SIMPLIFIED.get(c) ?? c).trim()
  if (FROZEN.test(text)) return 'Frozen'
  if (TINNED.test(text)) return 'Pantry'
  const aisle = lastFood(text.split(NOTES)[0]) ?? lastFood(text) ?? 'Other'
  if (aisle === 'Produce' && /\b(?:dried|ground|powdered)\b/.test(text)) return HERB.test(text) ? 'Spices' : 'Pantry'
  if (aisle === 'Spices' && /\b(?:fresh|sprigs?|bunch)\b/.test(text) && HERB.test(text)) return 'Produce'
  return aisle
}

function lastFood(text: string): Aisle | undefined {
  for (let end = text.length; end > 0; end--) {
    if (insideWord(text, end)) continue
    for (let start = Math.max(0, end - LONGEST); start < end; start++) {
      const aisle = AISLE_OF.get(text.slice(start, end))
      if (aisle && !insideWord(text, start)) return aisle
    }
  }
}

// Whether the text is between two letters of one word there: an eggplant is no
// egg. (Chinese has no spaces to go by, and needs none.)
function insideWord(text: string, at: number): boolean {
  return /^[a-z]{2}$/.test(text.slice(Math.max(0, at - 1), at + 1))
}
