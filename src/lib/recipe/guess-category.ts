import { categorizeIngredient } from '@/lib/aisles'
import { lastOf, plainly } from '@/lib/food-words'
import type { Category } from '@/lib/recipe/category'

// What dishes are called, by what they are. The last of these in a name is what
// it is (see lastOf): 牛肉面 is noodles, and chicken noodle soup is soup.
const DISHES = {
  meat: `
    meat, chicken, hen, poultry, beef, pork, lamb, mutton, goat, veal, venison, turkey, duck, goose, quail, rabbit,
    bacon, ham, gammon, sausage, bratwurst, chorizo, meatball, meatloaf, mince, steak, roast, rib, brisket, chop, loin,
    tenderloin, sirloin, drumstick, thigh, wing, breast, liver, oxtail, shank, kebab, kabob, satay, schnitzel, carnitas,
    carne asada, barbacoa, bulgogi, char siu, bak kwa, lor bak, souvlaki, gyro, stroganoff, goulash, bourguignon,
    tikka masala, tandoori, nugget, cabbage roll, black pudding, pot pie, shepherds pie, cottage pie,
    肉, 猪, 牛, 羊, 鸡, 鸭, 鹅, 鸽, 鹌鹑, 兔, 骨, 排, 里脊, 里肌, 五花, 腩, 腿, 翅, 爪, 蹄, 肘, 肚丝, 肚条, 爆肚, 肠, 腰花, 胗, 肝, 肺片, 培根,
    丸, 狮子头, 叉烧, 烧腊, 沙爹, 肉饼, 皮冻, 毛血旺, 烤串, 鸡米花, 五香, 小炒, 香锅`,
  seafood: `
    fish, fish cake, fish steak, salmon, salmon steak, tuna, tuna steak, swordfish steak, cod, haddock, halibut,
    tilapia, trout, bass, snapper, mackerel, sardine, anchovy, eel, sole, catfish, swordfish, barramundi, pomfret,
    stingray, mahi mahi, seafood, shrimp, prawn, scampi, crab, crab cake, salmon cake, lobster, clam, mussel, oyster,
    scallop, squid, calamari, octopus, cuttlefish, ceviche, sashimi, siakap, tenggiri, bilis,
    鱼, 虾, 蟹, 贝, 带子, 蛤, 花甲, 蛏, 蚝, 蚵, 牡蛎, 蚬, 螺, 鲍, 海鲜, 海参, 八爪, 中卷, 小卷, 鱼丸, 鱼饼, 虾丸, 虾饼`,
  egg: `
    egg, huevos, omelette, omelet, frittata, quiche, shakshuka, strata, tamago, tofu, yong tau foo, tempeh,
    蛋, 蛋羹, 茶碗蒸, 赛螃蟹, 玉子烧, 豆腐, 豆腐饼, 豆腐丸, 蛋饺, 豆干, 香干, 豆皮, 腐竹, 千张, 素鸡`,
  vegetable: `
    vegetable, veg, veggie, salad, slaw, coleslaw, tabbouleh, ratatouille, kimchi, pickle, sauerkraut, fries, potato,
    latke, hash brown, yam, taro, cassava, carrot, parsnip, turnip, beet, beetroot, radish, celery, fennel, cucumber,
    zucchini, courgette, eggplant, aubergine, squash, pumpkin, okra, pepper, corn, sweetcorn, pea, edamame, sprout,
    cabbage, bok choy, pak choy, lettuce, spinach, kale, chard, greens, broccoli, cauliflower, cauliflower steak,
    asparagus, artichoke, mushroom, tomato, onion, leek, garlic, avocado, bean, lentil, chickpea, dal, dhal, falafel,
    buddha delight, buddhas delight,
    菜, 蔬, 素, 斋, 瓜, 茄, 椒, 牛蒡, 牛油果, 土豆饼, 薯, 薯饼, 芋, 萝卜, 山药, 笋, 藕, 藕饼, 玉米, 秋葵, 豆, 苗, 菇, 菌, 木耳, 西兰花, 西葫芦,
    芹, 荷塘小炒, 三鲜, 三丝, 马来风光, 沙拉, 色拉, 沙律, 西红柿, 洋葱, 茼蒿, 芥兰, 芥蓝, 折耳根, 阿扎, 上海青, 百合, 海带, 花生`,
  soup: `
    soup, broth, stock, chowder, bisque, gumbo, gazpacho, minestrone, borscht, hot pot, hotpot, steamboat, tom yum,
    tom yam, tomyam, tom kha, bakuteh,
    汤, 羹, 肉骨茶, 冬阴功, 冬荫功, 冬炎, 猪肚鸡, 椰子鸡, 火锅, 寿喜锅, 寿喜烧, 部队锅, 泡菜锅, 白肉锅, 麻辣锅, 豆乳锅, 豆腐锅, 锅底,
    麻辣烫, 关东煮`,
  staple: `
    rice, risotto, paella, biryani, briyani, pilaf, pilau, jollof, jambalaya, congee, porridge, oatmeal, oats, granola,
    muesli, cereal, noodle, pasta, spaghetti, linguine, fettuccine, tagliatelle, pappardelle, bucatini, penne, rigatoni,
    ziti, orzo, macaroni, mac and cheese, mac & cheese, lasagna, lasagne, carbonara, bolognese, alfredo, cacio e pepe,
    gnocchi, ravioli, tortellini, manicotti, cannelloni, shell, couscous, quinoa, polenta, grits, ramen, udon, soba,
    pho, pad thai, lo mein, chow mein, yakisoba, japchae, vermicelli, laksam, chee cheong fun, lo mai gai, sourdough,
    baguette, focaccia, ciabatta, brioche, bagel, toast, crouton, cornbread, mantou, bao, sandwich, toastie, panini,
    blt, burger, hamburger, cheeseburger, slider, hot dog, sloppy joe, wrap, burrito, taco, taquito, quesadilla, enchilada, fajita,
    tostada, nachos, tamale, tortilla, pita, naan, paratha, chapati, capati, dosa, tosai, thosai, idli, flatbread,
    pizza, calzone, stromboli, dumpling, gyoza, potsticker, wonton, spring roll, egg roll, samosa, curry puff, empanada,
    okonomiyaki, takoyaki, pierogi, crepe, pancake, waffle, sushi, onigiri, kimbap, gimbap, bibimbap, poke bowl,
    stuffing, rice cake, yam cake, yorkshire pudding, grilled cheese,
    米, 饭, 粥, 面, 粉, 牛河, 蛋河, 炒河, 粿, 粄, 凉皮, 拉皮, 乌冬, 乌龙, 法棍, 塔可, 肉酥饼, 油酥饼, 菜酥饼, 披萨, 比萨, 馒头, 花卷,
    鸡蛋饺, 手卷, 寿司, 肉包, 菜包, 菜包子, 小笼包, 生煎包, 水煎包, 汉堡包, 烧卖, 饺, 锅贴, 馄饨, 云吞, 抄手, 年糕, 萝卜糕, 芋头糕,
    粽, 春卷, 三明治, 三文治, 汉堡, 热狗, 吐司, 土司, 贝果, 燕麦, 麦片, 丼, 盒子, 疙瘩, 馍, 油条, 煎饼果子, 松饼, 华夫饼, 叻沙`,
  dessert: `
    cake, cheesecake, cupcake, shortcake, cookie, oreo, smore, brownie, blondie, scone, biscuit, shortbread,
    gingerbread, pumpkin bread, zucchini bread, pumpkin muffin, zucchini muffin, carrot muffin, pumpkin pie,
    sweet potato pie, pie crust, egg tart, crumble, crisp, cobbler, pudding, custard, mousse, ice cream,
    ice cream sandwich, peanut butter, sorbet, sherbet, gelato, popsicle, parfait, sundae, trifle, tiramisu, pavlova,
    meringue, macaron, macaroon, truffle, fudge, candy, candies, caramel, toffee, brittle, bark, marshmallow, doughnut,
    donut, churro, eclair, cream puff, profiterole, croissant, danish, pastry, cinnamon roll, cinnamon bun, sticky bun,
    sweet roll, swiss roll, treat, strudel, baklava, halva, energy ball, energy bite, protein ball, bar, flapjack, flan,
    creme brulee, panna cotta, frosting, icing, ganache, buttercream, whipped cream, chocolate, dessert, compote,
    dorayaki, mochi, red bean soup, green bean soup, mung bean soup, tau fu fa, tong sui, ice kacang, fruit,
    fruit salad, apple, applesauce, banana, orange, lemon, pear, peach, plum, berry, strawberry, blueberry, raspberry,
    cranberry, cherry, mango, pineapple, rhubarb, date, fig,
    戚风, 饼干, 曲奇, 布丁, 慕斯, 冰, 糖水, 甜水, 甜汤, 甜粥, 甜品, 甜点, 皮奶, 撞奶, 炖奶, 酸奶, 炸鲜奶, 班戟, 芝士, 蛋塔, 挞, 泡芙, 提拉米苏,
    麻薯, 麻糬, 麻糍, 糯米糍, 糍粑, 青团, 驴打滚, 煎堆, 笑口枣, 汤圆, 小圆子, 元宵, 酒酿, 酒酿小丸子, 月饼, 南瓜饼, 豆沙, 豆沙包,
    豆爽, 红豆饼, 绿豆饼, 酥饼, 老婆饼, 杏仁, 杏仁豆腐, 黑糯米, 红豆汤, 绿豆汤, 莲子汤, 莲子羹, 银耳羹, 银耳汤, 梨汤, 芋圆, 龟苓膏,
    仙草, 凉粉, 冰粉, 豆花, 豆腐花, 芝麻糊, 花生糊, 西米, 露, 雪蛤, 喳喳, 渣渣, 煎蕊, 马芬, 玛芬, 司康, 布朗尼, 舒芙蕾, 马卡龙,
    雪媚娘, 瓦片, 千层, 酥, 糕, 冻, 椰丝, 奶油, 甜甜圈, 糖, 巧克力, 核桃, 果, 水果沙拉, 香蕉, 梨, 小贝, 可颂, 毛巾卷, 瑞士卷, 费南雪,
    玛德琳, 沙琪玛, 南瓜派, 薯派, 拔丝红薯, 拔丝地瓜, 拔丝山药, 拔丝芋头`,
  drink: `
    tea, coffee, cafe, latte, cappuccino, espresso, mocha, smoothie, shake, milkshake, juice, lemonade, limeade, punch,
    cocktail, mocktail, margarita, mojito, martini, sangria, spritz, daiquiri, hot chocolate, hot cocoa, eggnog,
    cold brew, cider, kombucha, kefir, lassi, horchata, agua fresca, milk, milo, drink, beverage, water, soda, wine,
    beer, ale,
    茶, 咖啡, 美式, 拿铁, 卡布奇诺, 奶昔, 果昔, 思慕雪, 冰沙, 汁, 水, 豆浆, 奶, 米浆, 饮, 饮料, 特调, 莫吉托, 酒, 梅汤, 可可, 热巧克力`,
  sauce: `
    sauce, dressing, vinaigrette, marinade, rub, seasoning, spice mix, spice blend, dip, hummus, guacamole, salsa,
    pesto, chutney, relish, jam, marmalade, preserves, ketchup, mayo, mayonnaise, aioli, mustard, gravy, syrup,
    tzatziki, chimichurri, tapenade, paste, oil, chili crisp, chilli crisp, herb butter, garlic butter, almond butter,
    apple butter, spread, pico de gallo, sambal, kaya,
    咖椰, 酱, 酱汁, 蘸汁, 料汁, 腌汁, 卤汁, 烧汁, 椒汁, 醋汁, 凉拌汁, 蘸料, 腌料, 调料, 卤料, 底料, 拌料, 烤料, 肉料, 酱料, 油, 卤水, 沙司, 辣子, 姜蓉, 姜茸, 蒜蓉`,
  // Told by what's in them: a chicken pie is no dessert, and banana bread is one.
  pie: 'pie, tart, tartlet, galette, turnover, muffin, 派, 塔',
  bread: 'bread, loaf, roll, bun, 面包, 包, 包子, 饼',
}
// Malay has it the other way round, the first word saying what it is: nasi
// goreng ayam is rice.
const MALAY = {
  meat: 'ayam, daging, kambing, itik, babi, sate, satay, rendang',
  seafood: 'ikan, udang, sotong, ketam, kerang, siakap, otak otak',
  egg: 'telur, tauhu, tahu, tempe',
  vegetable: 'sayur, kangkung, terung, bayam, taugeh, kacang panjang, petai, acar, rojak, ulam, kerabu, pecel, gado gado',
  soup: 'sup, sop, soto, singgang, bak kut teh',
  staple: 'nasi, bubur, mee, mi, mihun, bihun, kuey teow, laksa, lontong, ketupat, lemang, pulut, roti, murtabak, popiah, ' +
    'cucur, karipap, maggi',
  dessert: 'kuih, kek, biskut, bahulu, puding, agar agar, cendol, ais kacang, apam, onde onde, ondeh ondeh, seri muka, ' +
    'lepat, cekodok, pulut hitam, bubur pulut hitam, bubur kacang, bubur cha cha, pengat, serawa, pisang goreng, dodol, ' +
    'tepung pelita, sago gula melaka',
  drink: 'teh, kopi, air, jus, sirap, bandung, limau ais, milo',
  sauce: 'kuah, pes',
}

const lastDish = lastOf(DISHES)
const malay = new Map(Object.entries(MALAY).flatMap(([kind, words]) => words.split(', ').map((word) => [word, kind as Category] as const)))
const MALAY_WORD = new RegExp(`(?<![a-z])(?:${[...malay.keys()].sort((a, b) => b.length - a.length).join('|')})(?![a-z])`)

// Where a part of a name ends: 可乐鸡翅｜巨下饭, Shakshuka (eggs in tomato sauce).
const PART = /[()（）【】「」|｜:：，;；。!！?？~～\n]|\s[-–—]\s|\.\s/
// What follows says what it's with, in or like.
const WITH = / (?:with|w|in|on|over|from|for|by|without|a la|alla) | a l'|[配佐]/
const AND = / (?:and|&|'?n'?|\+) /
// What names say besides: how it's cooked, that it goes well with rice, what's
// left out, what it's good for. There's a word for a dish in each, yet it isn't one.
const ASIDE = new RegExp([
  '\\bair fr(?:y|yer|ied)\\b|\\bau jus\\b|\\b[a-z]+ free\\b',
  '电饭[煲锅]|冰箱|冷冻|速冻|料理|米饭杀手|下饭菜?|[送配]饭菜?|[吃做干]饭|(?:年夜|团圆|[早午晚])饭|[早午]茶|饭店|酒店|茶餐厅|米其林|露营|派对',
  '(?:家常|快手|懒人|下酒|宴客|待客|请客|私房|拿手|招牌|特色|家乡|年夜?|名|硬|川|湘|粤|东北|客家|娘惹|[中西泰韩日]式|道|做|剩)菜(?![心花苔脯干饭包])',
  '[无少低零0控戒免](?:[糖油盐脂奶蛋水]|面粉)|不[加放用吸出][^ ]{0,4}?[糖油盐奶蛋水粉]|血糖|[刮去]油|水肿|补水|排毒|[养护润][胃肝肠]',
  '[多爆收汤]汁|汁水|奶香|外酥|酥脆|香酥|流口水|宝贝|傻瓜|包教包会|[里外上下表]面|[效如结]果',
].join('|'), 'g')

export function guessCategory(title: string, ingredients: string[]): Category {
  for (const part of title.split(PART)) {
    const dish = plainly(part).replace(/’/g, "'").replace(ASIDE, ' ').trim().split(WITH)[0]
    const first = MALAY_WORD.exec(dish)
    if (first) return malay.get(first[0])!
    const kind = kindOf(dish)
    if (kind) return kind
  }
  const kind = fromIngredients(ingredients)
  return kind === 'other' ? kindOf(plainly(title)) ?? kind : kind
}

function kindOf(dish: string): Category | undefined {
  const last = lastDish(dish)
  if (!last) return undefined
  const { kind, before } = last
  if (kind === 'pie' || kind === 'bread') {
    const filled = kindOf(before)
    if (kind === 'bread') return filled === 'dessert' ? 'dessert' : 'staple'
    return filled && ['meat', 'seafood', 'egg', 'vegetable'].includes(filled) ? filled : 'dessert'
  }
  // Beef and broccoli is beef, though beef and broccoli soup is soup.
  if (AND.test(before) && ['vegetable', 'egg', 'dessert', 'sauce', 'drink'].includes(kind)) {
    const main = kindOf(before.split(AND)[0])
    if (main === 'meat' || main === 'seafood' || (main && kind === 'sauce')) return main
  }
  return kind
}

const NOODLES = /\b(?:noodles?|pasta|spaghetti|macaroni|penne|linguine|fettuccine|lasagn[ae]|vermicelli|tortillas?|pizza dough)\b|面条|意面|意粉|米粉|河粉|粿条|米线|乌冬|粉丝/
const SWEET = /\b(?:sugar|honey|maple syrup|chocolate|condensed milk|marshmallows?)\b|糖|蜜|巧克力|炼[乳奶]/
const BAKED = /\b(?:flour|butter|cream|cocoa|oats|gelatine?|almond meal)\b|面粉|黄油|牛油|奶油|可可|糯米粉|西米|吉利丁/

// For a name that doesn't say, such as Ropa Vieja or 夫妻肺片.
function fromIngredients(names: string[]): Category {
  const plain = names.map(plainly), aisles = names.map(categorizeIngredient)
  const some = (what: RegExp) => plain.some((name) => what.test(name))
  if (some(NOODLES)) return 'staple'
  const meat = plain.filter((_, i) => aisles[i] === 'Meat & Seafood').map(kindOf).find((kind) => kind === 'meat' || kind === 'seafood')
  if (meat) return meat
  if (some(SWEET) && some(BAKED)) return 'dessert'
  if (plain.filter((name, i) => aisles[i] === 'Beverages' && !/\bwater\b|水/.test(name)).length > names.length / 3) return 'drink'
  const kinds = plain.map(kindOf)
  return (['egg', 'vegetable'] as const).find((kind) => kinds.includes(kind)) ?? (some(/\brice\b|米/) ? 'staple' : 'other')
}
