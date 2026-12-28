import { describe, it, expect } from 'vitest'
import { guessCategory } from '@/lib/recipe/guess-category'
import { CATEGORIES } from '@/lib/recipe/category'

// Names as people write them, with nothing else to go by.
const NAMES = {
  meat: `
    红烧肉, 可乐鸡翅, 宫保鸡丁, 糖醋排骨, 鱼香肉丝, 土豆炖牛肉, 番茄牛腩, 照燒雞腿, 滷肉, 三杯雞, 蚝油牛肉, 狮子头, 蜜汁叉烧, 盐焗鸡,
    夫妻肺片, 糯米鸡, 鸡米花, 小炒黄牛肉, 洋葱炒牛肉, 茶餐厅同款叉烧, 家常菜｜红烧肉的做法, 少油少盐｜清蒸鸡胸, 不加一滴水！番茄牛腩,
    外酥里嫩｜炸鸡翅, 鲜嫩多汁｜鸡胸肉这样做, 饭店同款｜回锅肉, 電鍋滷肉, 电饭煲版叉烧肉, Ayam Masak Merah, Rendang Daging, Sate Ayam,
    Curry Chicken, Bak Kwa, Beef Rendang, Lemon chicken with artichokes, Beef and Broccoli, Aussie Meat Pie, Pork Chops with Celery Salad,
    Creamy Garlic Chicken (One Pan), Air Fryer Chicken Wings, Meatballs in Tomato Sauce, Steak & Potatoes, Fried Chicken from Scratch`,
  seafood: `
    清蒸鲈鱼, 酸菜鱼, 蒜蓉粉丝虾, 滑蛋虾仁, 姜葱炒蟹, 爆炒花甲, 椒盐鱿鱼, 清蒸石斑魚, 鹽焗蝦, 三杯中卷, 咖喱鱼头, 蒜蓉生蚝, 香煎鱼饼,
    Ikan Bakar, Sambal Udang, Sotong Masak Kicap, Asam Pedas Ikan Pari, Otak-otak, Butter Prawns, Grilled Salmon with Avocado Salsa,
    Fish and Chips, Crab Cakes, Shrimp & Broccoli, Ahi Tuna Steaks, Salmon Teriyaki`,
  egg: `
    番茄炒蛋, 韭菜炒鸡蛋, 水蒸蛋, 肉末蒸蛋, 溏心蛋, 麻婆豆腐, 皮蛋豆腐, 日式茶碗蒸, 菜脯煎蛋, 青椒炒香干, 小葱拌豆腐, 溫泉蛋, 滷蛋,
    Telur Dadar, Sambal Telur, Tauhu Sumbat, Steamed Egg, Mapo Tofu, Spinach Quiche, Egg Muffins, Vegetable Omelette, Shakshuka (eggs in tomato sauce)`,
  vegetable: `
    清炒时蔬, 蒜蓉西兰花, 蚝油生菜, 地三鲜, 鱼香茄子, 干锅花菜, 酸辣土豆丝, 拍黄瓜, 凉拌海带丝, 蔬菜沙拉, 鸡胸肉沙拉, 家常菜花, 素什锦,
    马来风光, 韩式泡菜, 炒高麗菜, 涼拌小黃瓜, 虾酱通菜, 稳血糖｜清炒苦瓜, Kangkung Belacan, Sayur Lodeh, Rojak Buah, Sambal Long Beans,
    Caesar Salad, Best Chicken Caesar Salad with Homemade Croutons, Mashed Potatoes, Roasted Brussels Sprouts, Eggplant Parmesan with Basil`,
  soup: `
    番茄蛋花汤, 玉米排骨汤, 西湖牛肉羹, 肉骨茶, 冬阴功, 番茄火锅, 胡椒猪肚鸡, 壽喜燒, 麻辣燙, 酸菜白肉鍋, 排骨湯, 去水肿｜冬瓜汤,
    Sup Ayam, Soto Ayam, Tom Yam, Bak Kut Teh, Chicken Noodle Soup With Carrots, Clam Chowder, Creamy broccoli and Cheddar soup, Beef Stock`,
  staple: `
    扬州炒饭, 海南鸡饭, 滷肉飯, 番茄牛肉意面, 红烧牛肉面, 雲吞麵, 炸酱面, 干炒牛河, 桂林米粉, 皮蛋瘦肉粥, 韭菜鸡蛋饺子, 小笼包, 葱油饼, 煎饼果子,
    萝卜糕, 肠粉, 咖喱叻沙, 法棍, 鍋燒烏龍麵, 牛奶吐司, 巨好吃！鸡蛋三明治, Nasi Lemak, Mee Goreng Mamak, Char Kuey Teow, Laksa Johor,
    Roti Canai, Bihun Sup, Curry Mee, Fried Rice with Satay, Pork Belly Fried Rice, Marry Me Chicken Pasta, Mac & Cheese, Garlic Bread,
    Dinner Rolls, Cheeseburgers, Hamburger, Banana pancakes, Shrimp Tacos, Homemade Pizza Dough, Overnight Oats, Chicken and Waffles`,
  dessert: `
    戚风蛋糕, 蛋挞, 蛋塔, 红豆沙, 绿豆汤, 番薯糖水, 芋圆, 汤圆, 杨枝甘露, 雙皮奶, 酸奶, 南瓜饼, 苹果派, 香蕉面包, 凤梨酥, 芒果冰, 杏仁豆腐,
    拔丝地瓜, 银耳莲子羹, 班蘭蛋糕, 无面粉｜香蕉松糕, 下午茶甜点｜司康, 水果沙拉, Kuih Lapis, Kek Batik, Onde-onde, Pisang Goreng, Bubur Cha Cha,
    Chocolate Chip Cookies, Lemon Cheesecake with Cream, Apple Pie, Pumpkin Pie, Banana Bread, Cinnamon Rolls, Blueberry Muffins,
    Ice Cream, Red Bean Soup, Egg Tarts, Fruit Salad, Egg-free chocolate cake, Cupcakes (egg free), Chocolate Pie`,
  drink: `
    珍珠奶茶, 蜂蜜柚子茶, 抹茶拿铁, 冰美式, 五谷豆浆, 西瓜汁, 鲜榨橙汁, 酸梅湯, 薏米水, 芒果奶昔, 西瓜冰沙, 莫吉托, 檸檬水, 米酒,
    Teh Tarik, Air Bandung, Sirap Limau, Milo Ais, Soya Milk, Iced Coffee, Berry Smoothie, Easy Lemonade (Made with Fresh Lemon Juice), Mojitos`,
  sauce: `
    葱油, 辣椒油, 番茄酱, 参巴酱, 草莓果酱, 万能凉拌汁, 火锅蘸料, 照烧汁, 油泼辣子, 自制咖椰, XO酱,
    Sambal Belacan, Sambal, Kuah Kacang, Kaya, Pesto, Ranch Dressing, Hummus, Peanut Sauce, Strawberry Jam, Taco Seasoning, Biscuit Dip`,
}

describe('guessCategory', () => {
  it.each(Object.entries(NAMES))('tells %s from the name', (kind, names) => {
    const wrong = names.split(/,\s+/).map((name) => [name.trim(), guessCategory(name.trim(), [])]).filter(([, guess]) => guess !== kind)
    expect(wrong).toEqual([])
  })

  it.each([
    ['meat', 'Ropa Vieja', ['2 onions', 'beef brisket', 'tomatoes']],
    ['meat', '外婆的拿手好戏', ['姜', '五花肉', '土豆']],
    ['seafood', 'Lau Chingri', ['bottle gourd', 'prawns', 'mustard oil']],
    ['staple', 'Pastina', ['chicken broth', 'small pasta', 'butter']],
    ['dessert', 'Pastel de nata', ['flour', 'butter', 'sugar', 'eggs']],
    ['drink', 'Sunrise', ['orange juice', 'vodka', 'ice']],
    ['egg', '一口一个', ['鸡蛋', '盐']],
    ['vegetable', 'Tian', ['zucchini', 'tomatoes', 'olive oil']],
    ['staple', '一人食', ['米', '水']],
    ['other', 'Something', ['salt']],
    ['other', '', []],
  ])('tells %s from what’s in %s', (kind, name, ingredients) => {
    expect(guessCategory(name, ingredients)).toBe(kind)
  })

  it('goes by the name before the ingredients', () => {
    expect(guessCategory('番茄炒蛋', ['猪肉', '面条'])).toBe('egg')
  })

  it('only ever gives a category there is', () => {
    for (const name of ['pie', 'pie pie pie', 'bread', 'Chicken pie and', '派', '包', 'and', ' & ', '｜', 'constructor', '__proto__']) {
      expect(CATEGORIES).toContain(guessCategory(name, [name]))
    }
  })

  it('takes no time over a long name', () => {
    const from = performance.now()
    for (const word of ['pie ', 'chicken and ', '包', 'a', '不加', '番茄']) guessCategory(word.repeat(2000), Array(300).fill(word.repeat(50)))
    expect(performance.now() - from).toBeLessThan(3000)
  })
})
