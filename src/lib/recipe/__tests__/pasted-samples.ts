// Recipes the way people send, post and print them, and what's to be read from
// each. An ingredient is written name|quantity|unit, as in the form.
export interface Sample {
  id: string
  text: string
  title: string
  servings?: number
  prep?: number
  cook?: number
  source?: string
  notes?: string
  ingredients: string[]
  steps: string[]
}

export const samples: Sample[] = [
  { id: 'wa-zh', title: '番茄炒蛋', text: `*番茄炒蛋*

材料：
鸡蛋 3个
番茄 2个
盐 1/2茶匙
糖 1茶匙

做法：
1. 鸡蛋打散，加少许盐
2. 番茄切块
3. 热锅下油，先把鸡蛋炒熟盛起
4. 炒番茄，加糖，再倒回鸡蛋炒匀`,
    ingredients: ['鸡蛋|3|piece', '番茄|2|piece', '盐|0.5|tsp', '糖|1|tsp'],
    steps: ['鸡蛋打散，加少许盐', '番茄切块', '热锅下油，先把鸡蛋炒熟盛起', '炒番茄，加糖，再倒回鸡蛋炒匀'] },
  { id: 'xhs', title: '可乐鸡翅', text: `🔥零失败❗️可乐鸡翅 | 巨下饭
#美食教程[话题]# #家常菜[话题]#
姐妹们！这个真的太好吃了，一定要试试～
🥘食材：鸡翅10个、可乐1罐、姜3片、生抽2勺、老抽1勺、料酒1勺
👩‍🍳做法：
1️⃣鸡翅洗净，两面划刀，冷水下锅，加姜片料酒焯水
2️⃣捞出沥干，锅里放少许油，煎至两面金黄
3️⃣倒入可乐、生抽、老抽，没过鸡翅，大火煮开转小火炖15分钟
4️⃣大火收汁，撒上白芝麻即可
#可乐鸡翅[话题]# #下饭菜[话题]#`,
    ingredients: ['鸡翅|10|piece', '可乐（罐）|1|', '姜|3|slice', '生抽|2|tbsp', '老抽|1|tbsp', '料酒|1|tbsp'],
    steps: ['鸡翅洗净，两面划刀，冷水下锅，加姜片料酒焯水', '捞出沥干，锅里放少许油，煎至两面金黄', '倒入可乐、生抽、老抽，没过鸡翅，大火煮开转小火炖15分钟', '大火收汁，撒上白芝麻即可'] },
  { id: 'xhs-sauce', title: '蒜蓉粉丝虾', text: `蒜蓉粉丝虾🦐在家也能做出饭店味道
📝准备：大虾12只、粉丝1把、蒜2头、小米辣3个
📝料汁：生抽2勺、蚝油1勺、糖半勺、清水3勺
✅步骤
1、粉丝提前用温水泡软，铺在盘底
2、大虾开背去虾线，摆在粉丝上
3、热油爆香蒜末和小米辣，倒入料汁煮开
4、把蒜蓉汁淋在虾上，水开后上锅蒸6分钟
💡小贴士：蒸太久虾会老哦`,
    ingredients: ['大虾|12|piece', '粉丝（把）|1|', '蒜（头）|2|', '小米辣|3|piece', '生抽|2|tbsp', '蚝油|1|tbsp', '糖|0.5|tbsp', '清水|3|tbsp'],
    steps: ['粉丝提前用温水泡软，铺在盘底', '大虾开背去虾线，摆在粉丝上', '热油爆香蒜末和小米辣，倒入料汁煮开', '把蒜蓉汁淋在虾上，水开后上锅蒸6分钟'], notes: '蒸太久虾会老哦' },
  { id: 'no-headings-en', title: 'Easy pancakes', text: `Easy pancakes
200g flour
2 eggs
300ml milk
pinch of salt
Whisk everything together until smooth. Rest for 30 mins.
Fry in a little butter, 1 minute each side.`,
    ingredients: ['flour|200|g', 'eggs|2|', 'milk|300|ml', 'pinch of salt||'],
    steps: ['Whisk everything together until smooth. Rest for 30 mins.', 'Fry in a little butter, 1 minute each side.'] },
  { id: 'no-headings-zh', title: '蒸水蛋', text: `蒸水蛋
鸡蛋2个
温水200ml
盐少许
鸡蛋打散加盐，慢慢倒入温水搅匀
过筛，盖上保鲜膜
水开后中火蒸8分钟，淋上生抽和麻油`,
    ingredients: ['鸡蛋|2|piece', '温水|200|ml', '盐||to taste'],
    steps: ['鸡蛋打散加盐，慢慢倒入温水搅匀', '过筛，盖上保鲜膜', '水开后中火蒸8分钟，淋上生抽和麻油'] },
  { id: 'no-amounts', title: '麻婆豆腐', text: `麻婆豆腐
材料：豆腐、猪肉碎、豆瓣酱、花椒粉、蒜、葱
做法：
豆腐切块焯水
爆香蒜和豆瓣酱，放猪肉碎炒散
加水煮开，放豆腐煮5分钟
勾芡，撒花椒粉和葱花`,
    ingredients: ['豆腐||', '猪肉碎||', '豆瓣酱||', '花椒粉||', '蒜||', '葱||'],
    steps: ['豆腐切块焯水', '爆香蒜和豆瓣酱，放猪肉碎炒散', '加水煮开，放豆腐煮5分钟', '勾芡，撒花椒粉和葱花'] },
  { id: 'photo-en', title: 'Banana Bread', servings: 8, prep: 15, cook: 60, text: `Banana Bread
Serves 8 • Prep 15 mins • Cook 1 hour
Ingredients
3 ripe bananas, mashed
75 g butter, melted
150 g caster sugar
1 large egg, beaten
1 tsp vanilla extract
190 g plain flour
1 tsp bicarbonate of soda
pinch of salt
Method
1 Preheat the oven to 180°C and grease a 900 g
loaf tin. Mash the bananas with a fork until
completely smooth, then stir in the melted butter.
2 Mix in the sugar, egg and vanilla. Sprinkle the
bicarbonate of soda and salt over the mixture and
stir in. Add the flour and mix until combined.
3 Pour into the tin and bake for 50–60 mins. Cool
completely on a rack.`,
    ingredients: ['ripe bananas, mashed|3|', 'butter, melted|75|g', 'caster sugar|150|g', 'large egg, beaten|1|', 'vanilla extract|1|tsp', 'plain flour|190|g', 'bicarbonate of soda|1|tsp', 'pinch of salt||'],
    steps: ['Preheat the oven to 180°C and grease a 900 g loaf tin. Mash the bananas with a fork until completely smooth, then stir in the melted butter.', 'Mix in the sugar, egg and vanilla. Sprinkle the bicarbonate of soda and salt over the mixture and stir in. Add the flour and mix until combined.', 'Pour into the tin and bake for 50–60 mins. Cool completely on a rack.'] },
  { id: 'photo-zh', title: '番茄炒蛋', text: `番茄炒蛋
材料
鸡蛋……3个
番茄……2个（约300克）
葱花……少许
调味料
盐……1/2茶匙
糖……1茶匙
做法
1 鸡蛋打散，加入少许盐搅拌均匀备
用。番茄洗净切块。
2 锅内放油烧热，倒入蛋液炒至凝固，盛
出备用。
3 另起油锅，放入番茄炒出汁，加入盐、糖
调味，再倒入鸡蛋翻炒均匀即可。`,
    ingredients: ['鸡蛋|3|piece', '番茄（约300克）|2|piece', '葱花||to taste', '盐|0.5|tsp', '糖|1|tsp'],
    steps: ['鸡蛋打散，加入少许盐搅拌均匀备用。番茄洗净切块。', '锅内放油烧热，倒入蛋液炒至凝固，盛出备用。', '另起油锅，放入番茄炒出汁，加入盐、糖调味，再倒入鸡蛋翻炒均匀即可。'] },
  { id: 'photo-para', title: 'Lentil Soup', servings: 4, text: `Lentil Soup
SERVES 4
2 tbsp olive oil
1 onion, chopped
2 carrots, diced
200 g red lentils
1 litre vegetable stock
Heat the oil in a large pan and cook the onion and
carrots gently for 10 minutes until soft.
Add the lentils and stock, bring to the boil, then
simmer for 20 minutes until the lentils are tender.
Blend until smooth and season to taste. Serve with
crusty bread.`,
    ingredients: ['olive oil|2|tbsp', 'onion, chopped|1|', 'carrots, diced|2|', 'red lentils|200|g', 'vegetable stock|1|l'],
    steps: ['Heat the oil in a large pan and cook the onion and carrots gently for 10 minutes until soft.', 'Add the lentils and stock, bring to the boil, then simmer for 20 minutes until the lentils are tender.', 'Blend until smooth and season to taste. Serve with crusty bread.'] },
  { id: 'chatgpt-md', title: 'One-Pan Lemon Chicken', servings: 4, prep: 10, cook: 35, text: `# One-Pan Lemon Chicken

**Serves:** 4
**Prep time:** 10 minutes
**Cook time:** 35 minutes

## Ingredients

- **8** chicken thighs, bone-in
- 2 tbsp olive oil
- 1 lemon, sliced
- 4 cloves garlic, minced
- 1 tsp dried oregano
- Salt and black pepper, to taste

## Instructions

1. **Preheat the oven** to 200°C (400°F).
2. **Season the chicken** with salt, pepper and oregano.
3. Heat the oil in an oven-safe pan and brown the chicken, skin-side down, for 5 minutes.
4. Add the garlic and lemon, then roast for 30 minutes until cooked through.

### Tips
- Swap the oregano for thyme if you like.
- Leftovers keep for 3 days.

Would you like a side dish to go with this?`,
    ingredients: ['chicken thighs, bone-in|8|', 'olive oil|2|tbsp', 'lemon, sliced|1|', 'garlic, minced|4|clove', 'dried oregano|1|tsp', 'Salt and black pepper, to taste||'],
    steps: ['Preheat the oven to 200°C (400°F).', 'Season the chicken with salt, pepper and oregano.', 'Heat the oil in an oven-safe pan and brown the chicken, skin-side down, for 5 minutes.', 'Add the garlic and lemon, then roast for 30 minutes until cooked through.'], notes: 'Swap the oregano for thyme if you like.\nLeftovers keep for 3 days.' },
  { id: 'chatgpt-zh', title: '家常红烧肉', servings: 4, text: `当然可以！下面是一份**家常红烧肉**的做法：

## 家常红烧肉（4人份）

### 食材
**主料：**
- 五花肉 500克
- 冰糖 30克

**调料：**
- 生抽 2汤匙
- 老抽 1汤匙
- 料酒 2汤匙
- 八角 2颗
- 姜 4片

### 做法
1. **焯水**：五花肉切成3厘米的方块，冷水下锅，加料酒煮开，撇去浮沫，捞出。
2. **炒糖色**：小火把冰糖炒至焦糖色。
3. **炖煮**：放入五花肉翻炒，加生抽、老抽、八角、姜和热水，小火炖60分钟。
4. **收汁**：大火收汁即可。

### 小贴士
- 用热水炖，肉不会柴。`,
    ingredients: ['五花肉|500|g', '冰糖|30|g', '生抽|2|tbsp', '老抽|1|tbsp', '料酒|2|tbsp', '八角|2|piece', '姜|4|slice'],
    steps: ['焯水：五花肉切成3厘米的方块，冷水下锅，加料酒煮开，撇去浮沫，捞出。', '炒糖色：小火把冰糖炒至焦糖色。', '炖煮：放入五花肉翻炒，加生抽、老抽、八角、姜和热水，小火炖60分钟。', '收汁：大火收汁即可。'], notes: '用热水炖，肉不会柴。' },
  { id: 'md-table', title: '凉拌黄瓜', text: `### 凉拌黄瓜

| 食材 | 用量 |
|------|------|
| 黄瓜 | 2根 |
| 蒜 | 3瓣 |
| 生抽 | 1汤匙 |
| 香醋 | 1汤匙 |

**步骤：**
1. 黄瓜拍碎切段，加盐腌10分钟，倒掉水分。
2. 加入蒜末、生抽、香醋拌匀即可。`,
    ingredients: ['黄瓜|2|piece', '蒜|3|clove', '生抽|1|tbsp', '香醋|1|tbsp'],
    steps: ['黄瓜拍碎切段，加盐腌10分钟，倒掉水分。', '加入蒜末、生抽、香醋拌匀即可。'] },
  { id: 'malay', title: 'Ayam Masak Merah', servings: 5, text: `Ayam Masak Merah
Untuk 5 orang

Bahan-bahan:
1 ekor ayam, potong 12
4 sudu besar cili kisar
2 biji bawang besar
1 sudu teh garam
Gula secukup rasa

Cara memasak:
1. Goreng ayam separuh masak, ketepikan.
2. Tumis cili kisar dan bawang hingga pecah minyak.
3. Masukkan ayam, garam dan gula. Gaul rata dan masak 10 minit.

Selamat mencuba!`,
    ingredients: ['ayam, potong 12|1|piece', 'cili kisar|4|tbsp', 'bawang besar|2|piece', 'garam|1|tsp', 'Gula||to taste'],
    steps: ['Goreng ayam separuh masak, ketepikan.', 'Tumis cili kisar dan bawang hingga pecah minyak.', 'Masukkan ayam, garam dan gula. Gaul rata dan masak 10 minit.'] },
  { id: 'wa-many', title: 'Ginger tea', text: `[12/28/26, 9:14:02 AM] Mum: Ginger tea
[12/28/26, 9:14:30 AM] Mum: 50g ginger, sliced
1 litre water
2 tbsp honey
[12/28/26, 9:15:11 AM] Mum: Boil the ginger in the water for 20 mins, then strain and stir in the honey`,
    ingredients: ['ginger, sliced|50|g', 'water|1|l', 'honey|2|tbsp'],
    steps: ['Boil the ginger in the water for 20 mins, then strain and stir in the honey'] },
  { id: 'wa-greeting', title: 'Butter chicken', text: `Hi dear, here’s the recipe you asked for 😘

Butter chicken

500g chicken thigh
200g yoghurt
2 tbsp garam masala
400g chopped tomatoes
100ml cream

Marinate the chicken in the yoghurt and half the garam masala overnight.
Fry the chicken till browned, add the tomatoes and the rest of the garam masala and simmer 20 mins.
Stir in the cream. Serve with rice!`,
    ingredients: ['chicken thigh|500|g', 'yoghurt|200|g', 'garam masala|2|tbsp', 'chopped tomatoes|400|g', 'cream|100|ml'],
    steps: ['Marinate the chicken in the yoghurt and half the garam masala overnight.', 'Fry the chicken till browned, add the tomatoes and the rest of the garam masala and simmer 20 mins.', 'Stir in the cream. Serve with rice!'] },
  { id: 'one-line', title: '姜葱炒蟹', text: `姜葱炒蟹：蟹2只，姜10片，葱3根，蚝油1汤匙，料酒1汤匙。蟹斩件，拍上生粉炸一下。爆香姜葱，放蟹、蚝油和料酒，加盖焖3分钟即可。`,
    ingredients: ['蟹|2|piece', '姜|10|slice', '葱|3|piece', '蚝油|1|tbsp', '料酒|1|tbsp'],
    steps: ['蟹斩件，拍上生粉炸一下。', '爆香姜葱，放蟹、蚝油和料酒，加盖焖3分钟即可。'] },
  { id: 'one-line-spaces', title: '酸辣土豆丝', text: `酸辣土豆丝
土豆2个 干辣椒5个 蒜3瓣 醋2勺 盐适量
土豆切丝泡水，沥干
热油爆香蒜和干辣椒，下土豆丝大火翻炒
加醋和盐，炒匀出锅`,
    ingredients: ['土豆|2|piece', '干辣椒|5|piece', '蒜|3|clove', '醋|2|tbsp', '盐||to taste'],
    steps: ['土豆切丝泡水，沥干', '热油爆香蒜和干辣椒，下土豆丝大火翻炒', '加醋和盐，炒匀出锅'] },
  { id: 'spaces-heading', title: '紫菜蛋花汤', text: `【紫菜蛋花汤】
用料： 紫菜10克 鸡蛋1个 虾皮5克 盐少许 香油几滴
步骤： 1.水烧开，放入紫菜和虾皮。 2.鸡蛋打散，慢慢淋入。 3.加盐和香油出锅。`,
    ingredients: ['紫菜|10|g', '鸡蛋|1|piece', '虾皮|5|g', '盐||to taste', '香油几滴||'],
    steps: ['水烧开，放入紫菜和虾皮。', '鸡蛋打散，慢慢淋入。', '加盐和香油出锅。'] },
  { id: 'youtube', title: 'Perfect Fried Rice', source: 'https://www.youtube.com/watch?v=abc123xyz', text: `Perfect Fried Rice | Better Than Takeout!

Full video: https://www.youtube.com/watch?v=abc123xyz

INGREDIENTS:
- 3 cups cooked rice (day old)
- 2 eggs
- 1/2 cup frozen peas
- 2 tbsp soy sauce
- 1 tbsp sesame oil

DIRECTIONS:
- Scramble the eggs in a hot wok and set aside
- Fry the rice with the peas for 3-4 minutes
- Add the soy sauce, sesame oil and eggs, toss and serve

TIMESTAMPS
0:00 Intro
1:12 Rice
4:30 Taste test

Follow me on Instagram: https://instagram.com/someone
#friedrice #easyrecipes`,
    ingredients: ['cooked rice (day old)|3|cup', 'eggs|2|', 'frozen peas|0.5|cup', 'soy sauce|2|tbsp', 'sesame oil|1|tbsp'],
    steps: ['Scramble the eggs in a hot wok and set aside', 'Fry the rice with the peas for 3-4 minutes', 'Add the soy sauce, sesame oil and eggs, toss and serve'] },
  { id: 'parts', title: '芝士蛋糕（6寸）', text: `芝士蛋糕（6寸）

饼底：
消化饼干 100g
黄油 50g（融化）

蛋糕糊：
奶油奶酪 250g
细砂糖 60g
鸡蛋 2个
淡奶油 100ml

做法：
饼底
1. 饼干压碎，加黄油拌匀，铺在模具底部压实，冷藏30分钟。
蛋糕糊
2. 奶油奶酪加糖打至顺滑，分次加入鸡蛋。
3. 加入淡奶油拌匀，倒入模具。
4. 水浴法160度烤60分钟，冷藏过夜。`,
    ingredients: ['消化饼干|100|g', '黄油（融化）|50|g', '奶油奶酪|250|g', '细砂糖|60|g', '鸡蛋|2|piece', '淡奶油|100|ml'],
    steps: ['饼干压碎，加黄油拌匀，铺在模具底部压实，冷藏30分钟。', '奶油奶酪加糖打至顺滑，分次加入鸡蛋。', '加入淡奶油拌匀，倒入模具。', '水浴法160度烤60分钟，冷藏过夜。'] },
  { id: 'xiachufang', title: '葱油拌面', servings: 2, text: `葱油拌面的做法
用料（2人份）
面条
200克
小葱
100克
生抽
3汤匙
糖
1汤匙
步骤 1
小葱洗净晾干，切成长段。
步骤 2
锅里多放些油，小火把葱段慢慢熬到焦黄，约15分钟。
步骤 3
加入生抽和糖，煮到冒泡关火。
步骤 4
面条煮熟捞出，淋上葱油拌匀。`,
    ingredients: ['面条|200|g', '小葱|100|g', '生抽|3|tbsp', '糖|1|tbsp'],
    steps: ['小葱洗净晾干，切成长段。', '锅里多放些油，小火把葱段慢慢熬到焦黄，约15分钟。', '加入生抽和糖，煮到冒泡关火。', '面条煮熟捞出，淋上葱油拌匀。'] },
  { id: 'columns', title: '糖醋排骨', text: `糖醋排骨
材料
排骨
冰糖
香醋
生抽
500克
40克
3汤匙
2汤匙
做法
1 排骨焯水，沥干。
2 小火炒糖色，放排骨翻炒上色。
3 加香醋、生抽和热水，焖40分钟，收汁。`,
    ingredients: ['排骨|500|g', '冰糖|40|g', '香醋|3|tbsp', '生抽|2|tbsp'],
    steps: ['排骨焯水，沥干。', '小火炒糖色，放排骨翻炒上色。', '加香醋、生抽和热水，焖40分钟，收汁。'] },
  { id: 'steps-only', title: '煎三文鱼', text: `煎三文鱼
1. 三文鱼擦干，两面抹盐和黑胡椒，静置10分钟。
2. 平底锅烧热放油，鱼皮朝下中火煎4分钟。
3. 翻面再煎2分钟，挤上柠檬汁。`,
    ingredients: [], steps: ['三文鱼擦干，两面抹盐和黑胡椒，静置10分钟。', '平底锅烧热放油，鱼皮朝下中火煎4分钟。', '翻面再煎2分钟，挤上柠檬汁。'] },
  { id: 'ingredients-only', title: 'Taco seasoning', text: `Taco seasoning
1 tbsp chili powder
1 tsp cumin
1/2 tsp paprika
1/4 tsp garlic powder
1/2 tsp salt`,
    ingredients: ['chili powder|1|tbsp', 'cumin|1|tsp', 'paprika|0.5|tsp', 'garlic powder|0.25|tsp', 'salt|0.5|tsp'], steps: [] },
  { id: 'trad', title: '三杯雞', servings: 3, text: `三杯雞（3人份）
【食材】
雞腿肉 600公克
薑片 10片
大蒜 8瓣
九層塔 1大把
米酒 100毫升
醬油 80毫升
麻油 50毫升
【作法】
1.雞腿肉切塊，汆燙後瀝乾。
2.麻油爆香薑片與大蒜。
3.放入雞肉炒至上色，加入米酒與醬油，小火燉煮20分鐘。
4.起鍋前加入九層塔拌炒即可。
【小撇步】
九層塔最後放才會香。`,
    ingredients: ['雞腿肉|600|g', '薑片|10|slice', '大蒜|8|clove', '九層塔（大把）|1|', '米酒|100|ml', '醬油|80|ml', '麻油|50|ml'],
    steps: ['雞腿肉切塊，汆燙後瀝乾。', '麻油爆香薑片與大蒜。', '放入雞肉炒至上色，加入米酒與醬油，小火燉煮20分鐘。', '起鍋前加入九層塔拌炒即可。'], notes: '九層塔最後放才會香。' },
  { id: 'bullets', title: 'Guacamole', text: `Guacamole
Ingredients
• 3 avocados
• 1 lime, juiced
• 1/2 red onion, finely chopped
• 1 handful coriander
• Salt
Directions
• Mash the avocados with the lime juice.
• Stir in the onion and coriander.
• Season with salt.`,
    ingredients: ['avocados|3|', 'lime, juiced|1|', 'red onion, finely chopped|0.5|', 'handful coriander|1|', 'Salt||'],
    steps: ['Mash the avocados with the lime juice.', 'Stir in the onion and coriander.', 'Season with salt.'] },
  { id: 'zh-paragraph-steps', title: '皮蛋瘦肉粥', text: `皮蛋瘦肉粥
食材：大米100克，皮蛋2个，瘦肉150克，姜丝少许，盐适量
制作步骤：
大米洗净，加几滴油腌20分钟。

水烧开后下米，大火煮开转小火煮40分钟，中间搅拌几次防止粘锅。

瘦肉切丝，加盐和生粉腌10分钟，放入粥里煮3分钟。

最后放皮蛋和姜丝，煮2分钟，加盐调味。`,
    ingredients: ['大米|100|g', '皮蛋|2|piece', '瘦肉|150|g', '姜丝||to taste', '盐||to taste'],
    steps: ['大米洗净，加几滴油腌20分钟。', '水烧开后下米，大火煮开转小火煮40分钟，中间搅拌几次防止粘锅。', '瘦肉切丝，加盐和生粉腌10分钟，放入粥里煮3分钟。', '最后放皮蛋和姜丝，煮2分钟，加盐调味。'] },
  { id: 'en-step-words', title: 'Garlic Butter Prawns', text: `Garlic Butter Prawns

What you need:
400g raw prawns, peeled
60g butter
4 garlic cloves, crushed
Juice of 1 lemon

How to make it:
Step 1: Melt the butter in a large frying pan over medium heat.
Step 2: Add the garlic and cook for 1 minute until fragrant.
Step 3: Add the prawns and cook for 2-3 minutes until pink. Squeeze over the lemon.`,
    ingredients: ['raw prawns, peeled|400|g', 'butter|60|g', 'garlic cloves, crushed|4|', 'Juice of 1 lemon||'],
    steps: ['Melt the butter in a large frying pan over medium heat.', 'Add the garlic and cook for 1 minute until fragrant.', 'Add the prawns and cook for 2-3 minutes until pink. Squeeze over the lemon.'] },
  { id: 'method-first-words', title: 'Overnight oats', text: `Overnight oats: 50g oats, 150ml milk, 2 tbsp yoghurt, 1 tsp honey. Mix it all in a jar and leave in the fridge overnight. Top with berries.`,
    ingredients: ['oats|50|g', 'milk|150|ml', 'yoghurt|2|tbsp', 'honey|1|tsp'],
    steps: ['Mix it all in a jar and leave in the fridge overnight.', 'Top with berries.'] },
  { id: 'source-link', title: '香煎豆腐', source: 'https://example.com/recipes/tofu', text: `香煎豆腐
https://example.com/recipes/tofu

材料
老豆腐 1块
盐 1/4茶匙
油 2汤匙

做法
豆腐切厚片，擦干水分，抹上盐。
热锅放油，中火煎到两面金黄。`,
    ingredients: ['老豆腐（块）|1|', '盐|0.25|tsp', '油|2|tbsp'],
    steps: ['豆腐切厚片，擦干水分，抹上盐。', '热锅放油，中火煎到两面金黄。'] },
  { id: 'mum-chat', title: '苦瓜炒蛋', text: `苦瓜炒蛋
苦瓜一条 切薄片 用盐抓一下 洗掉
鸡蛋三个打散
先炒苦瓜 炒软了倒蛋液
蛋熟了就可以了 不用放太多盐`,
    ingredients: [],
    steps: ['苦瓜一条 切薄片 用盐抓一下 洗掉', '鸡蛋三个打散', '先炒苦瓜 炒软了倒蛋液', '蛋熟了就可以了 不用放太多盐'] },
  { id: 'abc-soup', title: '妈妈的ABC汤', text: `妈妈的ABC汤

材料:
鸡骨 500g
马铃薯 2粒
红萝卜 1条
番茄 2粒
大葱 1粒
白胡椒粒 1小匙
盐 适量

做法:
1) 鸡骨川烫洗净。
2) 全部材料放入锅里，加水2公升，大火煮滚转小火煲1小时。
3) 加盐调味即可享用😋😋😋`,
    ingredients: ['鸡骨|500|g', '马铃薯|2|piece', '红萝卜|1|piece', '番茄|2|piece', '大葱|1|piece', '白胡椒粒|1|tsp', '盐||to taste'],
    steps: ['鸡骨川烫洗净。', '全部材料放入锅里，加水2公升，大火煮滚转小火煲1小时。', '加盐调味即可享用'] },
  { id: 'fb-chiffon', title: '班兰戚风', text: `【班兰戚风】
蛋黄糊
蛋黄 5个
糖 20g
油 40g
班兰汁 50g
低粉 80g

蛋白霜
蛋白 5个
糖 60g

1。蛋黄加糖搅拌均匀，加入油和班兰汁拌匀。
2。筛入低粉，拌至没有颗粒。
3。蛋白打至起泡，分三次加糖，打至硬性发泡。
4。蛋白霜分三次拌入蛋黄糊，倒入模具，150度烤50分钟。
5。出炉后马上倒扣，凉透才脱模。`,
    ingredients: ['蛋黄|5|piece', '糖|20|g', '油|40|g', '班兰汁|50|g', '低粉|80|g', '蛋白|5|piece', '糖|60|g'],
    steps: ['蛋黄加糖搅拌均匀，加入油和班兰汁拌匀。', '筛入低粉，拌至没有颗粒。', '蛋白打至起泡，分三次加糖，打至硬性发泡。', '蛋白霜分三次拌入蛋黄糊，倒入模具，150度烤50分钟。', '出炉后马上倒扣，凉透才脱模。'] },
  { id: 'sambal', title: 'Sambal Ikan Bilis', text: `Sambal Ikan Bilis

Ingredients A (blend)
10 shallots
5 cloves garlic
20 dried chillies, soaked

Ingredients B
100g ikan bilis
1 big onion, sliced
2 tbsp tamarind juice
Sugar & salt to taste

Method
Fry ikan bilis till crispy. Remove.
Sauté blended ingredients till oil separates.
Add onion, tamarind juice, sugar & salt.
Add ikan bilis & mix well.`,
    ingredients: ['shallots|10|', 'garlic|5|clove', 'dried chillies, soaked|20|', 'ikan bilis|100|g', 'big onion, sliced|1|', 'tamarind juice|2|tbsp', 'Sugar & salt to taste||'],
    steps: ['Fry ikan bilis till crispy. Remove.', 'Sauté blended ingredients till oil separates.', 'Add onion, tamarind juice, sugar & salt.', 'Add ikan bilis & mix well.'] },
  { id: 'airfryer', title: '气炸锅烧肉', text: `气炸锅烧肉🐷 皮脆肉嫩！

五花肉一条（约600克）
五香粉1茶匙
盐1茶匙
白醋少许

①五花肉冲洗干净，放入滚水煮10分钟
②捞起擦干，猪皮用叉子戳满小孔
③肉的部分抹上五香粉和盐，猪皮抹白醋
④放冰箱风干一晚
⑤气炸锅180度30分钟，再200度15分钟`,
    ingredients: ['五花肉（约600克）|1|piece', '五香粉|1|tsp', '盐|1|tsp', '白醋||to taste'],
    steps: ['五花肉冲洗干净，放入滚水煮10分钟', '捞起擦干，猪皮用叉子戳满小孔', '肉的部分抹上五香粉和盐，猪皮抹白醋', '放冰箱风干一晚', '气炸锅180度30分钟，再200度15分钟'] },
  { id: 'fingers', title: '低卡鸡胸肉', text: `低卡鸡胸肉🐔减脂必备

👉🏻 鸡胸肉 1块
👉🏻 蛋白 1粒
👉🏻 黑胡椒 半茶匙
👉🏻 盐 少许

✅ 鸡胸肉切片，加入蛋白、黑胡椒和盐腌半小时
✅ 不粘锅刷薄薄一层油
✅ 小火煎至两面金黄就可以啦`,
    ingredients: ['鸡胸肉（块）|1|', '蛋白|1|piece', '黑胡椒|0.5|tsp', '盐||to taste'],
    steps: ['鸡胸肉切片，加入蛋白、黑胡椒和盐腌半小时', '不粘锅刷薄薄一层油', '小火煎至两面金黄就可以啦'] },
  { id: 'notes-between', title: 'Chocolate chip cookies', servings: 24, notes: 'Use cold butter if your kitchen is hot.\nThe dough keeps for a week in the fridge.', text: `Chocolate chip cookies
Makes 24

Ingredients
225g butter, softened
150g brown sugar
100g white sugar
2 eggs
300g flour
1 tsp baking soda
300g chocolate chips

Notes
Use cold butter if your kitchen is hot.
The dough keeps for a week in the fridge.

Method
1. Cream the butter and both sugars.
2. Beat in the eggs.
3. Fold in the flour and baking soda, then the chocolate chips.
4. Bake at 180C for 10-12 mins.`,
    ingredients: ['butter, softened|225|g', 'brown sugar|150|g', 'white sugar|100|g', 'eggs|2|', 'flour|300|g', 'baking soda|1|tsp', 'chocolate chips|300|g'],
    steps: ['Cream the butter and both sugars.', 'Beat in the eggs.', 'Fold in the flour and baking soda, then the chocolate chips.', 'Bake at 180C for 10-12 mins.'] },
  { id: 'first-step-words', title: '蒜香排骨', text: `蒜香排骨
排骨一斤，蒜头一整颗，生抽两勺，生粉一勺，盐半茶匙
第一步：排骨洗净泡出血水，沥干
第二步：蒜头剁碎，和生抽、盐、生粉一起腌排骨两小时
第三步：油温六成热下锅炸5分钟，捞出再复炸一次`,
    ingredients: ['排骨（斤）|1|', '蒜头|1|piece', '生抽|2|tbsp', '生粉|1|tbsp', '盐|0.5|tsp'],
    steps: ['排骨洗净泡出血水，沥干', '蒜头剁碎，和生抽、盐、生粉一起腌排骨两小时', '油温六成热下锅炸5分钟，捞出再复炸一次'] },
  { id: 'colon-amounts', title: 'Fluffy waffles', prep: 10, servings: 6, text: `Fluffy waffles
Yield: 6 servings
Prep Time: 10 min

Flour: 2 cups
Sugar: 2 tbsp
Baking powder: 1 tbsp
Milk: 1 3/4 cups
Eggs: 2
Melted butter: 1/2 cup

Mix the dry ingredients in one bowl and the wet ingredients in another.
Combine them without overmixing.
Cook in a hot waffle iron until golden.`,
    ingredients: ['Flour|2|cup', 'Sugar|2|tbsp', 'Baking powder|1|tbsp', 'Milk|1.75|cup', 'Eggs|2|', 'Melted butter|0.5|cup'],
    steps: ['Mix the dry ingredients in one bowl and the wet ingredients in another.', 'Combine them without overmixing.', 'Cook in a hot waffle iron until golden.'] },
  { id: 'dashes', title: 'Spaghetti aglio e olio', text: `*Spaghetti aglio e olio*
_for 2_

- spaghetti – 200 g
- garlic – 6 cloves
- olive oil – 80 ml
- chilli flakes – 1 tsp
- parsley – a handful

Boil the pasta. Meanwhile slice the garlic and cook it gently in the oil with the chilli.
Toss the pasta in the oil with a splash of its water. Finish with the parsley.`,
    servings: 2,
    ingredients: ['spaghetti|200|g', 'garlic|6|clove', 'olive oil|80|ml', 'chilli flakes|1|tsp', 'parsley – a handful||'],
    steps: ['Boil the pasta. Meanwhile slice the garlic and cook it gently in the oil with the chilli.', 'Toss the pasta in the oil with a splash of its water. Finish with the parsley.'] },
  { id: 'dictated', title: '', text: `把鸡胸肉切丁加盐胡椒粉生粉腌15分钟然后热锅下油炒到变色加入青椒再炒两分钟就好了`,
    ingredients: [], steps: ['把鸡胸肉切丁加盐胡椒粉生粉腌15分钟然后热锅下油炒到变色加入青椒再炒两分钟就好了'] },
  { id: 'nested', title: 'Chicken stir-fry', servings: 2, text: `# Chicken stir-fry 🍗

Serves 2

## 🛒 Ingredients
**For the sauce**
- 2 tbsp soy sauce
- 1 tbsp oyster sauce
- 1 tsp cornflour

**For the stir-fry**
- 300 g chicken breast, sliced
- 1 bell pepper, sliced
- 2 cloves garlic, minced

## 👩‍🍳 Instructions
1. **Make the sauce**
   - Whisk the sauce ingredients together.
2. **Cook the chicken**
   - Heat 1 tbsp oil in a wok over high heat.
   - Stir-fry the chicken for 4 minutes.
3. **Finish**
   - Add the pepper and garlic, cook 2 minutes.
   - Pour in the sauce and toss.

**Enjoy!** 🎉 Let me know if you'd like a vegetarian version.`,
    ingredients: ['soy sauce|2|tbsp', 'oyster sauce|1|tbsp', 'cornflour|1|tsp', 'chicken breast, sliced|300|g', 'bell pepper, sliced|1|', 'garlic, minced|2|clove'],
    steps: ['Make the sauce: Whisk the sauce ingredients together.', 'Cook the chicken: Heat 1 tbsp oil in a wok over high heat. Stir-fry the chicken for 4 minutes.', 'Finish: Add the pepper and garlic, cook 2 minutes. Pour in the sauce and toss.'] },
  { id: 'excel', title: '南瓜饼', text: `南瓜饼
南瓜\t300克
糯米粉\t250克
白糖\t40克
豆沙\t200克
面包糠\t适量

1.南瓜去皮切块，蒸熟压成泥。
2.趁热加糖和糯米粉揉成团。
3.分成小剂子，包入豆沙，压扁，裹上面包糠。
4.小火炸至两面金黄。`,
    ingredients: ['南瓜|300|g', '糯米粉|250|g', '白糖|40|g', '豆沙|200|g', '面包糠||to taste'],
    steps: ['南瓜去皮切块，蒸熟压成泥。', '趁热加糖和糯米粉揉成团。', '分成小剂子，包入豆沙，压扁，裹上面包糠。', '小火炸至两面金黄。'] },
  { id: 'photo-book-zh', title: '豉汁蒸排骨', servings: 4, text: `豉汁蒸排骨
份量：4人份
材料：
排骨 400克
豆豉 1汤匙
蒜蓉 1汤匙
红辣椒 1条
调味料：
生抽 1汤匙
糖 1茶匙
生粉 1汤匙
麻油 少许
做法：
1. 排骨斩件，洗净后用清水浸泡20分
钟，沥干水分。
2. 豆豉洗净剁碎，与蒜蓉拌匀，下油锅
爆香，盛起待凉。
3. 排骨加入豆豉蒜蓉和调味料拌匀，腌
30分钟。
4. 水滚后放入排骨，大火蒸15分钟，撒上
红辣椒粒即成。
贴士：排骨先浸水可去除血水和腥味。`,
    notes: '排骨先浸水可去除血水和腥味。',
    ingredients: ['排骨|400|g', '豆豉|1|tbsp', '蒜蓉|1|tbsp', '红辣椒|1|piece', '生抽|1|tbsp', '糖|1|tsp', '生粉|1|tbsp', '麻油||to taste'],
    steps: ['排骨斩件，洗净后用清水浸泡20分钟，沥干水分。', '豆豉洗净剁碎，与蒜蓉拌匀，下油锅爆香，盛起待凉。', '排骨加入豆豉蒜蓉和调味料拌匀，腌30分钟。', '水滚后放入排骨，大火蒸15分钟，撒上红辣椒粒即成。'] },
  { id: 'photo-book-en', title: 'Beef Rendang', servings: 6, cook: 180, text: `Beef Rendang
SERVES 6 | COOKING TIME 3 HOURS
1 kg beef chuck, cut into
chunks
400 ml coconut milk
2 stalks lemongrass, bruised
5 kaffir lime leaves
2 tbsp tamarind paste
50 g toasted coconut
(kerisik)
Salt and sugar, to taste
SPICE PASTE
10 shallots
4 cloves garlic
15 dried chillies, soaked
1 Blend the spice paste ingredients until
smooth. Fry in a little oil until fragrant.
2 Add the beef, coconut milk, lemongrass
and lime leaves. Bring to a boil, then
simmer over low heat for 2 hours.
3 Stir in the tamarind and toasted coconut.
Season with salt and sugar and cook until
dry and dark, about 1 hour more.`,
    ingredients: ['beef chuck, cut into chunks|1|kg', 'coconut milk|400|ml', 'stalks lemongrass, bruised|2|', 'kaffir lime leaves|5|', 'tamarind paste|2|tbsp', 'toasted coconut (kerisik)|50|g', 'Salt and sugar, to taste||', 'shallots|10|', 'garlic|4|clove', 'dried chillies, soaked|15|'],
    steps: ['Blend the spice paste ingredients until smooth. Fry in a little oil until fragrant.', 'Add the beef, coconut milk, lemongrass and lime leaves. Bring to a boil, then simmer over low heat for 2 hours.', 'Stir in the tamarind and toasted coconut. Season with salt and sugar and cook until dry and dark, about 1 hour more.'] },
  { id: 'wa-forward', title: '黑糖姜茶', text: `转发：
💕黑糖姜茶💕 女生必喝
老姜50克
黑糖80克
红枣10颗
水1000毫升

姜拍扁，红枣去核，跟水一起煮滚
转小火煮20分钟
最后加黑糖煮融就可以喝了

觉得有用就分享给更多人吧！`,
    ingredients: ['老姜|50|g', '黑糖|80|g', '红枣|10|piece', '水|1000|ml'],
    steps: ['姜拍扁，红枣去核，跟水一起煮滚', '转小火煮20分钟', '最后加黑糖煮融就可以喝了'] },
  { id: 'malay-wa', title: 'KEK BATIK', text: `*KEK BATIK* 😍

Bahan:
1 paket biskut marie
250g mentega
1 tin susu pekat
1 cawan milo
1/2 cawan serbuk koko
3 biji telur

Cara:
- Cairkan mentega atas api kecil
- Masukkan susu, milo, koko. Kacau rata
- Masukkan telur yang telah dipukul. Kacau sampai pekat
- Tutup api, masukkan biskut yang telah dipatahkan
- Masukkan dalam bekas & simpan dalam peti ais semalaman`,
    ingredients: ['paket biskut marie|1|', 'mentega|250|g', 'tin susu pekat|1|', 'milo|1|cup', 'serbuk koko|0.5|cup', 'telur|3|piece'],
    steps: ['Cairkan mentega atas api kecil', 'Masukkan susu, milo, koko. Kacau rata', 'Masukkan telur yang telah dipukul. Kacau sampai pekat', 'Tutup api, masukkan biskut yang telah dipatahkan', 'Masukkan dalam bekas & simpan dalam peti ais semalaman'] },
]
