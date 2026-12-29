// The foods most kitchens know, each with what else it's called, in English,
// Chinese (in simplified characters) and Malay. A line is one thing to have, and
// all its names are that very thing: bought by two of them, it's there once. So
// what's only alike has a line of its own, that says what will do for what:
//   fish/cod        a kind: it does for fish as such and fish for it, not for salmon
//   pork>rib        a kind that pork will do for, but that won't do for pork
//   stock~beef      another sort, as good as any other sort of stock
//   wasabi|mustard  a name for either
//   ginger+garlic   both of them in one
// As lastOf goes by the last word there is in a name, and the longest, a general
// word covers what's said of it (蛋: 土鸡蛋), and what only ends the same is to be
// listed for itself (皮蛋).
export const FOODS = `
egg: 鸡蛋, 蛋, 蛋液, 全蛋, 蛋清, 蛋白, 蛋黄, 鸡蛋液, 鸡蛋清, 鸡蛋黄, egg white, egg yolk, yolk, telur, telur ayam
egg replacer: egg substitute, flax egg, 代蛋粉
duck egg: 鸭蛋, telur itik
goose egg: 鹅蛋
salted egg: 咸蛋, 咸鸭蛋, 咸蛋黄, 咸鸭蛋黄, salted egg yolk, salted duck egg, telur masin
century egg: 皮蛋, 松花蛋, 变蛋, preserved egg
quail egg: 鹌鹑蛋, 鹑蛋, telur puyuh
chicken: 鸡, 鸡肉, 鸡块, 全鸡, 整鸡, 光鸡, whole chicken, chicken meat, chicken piece, ayam, daging ayam, isi ayam
chicken~roast: roast chicken, rotisserie chicken, 烤鸡, 烧鸡, 白切鸡, 卤鸡, ayam panggang
chicken/breast: chicken breast, chicken tender, chicken fillet, chicken tenderloin, chicken cutlet, 鸡胸, 鸡胸肉, 鸡脯, 鸡脯肉, 鸡柳, 鸡里脊, 鸡小胸, 鸡大胸, dada ayam, isi dada ayam
chicken/leg: chicken thigh, chicken leg, chicken drumstick, drumstick, chicken quarter, chicken maryland, 鸡腿, 鸡腿肉, 鸡全腿, 大鸡腿, 小鸡腿, 琵琶腿, 手枪腿, 鸡扒, peha ayam, paha ayam
chicken/minced: chicken mince, minced chicken, ground chicken, 鸡肉末, 鸡肉碎, 鸡肉馅, 鸡肉糜, 鸡绞肉, 鸡胸肉末, ayam kisar
chicken/silkie: silkie, silkie chicken, black chicken, 乌鸡, 乌骨鸡, 黑鸡
chicken>wing: chicken wing, wingette, drumette, 鸡翅, 鸡翅膀, 鸡翅根, 鸡翅中, 鸡翅尖, 鸡中翅, 鸡全翅, 翅中, 翅根, 翅尖, kepak ayam
chicken bone: chicken carcass, chicken frame, chicken back, 鸡架, 鸡骨架, 鸡骨, 鸡壳, tulang ayam
chicken feet: chicken foot, 鸡爪, 凤爪, 鸡脚, 鸡掌, kaki ayam
chicken cartilage: 鸡软骨, 鸡脆骨, 掌中宝
chicken skin: 鸡皮, kulit ayam
chicken nugget: nugget, 鸡米花, 炸鸡块, popcorn chicken
giblet: 鸡杂, 鸡内脏, 鸭杂, chicken giblet
giblet/liver: chicken liver, duck liver, 鸡肝, 鸭肝, 鹅肝, foie gras, hati ayam
giblet/gizzard: chicken gizzard, gizzard, 鸡胗, 鸡肫, 鸡珍, 鸭胗, 鸭肫, 胗, hempedal, hempedal ayam
giblet/heart: chicken heart, 鸡心
turkey: 火鸡, 火鸡肉, turkey breast, whole turkey, ayam belanda
turkey/minced: ground turkey, turkey mince, minced turkey
duck: 鸭, 鸭子, 鸭肉, 全鸭, itik, daging itik
duck/breast: duck breast, 鸭胸, 鸭胸肉
duck/leg: duck leg, duck confit, 鸭腿, 鸭腿肉
duck~roast: roast duck, 烤鸭, 烧鸭
duck wing: 鸭翅
duck neck: 鸭脖, 鸭脖子
duck feet: 鸭掌, 鸭爪, 鸭脚
duck tongue: 鸭舌
duck intestine: 鸭肠
duck blood: 鸭血
goose: 鹅, 鹅肉
pork: 猪肉, 瘦肉, 猪瘦肉, 肉片, 肉丝, 肉丁, 肉块, 肥瘦肉, 大肉, pork meat, babi, daging babi
pork/belly: pork belly, 五花肉, 五花, 三层肉, 五花腩, 猪五花, 猪五花肉, perut babi
pork/loin: pork loin, pork tenderloin, pork fillet, 里脊, 里脊肉, 猪里脊, 猪里脊肉, 通脊, 通脊肉, 猪通脊
pork/chop: pork chop, pork cutlet, pork steak, 猪排, 猪大排, 大排, 猪扒
pork/shoulder: pork shoulder, pork butt, pork neck, pork collar, boston butt, 梅花肉, 梅肉, 梅头肉, 梅头, 梅头猪肉
pork/leg: pork leg, 前腿肉, 后腿肉, 猪腿肉, 前夹肉, 夹心肉, 猪前腿, 猪后腿, 猪前腿肉, 猪后腿肉, 猪腿
pork/jowl: pork jowl, 猪颈肉, 松板肉, 松阪肉, 槽头肉
pork/minced: minced pork, pork mince, ground pork, 肉末, 肉沫, 肉糜, 肉馅, 肉碎, 肉臊, 碎肉, 绞肉, 免治肉, 猪肉末, 猪肉沫, 猪肉馅, 猪肉碎, 猪肉糜, 猪绞肉, 免治猪肉, 瘦肉末
pork>rib: pork rib, spare rib, sparerib, baby back rib, back rib, 排骨, 肋排, 小排, 仔排, 猪排骨, 猪小排, 猪肋排, 猪肋骨
pork bone: 猪骨, 猪骨头, 大骨, 猪大骨, 筒骨, 猪筒骨, 棒骨, 猪棒骨, 龙骨, 脊骨, 扇骨, 骨头, tulang babi
pork cartilage: 软骨, 脆骨, 猪软骨, 猪脆骨
pork trotter: trotter, pig trotter, pig's trotter, pig feet, 猪蹄, 猪脚, 猪手, kaki babi
pork knuckle: pork hock, ham hock, pork shank, 猪前肘, 猪后肘, 前肘, 后肘, 猪肘, 猪肘子, 肘子, 蹄髈, 蹄膀, 元蹄
pork liver: pig liver, pig's liver, 猪肝, 猪润
pork stomach: pig stomach, 猪肚
pork intestine: chitterling, 猪大肠, 肥肠, 大肠, 猪肠, 小肠, 猪小肠, 粉肠, 猪粉肠, 大肠头
pork kidney: pig kidney, 猪腰, 猪腰子, 腰子, 腰花
pork heart: pig heart, 猪心
pork lung: 猪肺
pork blood: 猪血, 猪红, 血豆腐, 血旺, 猪血旺
pork skin: pork rind, 猪皮
pork ear: pig ear, 猪耳, 猪耳朵
pork tongue: pig tongue, 猪舌, 猪舌头, 口条
pork tail: pig tail, 猪尾, 猪尾巴
pork crackling: 猪油渣, 油渣
roast pork: 烧肉, 脆皮烧肉, siew yoke
char siu: 叉烧, 叉烧肉, char siew
bacon: 培根, streaky bacon, bacon bit, lardon
bacon~pancetta: pancetta, guanciale
ham: 火腿, 火腿片, 方火腿, 方腿
ham/prosciutto: prosciutto, serrano ham, parma ham, 帕尔玛火腿, 生火腿
ham/jinhua: jinhua ham, 金华火腿, 云腿, 宣威火腿
luncheon meat: 午餐肉, spam, 午餐肉罐头
corned beef: 咸牛肉, 罐头牛肉
sausage: 香肠, 烤肠, 肠, 肉肠, breakfast sausage, sosej
sausage/italian: italian sausage
sausage/chorizo: chorizo
sausage/smoked: kielbasa, smoked sausage, andouille, bratwurst, 红肠, 哈尔滨红肠
sausage/hot dog: hot dog, frankfurter, frank, wiener, 热狗, 热狗肠
sausage/ham: 火腿肠, 玉米肠, 鸡肉肠
sausage/salami: salami, pepperoni, 萨拉米
blood sausage: black pudding, 血肠
chinese sausage: 腊肠, 腊香肠, lap cheong
cured pork: 腊肉, 腊味
salted pork: 咸肉, 咸猪肉, salt pork
beef: 牛肉, 牛, 和牛, 黄牛肉, beef meat, wagyu, daging, daging lembu, lembu
beef/stewing: stewing beef, beef chuck, chuck roast, chuck, chuck steak, beef roast, roast beef, beef stew meat, stew meat, beef cheek, 牛肩肉, 牛腿肉
beef/sliced: shaved beef, 肥牛, 肥牛卷, 肥牛片, 牛肉卷
beef/minced: minced beef, beef mince, ground beef, mince, minced meat, ground meat, ground chuck, ground sirloin, hamburger, hamburger meat, 牛肉末, 牛肉沫, 牛肉馅, 牛肉糜, 牛绞肉, 牛肉碎, 碎牛肉, 免治牛肉, daging kisar, daging cincang
beef/steak: steak, beef steak, sirloin, ribeye, rib eye, flank steak, skirt steak, fillet steak, rump steak, sirloin steak, beef tenderloin, beef sirloin, beef fillet, 牛排, 牛扒, 牛里脊, 牛里脊肉, 牛柳, 西冷, 肉眼
beef/brisket: brisket, beef brisket, 牛腩, 牛腩肉, 牛坑腩
beef/shank: beef shank, beef shin, 牛腱, 牛腱子, 牛腱子肉, 牛腱肉, 牛展, 金钱腱
beef>rib: beef rib, short rib, beef short rib, 牛小排, 牛仔骨, 牛肋排, 牛排骨, 牛肋条
beef bone: marrow bone, 牛骨, 牛大骨, 牛骨头, 牛棒骨, tulang lembu
oxtail: 牛尾, 牛尾巴, buntut
beef tendon: 牛筋, 牛蹄筋, 蹄筋
beef tripe: tripe, 牛肚, 牛百叶, 毛肚, 金钱肚, 牛草肚, perut lembu
beef offal: 牛杂
beef tongue: ox tongue, 牛舌, 牛舌头, lidah lembu
beef liver: calf liver, calf's liver, ox liver, 牛肝, hati lembu
beef jerky: 牛肉干, 牛肉脯
lamb: mutton, goat, goat meat, lamb meat, 羊, 羊肉, kambing, daging kambing
lamb/sliced: 羊肉卷, 肥羊, 肥羊卷
lamb/minced: ground lamb, minced lamb, lamb mince, 羊肉末, 羊肉馅, 羊肉糜, 羊肉碎
lamb/leg: leg of lamb, lamb leg, 羊腿, 羊腿肉, 羊前腿, 羊后腿, 羊前腿肉, 羊后腿肉
lamb/shoulder: lamb shoulder, 羊肩肉
lamb/shank: lamb shank, 羊腱子, 羊小腿
lamb/breast: lamb breast, 羊腩
lamb/chop: lamb chop, lamb cutlet, lamb rack, rack of lamb, 羊排, 羊扒, 羊排骨, 羊小排
lamb bone: 羊骨, 羊骨头, 羊蝎子, 羊棒骨
lamb offal: 羊杂
lamb tripe: 羊肚
rabbit: 兔, 兔子, 兔肉, arnab
pigeon: 乳鸽, 鸽子, 鸽, squab
quail: 鹌鹑, burung puyuh
frog: 牛蛙, 田鸡, 牛蛙肉
veal: 小牛肉
venison: 鹿肉
donkey meat: 驴肉
crocodile: 鳄鱼, 鳄鱼肉
plant based meat: 素肉, 人造肉, 植物肉, 素肉末, tvp, textured vegetable protein, soya chunk, soy chunk, vegan mince, meatless crumble
meat floss: 肉松, 猪肉松, 鸡肉松, 肉脯, serunding
fish: 鱼, 鱼肉, 鱼片, 生鱼片, 刺身, sashimi, 鱼块, 鱼排, 鱼柳, white fish, fish fillet, fish steak, ikan, isi ikan
fish/head: fish head, 鱼头, kepala ikan
fish/salmon: salmon, salmon fillet, salmon steak, 三文鱼, 鲑鱼, ikan salmon
fish/cod: cod, cod fillet, haddock, pollock, hake, 鳕鱼, 银鳕鱼, 黑鳕鱼, ikan kod
fish/flatfish: halibut, sole, flounder, plaice, 比目鱼, 龙利鱼, 龙利鱼柳, 鲽鱼
fish/turbot: turbot, 多宝鱼
fish/basa: basa, pangasius, 巴沙鱼, 巴丁鱼, patin, ikan patin
fish/tilapia: tilapia, 罗非鱼, 非洲鱼, ikan tilapia
fish/bass: bass, sea bass, seabass, barramundi, 鲈鱼, 海鲈鱼, 金目鲈, siakap, ikan siakap
fish/snapper: snapper, red snapper, sea bream, bream, 鲷鱼, 红鲷鱼, 红鱼, 红杉鱼, ikan merah
fish/grouper: grouper, 石斑鱼, 石斑, 龙虎斑, kerapu, ikan kerapu
fish/croaker: croaker, yellow croaker, 黄鱼, 大黄鱼, 小黄鱼, 黄花鱼
fish/pomfret: pomfret, 鲳鱼, 白鲳, 白鲳鱼, 黑鲳, 金鲳, 金鲳鱼, 斗鲳, bawal, ikan bawal
fish/mandarin fish: 桂鱼, 鳜鱼, 桂花鱼
fish/grass carp: grass carp, 草鱼, 鲩鱼
fish/carp: carp, 鲤鱼
fish/crucian carp: 鲫鱼
fish/silver carp: 鲢鱼, 花鲢, 白鲢, 鳙鱼, 胖头鱼, 大头鱼
fish/black carp: 青鱼
fish/wuchang bream: 武昌鱼, 鳊鱼
fish/snakehead: snakehead, 黑鱼, 生鱼, 乌鱼, haruan, ikan haruan
fish/catfish: catfish, 鲶鱼, 鲇鱼, keli, ikan keli
fish/yellow catfish: 黄骨鱼, 昂刺鱼, 黄颡鱼, 黄辣丁
fish/mackerel: mackerel, 鲭鱼, 青花鱼, saba
fish/spanish mackerel: spanish mackerel, 马鲛鱼, 马鲛, 鲅鱼, tenggiri, ikan tenggiri
fish/kembung: kembung, ikan kembung, 甘望鱼, 甘榜鱼
fish/hairtail: hairtail, 带鱼
fish/saury: saury, 秋刀鱼
fish/sardine: sardine, 沙丁鱼, ikan sardin
fish/herring: herring
fish/trout: trout, rainbow trout, 鳟鱼, 虹鳟鱼
fish/tuna: tuna steak, ahi, ahi tuna, 鲜金枪鱼
fish/swordfish: swordfish, mahi mahi, mahi, 剑鱼, 旗鱼
fish/capelin: shishamo, 多春鱼
fish/whitebait: whitebait, 银鱼, 银鱼仔, 白饭鱼
fish/stingray: stingray, skate, 魔鬼鱼, ikan pari
smoked salmon: lox, 烟熏三文鱼, 熏三文鱼
canned tuna: tuna, tuna in water, tuna in oil, tuna can, can of tuna, 金枪鱼, 金枪鱼罐头, 吞拿鱼, 吞拿鱼罐头, 鲔鱼, 鲔鱼罐头, ikan tuna
canned sardine: 沙丁鱼罐头, 番茄沙丁鱼, 茄汁沙丁鱼, sardin, tin sardine
canned dace: 鲮鱼罐头, 豆豉鲮鱼, 豆豉鲮鱼罐头
salted fish: 咸鱼, 梅香咸鱼, ikan masin
fish maw: 花胶, 鱼鳔, 鱼肚
anchovy: anchovy fillet, 鳀鱼
ikan bilis: dried anchovy, 江鱼仔, 小鱼干, 丁香鱼
eel: unagi, 鳗鱼, 白鳝
rice eel: 鳝鱼, 黄鳝, 鳝丝, 鳝段
loach: 泥鳅
soft shelled turtle: 甲鱼, 水鱼
fish roe: roe, 鱼籽, 鱼子, telur ikan
fish roe~tobiko: tobiko, masago, 飞鱼籽, 蟹籽
caviar: 鱼子酱, 鱼籽酱
bonito flake: katsuobushi, 柴鱼, 柴鱼片, 柴鱼花, 木鱼花, 鲣鱼片, 鲣节
meatball: 丸子, 肉丸, 肉圆, 丸, frozen meatball
meatball/fish: fish ball, fishball, 鱼丸, 鱼蛋, 鱼圆, bebola ikan
meatball/beef: beef ball, beef meatball, 牛丸, 牛肉丸, 牛筋丸, bebola daging
meatball/pork: pork ball, pork meatball, 猪肉丸, 贡丸
meatball/shrimp: shrimp ball, prawn ball, 虾丸
meatball/cuttlefish: cuttlefish ball, 墨鱼丸, 花枝丸
fish cake: fishcake, 鱼饼, 鱼糕, 甜不辣, kek ikan
fish tofu: 鱼豆腐
fish paste: 鱼滑, 鱼浆, 鱼胶肉
shrimp: prawn, 虾, 虾仁, 虾肉, 鲜虾, 大虾, 明虾, 对虾, 基围虾, 青虾, 河虾, 海虾, 红虾, 黑虎虾, 虾尾, shrimp meat, udang
shrimp mousse: 虾滑, 虾胶
dried shrimp: 虾米, 海米, 开洋, 金钩, dried prawn, udang kering
dried shrimp~tiny: 虾皮
mantis shrimp: 皮皮虾, 濑尿虾, 虾蛄
lobster: 龙虾, 大龙虾, 澳洲龙虾, 波士顿龙虾, udang galah
crayfish: crawfish, langoustine, 小龙虾, 小龙虾尾, 龙虾尾
prawn cracker: shrimp cracker, 虾片, keropok
crab: crabmeat, crab meat, 蟹, 螃蟹, 蟹肉, 青蟹, 肉蟹, 梭子蟹, 大闸蟹, 花蟹, ketam
crab stick: imitation crab, 蟹棒, 蟹柳, 蟹肉棒, 蟹足棒, 蟹味棒
clam: 蛤蜊, 蛤, 花甲, 花蛤, 蛤蛎, 蛤仔, 白贝, 啦啦, lala, littleneck clam
mussel: 青口, 贻贝, 淡菜, 孔雀蛤, kupang
razor clam: 蛏子, 蛏
cockle: 血蛤, 蚶子, 毛蚶, kerang
river snail: 田螺, 螺蛳, 石螺
sea snail: 海螺, 花螺, 螺, 螺肉, 响螺, whelk
oyster: 生蚝, 牡蛎, 蚝, 海蛎子, 海蛎, 蚵仔, tiram
dried oyster: 蚝豉, 蚝干
scallop: 扇贝, 扇贝肉, 带子, 鲜贝
dried scallop: 干贝, 瑶柱, 元贝, conpoy
abalone: 鲍鱼, 鲍鱼仔, 罐头鲍鱼
sea cucumber: 海参
jellyfish: 海蜇, 海蜇皮, 海蜇头, 海蜇丝
squid: calamari, 鱿鱼, 鱿鱼须, 鱿鱼圈, 小管, 透抽, sotong
dried squid: dried cuttlefish, 鱿鱼干, 干鱿鱼, sotong kering
cuttlefish: 墨鱼, 墨斗鱼, 墨鱼仔, 花枝
octopus: 章鱼, 八爪鱼
seafood: mixed seafood, seafood mix, 海鲜, 什锦海鲜, 海鲜杂烩, makanan laut
tofu: 豆腐, 白豆腐, 水豆腐, bean curd, beancurd, tauhu, tahu
tofu~silken: silken tofu, soft tofu, 嫩豆腐, 南豆腐, 内酯豆腐, 内脂豆腐, 绢豆腐, 滑豆腐, tauhu lembut
tofu~firm: firm tofu, extra firm tofu, super firm tofu, medium tofu, 老豆腐, 北豆腐, 板豆腐, 硬豆腐, 卤水豆腐, tauhu keras
tofu~frozen: frozen tofu, 冻豆腐
tofu~qianye: 千叶豆腐, 千页豆腐
egg tofu: japanese tofu, 日本豆腐, 玉子豆腐, 鸡蛋豆腐
tofu puff: fried tofu, 豆腐泡, 油豆腐, 豆泡, 豆卜, 豆腐卜, 炸豆腐, 油泡, tauhu pok
dried tofu: pressed tofu, 豆干, 香干, 豆腐干, 白干, 五香豆干
tofu sheet: tofu skin, 千张, 千张丝, 百叶, 百叶结, 豆皮, 豆腐皮, 豆腐丝, 干豆腐
bean curd stick: 腐竹, 支竹, 枝竹, 腐皮, yuba, fucuk
stinky tofu: 臭豆腐
tempeh: 天贝, tempe
vegetarian chicken: 素鸡
soy pulp: 豆渣, okara
lamb kidney: 羊腰子, 羊腰
lamb liver: 羊肝
beef liver|pork liver|giblet/liver: liver
pork kidney|lamb kidney: kidney
onion: 洋葱, 洋葱头, 白洋葱, 黄洋葱, 圆葱, 皮牙子, 大葱头, 葱头, yellow onion, white onion, brown onion, sweet onion, spanish onion, vidalia onion, bawang, bawang besar
onion~red: red onion, purple onion, 紫洋葱, 红洋葱
onion~pearl: pearl onion, cocktail onion
shallot: 红葱头, 红葱, 干葱, 干葱头, 小洋葱, 珠葱, 小葱头, bawang merah
fried shallot: crispy shallot, fried onion, crispy onion, french fried onion, onion ring, 油葱酥, 葱酥, 炸红葱头, 炸葱头, 炸洋葱, bawang goreng
spring onion: green onion, scallion, salad onion, onion green, 葱, 小葱, 香葱, 青葱, 细葱, 葱花, 葱白, 葱叶, 葱米, daun bawang
spring onion~large: 大葱, 京葱, 大葱葱白, welsh onion
spring onion~chive: chive, 虾夷葱
leek: 韭葱
chinese chive: garlic chive, 韭菜, kucai
chinese chive~yellow: 韭黄
chinese chive~flower: 韭菜花, 韭菜苔, 韭菜薹
garlic: garlic clove, garlic bulb, clove of garlic, head of garlic, garlic paste, 蒜, 大蒜, 蒜头, 蒜瓣, 蒜米, 蒜仔, bawang putih
garlic~black: black garlic, 黑蒜
garlic sprout: garlic green, garlic shoot, 青蒜, 蒜苗, 蒜黄
garlic sprout~scape: garlic scape, 蒜苔, 蒜薹, 蒜毫, 蒜心
ginger: ginger root, ginger paste, 姜, 生姜, 老姜, 嫩姜, 仔姜, 子姜, 姜汁, 姜米, halia
ginger+garlic: ginger garlic paste, ginger garlic, 姜蒜, 姜蒜末, 姜蒜蓉
pickled ginger: sushi ginger, 泡姜, 寿司姜, 红姜, 酸姜
galangal: blue ginger, 南姜, 高良姜, 蓝姜, lengkuas
turmeric root: fresh turmeric, 黄姜, 鲜姜黄, kunyit hidup
torch ginger: torch ginger flower, bunga kantan, 姜花, 火炬姜
lemongrass: lemon grass, 香茅, 香茅草, 柠檬草, serai
potato: 土豆, 小土豆, 马铃薯, 洋芋, 薯仔, baby potato, new potato, russet, russet potato, yukon gold, yukon gold potato, red potato, kentang, ubi kentang
sweet potato: 红薯, 地瓜, 番薯, 甘薯, 山芋, 白薯, keledek, ubi keledek
sweet potato~purple: purple sweet potato, 紫薯
taro|sweet potato: yam
taro: 芋头, 小芋头, 芋艿, 香芋, 芋仔, keladi
chinese yam: 山药, 淮山, 淮山药, 铁棍山药, nagaimo
cassava: yuca, 木薯, ubi kayu
jicama: 沙葛, 凉薯, 豆薯, sengkuang, bangkuang
jerusalem artichoke: 洋姜, sunchoke
burdock: burdock root, 牛蒡, gobo
carrot: 胡萝卜, 红萝卜, 胡箩卜, baby carrot, lobak merah
radish: 萝卜, 白萝卜, 青萝卜, 大根, daikon, daikon radish, white radish, mooli, turnip, lobak putih
radish~red: red radish, 樱桃萝卜, 水萝卜
swede: rutabaga
horseradish: horse radish, prepared horseradish, 辣根
water bamboo: 茭白, 茭笋
konjac: 魔芋, 魔芋块, 魔芋豆腐, 蒟蒻, konnyaku
konjac~noodle: shirataki, shirataki noodle, konjac noodle, 魔芋丝, 魔芋结, 魔芋面, 魔芋粉丝
fennel: fennel bulb, 茴香头, 茴香球
artichoke: artichoke heart, 朝鲜蓟
celeriac: celery root, 根芹
parsnip: 欧防风
kohlrabi: 苤蓝
beetroot: beet, 甜菜根, 红菜头
tomato: 番茄, 西红柿, 蕃茄, 洋柿子, 大番茄, roma tomato, plum tomato, vine tomato, heirloom tomato
tomato/cherry: cherry tomato, grape tomato, baby tomato, 小番茄, 圣女果, 樱桃番茄, 小西红柿, 千禧果
tomato>canned: canned tomato, can of tomato, crushed tomato, chopped tomato, diced tomato, stewed tomato, tinned tomato, tin of tomato, peeled tomato, tomato puree, tomato passata, passata, strained tomato, 番茄罐头, 罐头番茄, 罐装番茄, 番茄泥
tomato paste: tomato concentrate, 番茄膏
sun dried tomato: sundried tomato, 番茄干
bell pepper: peppers, sweet pepper, capsicum, mini pepper, frozen pepper, pepper strip, 彩椒, 甜椒, 灯笼椒, 柿子椒, 菜椒, 圆椒, 大椒, 青红椒, lada benggala
bell pepper~green: green pepper, green bell pepper, green capsicum, 青椒, 青圆椒, 绿椒
bell pepper~red: red pepper, red bell pepper, red capsicum, 红椒, 红甜椒, 红彩椒
bell pepper~yellow: yellow pepper, yellow bell pepper, yellow capsicum, 黄椒, 黄甜椒, 黄彩椒
bell pepper~orange: orange pepper, orange bell pepper, 橙椒
bell pepper~roasted: roasted pepper, roasted red pepper, roasted red bell pepper, pimiento, pimento
chilli: chili, chile, chilli pepper, chili pepper, chile pepper, hot pepper, 辣椒, 鲜辣椒, 辣子, cili
chilli~red: 美人辣, red chili, red chilli, red chile, red chili pepper, fresno chile, 红辣椒, 红尖椒, 美人椒, cili merah
chilli~green: green chili, green chilli, green chile, green chili pepper, poblano, poblano pepper, anaheim pepper, shishito pepper, banana pepper, 青辣椒, 尖椒, 青尖椒, 线椒, 杭椒, 二荆条, 螺丝椒, 薄皮椒, 虎皮椒, 灯笼辣椒, cili hijau
chilli/hot: thai chili, thai chilli, bird eye chili, bird's eye chili, bird chili, bird's eye chilli, habanero, habanero pepper, scotch bonnet, 小米椒, 小米辣, 小米辣椒, 朝天椒, 指天椒, cili padi
chilli/jalapeno: jalapeno, jalapeno pepper, serrano, serrano pepper, serrano chile
dried mexican chile: ancho, ancho chile, guajillo, guajillo chile, pasilla chile, chile de arbol, arbol chile
cucumber: 黄瓜, 青瓜, 小黄瓜, 水果黄瓜, 刺瓜, english cucumber, persian cucumber, timun
eggplant: aubergine, 茄子, 茄, 圆茄, 长茄, brinjal, terung
zucchini: courgette, 西葫芦, 夏南瓜, 角瓜, 栉瓜, summer squash, yellow squash
pumpkin: 南瓜, 小南瓜, 贝贝南瓜, 板栗南瓜, 金瓜, labu
pumpkin~puree: pumpkin puree, canned pumpkin, 南瓜泥
pumpkin~squash: squash, winter squash, butternut, butternut squash, acorn squash, kabocha, kabocha squash, 奶油南瓜, 笋瓜
winter melon: 冬瓜, kundur
hairy melon: 节瓜, 毛瓜, hairy gourd
bitter melon: 苦瓜, 凉瓜, bitter gourd, peria
loofah: 丝瓜, 胜瓜, luffa, angled loofah, petola
bottle gourd: calabash, 葫芦瓜, 葫芦, 瓠瓜, 瓠子, 蒲瓜, labu air
chayote: 佛手瓜, labu siam
cabbage: green cabbage, white cabbage, coleslaw mix, slaw mix, 卷心菜, 包菜, 包心菜, 圆白菜, 高丽菜, 椰菜, 莲花白, 洋白菜, 甘蓝, 手撕包菜, kubis, kobis
cabbage/red: red cabbage, purple cabbage, 紫甘蓝, 紫包菜
napa cabbage: napa, chinese cabbage, wombok, 白菜, 大白菜, 黄芽白, 绍菜, 白菜心, 白菜帮
napa cabbage~baby: 娃娃菜
brussels sprout: brussel sprout, 抱子甘蓝, 孢子甘蓝
greens: 青菜, 绿叶菜, 叶菜, 时蔬, 蔬菜, leafy green, mixed greens, sayur
greens/salad: salad greens, salad leaves, salad leaf, salad mix, spring mix, mesclun, 沙拉菜
greens/bok choy: bok choy, pak choy, pak choi, baby bok choy, 上海青, 小白菜, 油菜, 小油菜, 青江菜, 鸡毛菜, 瓢儿菜, 小棠菜
greens/nai bai: 奶白菜, nai bai
greens/choy sum: choy sum, choi sum, 菜心, 菜苔, 菜薹, 红菜苔, 油菜花, sawi, sawi hijau
greens/kai lan: kai lan, kailan, gai lan, chinese broccoli, 芥兰, 芥蓝, 芥兰苗
greens/spinach: spinach, baby spinach, 菠菜
greens/amaranth: amaranth, 苋菜, 红苋菜, bayam merah
greens/spinach|greens/amaranth: bayam
greens/water spinach: water spinach, morning glory, kangkung, kangkong, 空心菜, 蕹菜, 通菜
greens/lettuce: lettuce, iceberg, iceberg lettuce, butter lettuce, 生菜, 球生菜, 西生菜, 奶油生菜, daun salad
greens/romaine: romaine, romaine lettuce, cos lettuce, 罗马生菜, 油麦菜
greens/endive: endive, frisee, escarole, radicchio, 苦苣, 苦菊
greens/kale: kale, 羽衣甘蓝
greens/collard: collard, collard green
greens/chard: chard, swiss chard
greens/arugula: arugula, rocket, 芝麻菜
greens/watercress: watercress, 西洋菜
greens/crown daisy: 茼蒿, 皇帝菜
greens/pea shoot: pea shoot, 豆苗, 豌豆苗, 豌豆尖
greens/mustard: mustard green, gai choy, kai choy, 芥菜, 大芥菜, 盖菜
greens/shepherd's purse: 荠菜
greens/purslane: 马齿苋
greens/sweet potato leaf: sweet potato leaf, 红薯叶, 地瓜叶, 番薯叶, daun keledek, pucuk keledek
greens/malabar spinach: malabar spinach, 木耳菜, 潺菜
greens/ice plant: 冰草, 冰菜
greens/sayur manis: 马尼菜, 树仔菜, sayur manis, cekur manis
greens/fern: 蕨菜, 巴菇菜, paku, pucuk paku, midin
greens/cassava leaf: 木薯叶, pucuk ubi, daun ubi
mixed vegetable: mixed veg, frozen vegetable, 杂菜, 什锦蔬菜, 混合蔬菜, 冷冻蔬菜
fish mint: 鱼腥草, 折耳根
broccoli: broccoli floret, broccolini, tenderstem, tenderstem broccoli, 西兰花, 西蓝花, 青花菜, 西兰苔
cauliflower: cauliflower floret, cauliflower rice, 花菜, 菜花, 花椰菜, 椰菜花, 有机花菜, 松花菜, bunga kubis, bunga kobis
day lily: 黄花菜, 黄花, 金针, 金针菜
celery: celery rib, celery stalk, celery stick, 芹菜, 芹, 西芹, 香芹, 旱芹, 水芹, daun sup, daun saderi
asparagus: 芦笋
corn: sweetcorn, sweet corn, corn kernel, corn on the cob, kernel corn, 玉米, 玉米粒, 甜玉米, 水果玉米, 糯玉米, 粟米, 粟米粒, 苞米, jagung
creamed corn: cream style corn, 玉米酱
baby corn: 玉米笋, 珍珠笋
pea: green pea, garden pea, petit pois, 豌豆, 青豌豆, 豌豆粒, 青豆
snow pea: mangetout, 荷兰豆
snow pea~sugar snap: sugar snap, sugar snap pea, snap pea, 甜豆, 蜜豆, 甜蜜豆
green bean: french bean, string bean, runner bean, haricot vert, 四季豆, 芸豆, 刀豆, 菜豆, 豆角, 敏豆, kacang buncis
green bean~long: long bean, yardlong bean, 长豆角, 长豆, 豇豆, kacang panjang
green bean~flat: romano bean, 扁豆, 油豆角
winged bean: 四角豆, kacang botol
edamame: edamame bean, 毛豆, 毛豆米, 毛豆仁
broad bean: fava bean, 蚕豆
petai: stink bean, 臭豆
bean sprout: beansprout, sprout, 豆芽, 豆芽菜, 绿豆芽, 银芽, taugeh, tauge
bean sprout~soybean: soybean sprout, 黄豆芽, 大豆芽
bean sprout|yacai: 芽菜
bamboo shoot: 笋, 竹笋, 冬笋, 春笋, 鲜笋, 笋尖, rebung
bamboo shoot~dried: 笋干
pickled bamboo shoot: 酸笋
celtuce: 莴笋, 莴苣, 青笋, 莴苣笋
lotus root: 藕, 莲藕
okra: lady's finger, ladies finger, ladies' finger, 秋葵, 羊角豆, bendi
water chestnut: 荸荠, 马蹄
mushroom: mixed mushroom, 蘑菇, 菌菇, 鲜菇, 杂菇, 菇, 蘑, 香菌, 菌, cendawan
mushroom~button: button mushroom, white mushroom, cremini, cremini mushroom, baby bella, chestnut mushroom, champignon, 口蘑, 白蘑菇, 双孢菇, 褐菇, cendawan butang
mushroom/portobello: portobello, portobello mushroom
mushroom/shiitake: shiitake, shiitake mushroom, 香菇, 鲜香菇
mushroom/shiitake~dried: dried mushroom, dried shiitake, dried shiitake mushroom, 干香菇, 冬菇, 花菇
mushroom/enoki: enoki, enoki mushroom, 金针菇, 金菇
mushroom/king oyster: king oyster mushroom, king oyster, king trumpet mushroom, 杏鲍菇
mushroom/oyster: oyster mushroom, 平菇, 秀珍菇, 凤尾菇, 蚝菇, cendawan tiram
mushroom/shimeji: shimeji, shimeji mushroom, beech mushroom, 蟹味菇, 鸿喜菇
mushroom/shimeji~white: 白玉菇, 美白菇, 海鲜菇
mushroom/tea tree: 茶树菇
mushroom/straw: straw mushroom, 草菇
mushroom/shaggy mane: 鸡腿菇
mushroom/lion's mane: 猴头菇
mushroom/bamboo: 竹荪, 竹笙
mushroom/termite: 鸡枞, 鸡枞菌
mushroom/porcini: porcini, porcini mushroom, dried porcini, 牛肝菌
mushroom/matsutake: 松茸
mushroom/morel: morel, 羊肚菌
mushroom/chanterelle: chanterelle
mushroom/cordyceps flower: 虫草花
wood ear: wood ear mushroom, black fungus, 木耳, 黑木耳, 干木耳, 云耳
snow fungus: 银耳, 雪耳, 白木耳
seaweed: rumpai laut
seaweed/laver: 紫菜
seaweed/nori: nori, nori sheet, 海苔, 寿司海苔
seaweed/wakame: wakame, 裙带菜
kelp: 海带, 昆布, kombu, 海带结
cilantro: coriander, coriander leaf, 香菜, 芫荽, 芫茜, 香菜叶, 香菜梗, daun ketumbar
basil: basil leaf, 罗勒
basil~thai: thai basil, holy basil, 九层塔, 金不换, 泰国罗勒, daun selasih
parsley: flat leaf parsley, italian parsley, curly parsley, 欧芹, 洋香菜, 荷兰芹
mint: spearmint, 薄荷, 薄荷叶, daun pudina, pudina
laksa leaf: vietnamese coriander, 叻沙叶, daun kesum
dill: 莳萝
perilla: shiso, 紫苏, 紫苏叶, 苏叶
curry leaf: 咖喱叶, daun kari
turmeric leaf: 黄姜叶, daun kunyit
lime leaf: kaffir lime leaf, makrut lime leaf, 青柠叶, 柠檬叶, 疯柑叶, daun limau purut
pandan: pandan leaf, 班兰, 班兰叶, 香兰叶, daun pandan
banana leaf: 香蕉叶, 芭蕉叶, daun pisang
bamboo leaf: 粽叶, 竹叶
lotus leaf: 荷叶
snail: escargot, 蜗牛
lemon: lemon juice, lemon zest, lemon wedge, lemon slice, lemon peel, 柠檬, 黄柠檬, 柠檬汁, 柠檬皮, 柠檬片
lime: lime juice, lime zest, lime wedge, key lime, 青柠, 青柠檬, 青柠汁, limau, limau nipis
lime~calamansi: calamansi, calamansi juice, 青金桔, 酸柑, 酸桔, 小青桔, limau kasturi
kumquat: 金桔, 金橘
orange: navel orange, orange zest, orange peel, 橙, 橙子, 脐橙, 甜橙, 橙皮, 柳橙, oren, limau oren
mandarin: mandarin orange, tangerine, clementine, 橘子, 桔子, 蜜橘, 蜜桔, 砂糖橘, 柑, 柑子, 柑橘, limau mandarin
orange juice: oj, 橙汁, jus oren
juice: 果汁
apple: green apple, red apple, granny smith, granny smith apple, honeycrisp apple, 苹果, 青苹果, 红苹果, epal
applesauce: apple sauce, 苹果泥
apple juice: apple cider, 苹果汁
banana: 香蕉, pisang
banana~plantain: plantain, 芭蕉, 大蕉
pear: asian pear, 梨, 梨子, 雪梨, 鸭梨, 香梨, 水晶梨
grape: 葡萄, 提子, 青提, 红提, anggur
mango: 芒果, mangga
pineapple: pineapple chunk, pineapple ring, canned pineapple, crushed pineapple, 菠萝, 凤梨, 黄梨, 菠萝罐头, 罐头菠萝, nanas
pineapple juice: 菠萝汁, 黄梨汁
peach: nectarine, 桃, 桃子, 水蜜桃, 油桃
peach~canned: canned peach, 黄桃, 黄桃罐头
cherry: 樱桃, 车厘子
plum: 李子, 布林
prune: 西梅, 西梅干
sour plum: 话梅, asam boi, asam boy
smoked plum: 乌梅
pickled plum: umeboshi, 梅子, 青梅, 酸梅
fig: 无花果, 鲜无花果
fig~dried: dried fig, 无花果干
pomegranate: pomegranate seed, pomegranate aril, 石榴
guava: 番石榴, 芭乐, jambu batu
grapefruit: grapefruit juice, 西柚, 葡萄柚
pomelo: 柚子, 柚, limau bali
passion fruit: 百香果, markisa
apricot: 杏子, 鲜杏, 杏
apricot~dried: dried apricot, 杏干, 杏脯
lychee: 荔枝, laici
longan: 龙眼, 桂圆, 龙眼肉, 桂圆肉
longan~dried: dried longan, 龙眼干, 桂圆干
rambutan: 红毛丹
mangosteen: 山竹, manggis
jackfruit: 菠萝蜜, nangka
durian: 榴莲
star fruit: starfruit, 杨桃, belimbing
wax apple: 莲雾, jambu air
persimmon: 柿子, 柿, 柿饼
loquat: 枇杷
bayberry: 杨梅
mulberry: 桑葚, 桑椹
sugarcane: 甘蔗, tebu
aloe vera: 芦荟
dragon fruit: 火龙果, buah naga
papaya: 木瓜, betik
papaya~green: green papaya, 青木瓜
rhubarb: 大黄
avocado: 牛油果, 鳄梨, 酪梨, 牛油梨
guacamole: 牛油果酱, 鳄梨酱
watermelon: 西瓜, tembikai
melon: cantaloupe, honeydew, honeydew melon, 哈密瓜, 甜瓜, 香瓜, 蜜瓜
kiwi: kiwifruit, kiwi fruit, 猕猴桃, 奇异果
berry: mixed berry, frozen berry, 莓果, beri
berry/strawberry: strawberry, 草莓, strawberi
berry/blueberry: blueberry, 蓝莓
berry/raspberry: raspberry, 树莓, 覆盆子
berry/blackberry: blackberry, 黑莓
cranberry: dried cranberry, craisin, 蔓越莓, 蔓越莓干
raisin: golden raisin, sultana, currant, 葡萄干, 提子干, kismis
date: medjool date, 椰枣, 海枣, kurma
red date: jujube, 红枣, 大枣, 枣, 蜜枣, 干枣, kurma merah
black date: 黑枣, 乌枣, 南枣
goji berry: goji, wolfberry, 枸杞, 枸杞子
hawthorn: 山楂, 山楂干, 山楂片
lotus seed: 莲子
gorgon nut: 芡实, 鸡头米
lily bulb: 百合, 鲜百合, 干百合, 百合干
astragalus: 黄芪, 北芪, 黄耆
coconut: fresh coconut, 椰子, 椰肉, kelapa
desiccated coconut: shredded coconut, coconut flake, flaked coconut, grated coconut, 椰丝, 椰蓉, 椰子片, kelapa parut
coconut milk: coconut cream, 椰浆, 椰奶, 椰汁, 椰子汁, santan, santan kelapa
coconut milk~powder: coconut milk powder, coconut cream powder, santan powder, 椰浆粉, serbuk santan
coconut water: 椰子水, 椰水, 椰青, air kelapa
milk: whole milk, skim milk, skimmed milk, 牛奶, 牛乳, 鲜奶, 鲜牛奶, 纯牛奶, 全脂牛奶, 脱脂牛奶, 低脂牛奶, 奶, susu, susu segar
goat milk: goat's milk, 羊奶
plant milk: dairy free milk, non dairy milk, plant based milk, 植物奶
plant milk/soy: soy milk, soya milk, soymilk, 豆浆, 豆奶, susu soya, air tauhu
plant milk/oat: oat milk, 燕麦奶
plant milk/almond: almond milk, 杏仁奶
plant milk/rice: rice milk
plant milk/cashew: cashew milk
condensed milk: sweetened condensed milk, 炼乳, 炼奶, 加糖炼乳, susu pekat, susu pekat manis
evaporated milk: 淡奶, 花奶, 三花淡奶, susu cair, susu sejat
milk powder: powdered milk, dry milk, dry milk powder, 奶粉, 全脂奶粉, 脱脂奶粉, susu tepung
buttermilk: 酪乳, 白脱牛奶
creamer: coffee creamer, 奶精, 植脂末
cream: heavy cream, whipping cream, heavy whipping cream, double cream, single cream, thickened cream, table cream, 奶油, 淡奶油, 鲜奶油, 稀奶油, 重奶油, 动物奶油, 裱花奶油, krim
cream~whipped: whipped cream, whipped topping, cool whip
cream~half and half: half and half, half & half, half half
cream~creme fraiche: creme fraiche
sour cream: 酸奶油, 酸忌廉
yogurt: yoghurt, greek yogurt, greek yoghurt, plain yogurt, 酸奶, 酸乳, 优格, 希腊酸奶, 原味酸奶, yogurt asli
yogurt~kefir: kefir
yogurt drink: yakult, 养乐多, 益力多, 酸奶饮料
ice cream: gelato, 冰淇淋, 冰激凌, 雪糕, aiskrim
butter: 黄油, 牛油, 无盐黄油, 有盐黄油, 无盐奶油, 有盐奶油, 奶油块, mentega
butter~margarine: margarine, vegan butter, 人造黄油, 植物黄油, marjerin
butter~ghee: ghee, clarified butter, 酥油, 无水黄油, minyak sapi
cheese: cheese blend, 芝士, 奶酪, 起司, 乳酪, 干酪, 芝士碎, 奶酪碎, keju
cheese~sliced: american cheese, velveeta, sliced cheese, cheese slice, 芝士片, 奶酪片, 起司片
cheese~mexican: mexican cheese, mexican blend cheese, mexican cheese blend, cotija, cotija cheese, queso fresco
cheese/cheddar: cheddar, cheddar cheese, colby, colby jack, monterey jack, monterey jack cheese, pepper jack, pepper jack cheese, 车打芝士, 车达, 车达芝士, 车达奶酪, 切达, 切达奶酪
cheese/mozzarella: mozzarella, mozzarella cheese, burrata, bocconcini, string cheese, 马苏里拉, 马苏里拉芝士, 马苏里拉奶酪, 马苏里拉芝士碎, 莫扎里拉, 水牛芝士
cheese/parmesan: parmesan, parmesan cheese, parmigiano reggiano, parmigiano, pecorino, pecorino romano, romano, romano cheese, grana padano, asiago, 帕玛森, 帕马森, 帕玛森芝士, 帕马森芝士, 帕马森干酪, 帕尔马干酪, 帕玛森芝士粉
cheese/feta: feta, feta cheese
cheese/goat: goat cheese, chevre
cheese/halloumi: halloumi
cheese/paneer: paneer
cheese/blue: blue cheese, gorgonzola, roquefort, stilton, 蓝纹奶酪, 蓝纹芝士
cheese/brie: brie, brie cheese, camembert
cheese/swiss: swiss cheese, gruyere, gruyere cheese, emmental
cheese/gouda: gouda, gouda cheese, edam, havarti
cheese/provolone: provolone, provolone cheese, fontina
cheese powder: 芝士粉, 起司粉, 奶酪粉
cream cheese: philadelphia, 奶油奶酪, 奶油芝士, 奶油乳酪, 忌廉芝士
cream cheese~mascarpone: mascarpone, mascarpone cheese, 马斯卡彭, 马斯卡彭奶酪, 马斯卡彭芝士, 马斯卡彭乳酪
ricotta: ricotta cheese, 里科塔
ricotta~cottage cheese: cottage cheese, 茅屋奶酪
rice: 米, 大米, 白米, 香米, 粳米, 籼米, 丝苗米, 长粒香米, 泰国香米, jasmine rice, long grain rice, white rice, beras, beras wangi
rice~brown: brown rice, 糙米, 胚芽米, beras perang
rice~basmati: basmati, basmati rice, 印度香米, beras basmathi, beras basmati
rice~sushi: sushi rice, short grain rice, 寿司米, 珍珠米, 日本米
rice~arborio: arborio, arborio rice, risotto rice
rice~wild: wild rice
rice/cooked: cooked rice, steamed rice, leftover rice, day old rice, 米饭, 剩米饭, 剩饭, 隔夜饭, 隔夜米饭, 白饭, 白米饭, 冷饭, 熟米饭, 饭, nasi, nasi putih
glutinous rice: sticky rice, sweet rice, 糯米, 江米, 糯米饭, pulut, beras pulut
black glutinous rice: black sticky rice, 紫米, 血糯米, 黑糯米, pulut hitam
black rice: 黑米
millet: 小米, 黄小米
sorghum: 高粱, 高粱米
mixed grain: 杂粮, 杂粮米, 五谷米, 十谷米, 五谷杂粮, 八宝米
barley: pearl barley, 薏米, 薏仁, 薏仁米, 大麦, 洋薏米, barli
sago: sago pearl, 西米, 西谷米, 小西米, 西米露, sagu
sago~tapioca: tapioca pearl, 木薯珍珠
boba: 粉圆, 珍珠粉圆, 波霸, 黑糖珍珠
oat: rolled oat, oatmeal, quick oat, porridge oat, instant oat, 燕麦, 燕麦片, 麦片, 即食燕麦, 即食燕麦片
quinoa: 藜麦
couscous: 古斯米, 库斯库斯
bulgur: bulgur wheat
buckwheat: 荞麦, 荞麦米
noodle: 面, 面条, 挂面, 鲜面, 鲜面条, 湿面, 干面条, 手擀面, 细面, 阳春面, 刀削面, 龙须面, 扯面, mee
noodle~egg: egg noodle, wonton noodle, chow mein noodle, 鸡蛋面, 全蛋面, 云吞面, mee wantan
noodle/yellow: yellow noodle, hokkien noodle, 黄面, 油面, 福建面, 碱面, 碱水面, mee kuning, mi kuning
noodle/ramen: ramen, ramen noodle, 拉面, 日式拉面
noodle/udon: udon, udon noodle, 乌冬, 乌冬面, 乌龙面
noodle/soba: soba, soba noodle, 荞麦面
noodle/misua: misua, 面线, 线面, mee sua, mee suah
noodle/cold: 冷面, 朝鲜冷面
noodle/instant: instant noodle, 方便面, 泡面, 速食面, 快熟面, 公仔面, 面饼, 方便面饼, maggi, mi segera
rice noodle
rice noodle/vermicelli: rice vermicelli, 米粉, bee hoon, beehoon, bihun, mihun, mee hoon
rice noodle/mixian: 米线
rice noodle/flat: flat rice noodle, rice stick, pho noodle, pad thai noodle, 河粉, 沙河粉, 粿条, kway teow, kuetiau, kuey teow, koay teow
rice noodle/short: 老鼠粉, 银针粉, 米苔目, 濑粉, loh see fun
rice roll: 肠粉, 猪肠粉, chee cheong fun
luosifen: 螺蛳粉
glass noodle: cellophane noodle, bean thread, bean thread noodle, mung bean vermicelli, vermicelli, 粉丝, 龙口粉丝, 绿豆粉丝, 冬粉, tanghoon, tang hoon, suhun, soohoon, sohun
glass noodle~wide: sweet potato noodle, 粉条, 宽粉, 红薯粉, 红薯粉条, 红薯粉丝, 土豆粉, 土豆粉条, 蕨根粉, 苕粉
pasta: short pasta, 意面, 意大利面, 意粉, 意大利粉
pasta~spaghetti: spaghetti, spaghettini, linguine, fettuccine, tagliatelle, pappardelle, bucatini, angel hair, angel hair pasta, 直面, 细意面, spageti
pasta~penne: penne, penne pasta, rigatoni, ziti, 斜管面
pasta~macaroni: macaroni, elbow macaroni, elbow pasta, cavatappi, 通心粉, 空心粉, makaroni
pasta~fusilli: fusilli, rotini, rotini pasta, gemelli, cavatelli, 螺旋面, 螺丝粉
pasta~shell: shell pasta, pasta shell, conchiglie, orecchiette, farfalle, bow tie pasta, 贝壳面, 蝴蝶面
pasta~orzo: orzo, orzo pasta
lasagna: lasagne, lasagna noodle, lasagna sheet, lasagne sheet, lasagna pasta, 千层面
gnocchi: potato gnocchi
ravioli: tortellini, cheese ravioli, cheese tortellini
mac and cheese: macaroni and cheese
bread: 面包, 面包片, white bread, sandwich bread, bread slice
bread~toast: toast, 吐司, 吐司片, 吐司面包, 方包, 切片面包, roti putih
bread/baguette: baguette, french bread, french baguette, ciabatta, ciabatta bread, italian bread, 法棍, 法式面包
bread/sourdough: sourdough, sourdough bread
bread/brioche: brioche, challah
bread/bagel: bagel, 贝果
bread/croissant: croissant, 可颂, 牛角包
sourdough starter: starter, sourdough discard, levain, 鲁邦种, 酵头, 老面
bun: burger bun, hamburger bun, brioche bun, slider bun, 汉堡胚, 汉堡包, 汉堡面包, 面包胚
bun/hot dog: hot dog bun, 热狗面包, 热狗胚
bun/dinner roll: dinner roll, bread roll, slider roll, 餐包, 小餐包
tortilla: flour tortilla, wrap, 墨西哥饼, 墨西哥卷饼, 卷饼, 卷饼皮
tortilla~corn: corn tortilla, 玉米饼
taco shell: tostada
flatbread: flat bread, roti
flatbread~pita: pita, pitta, pita bread, pitta bread, 皮塔饼
flatbread~naan: naan, naan bread, 馕
flatbread~paratha: paratha, prata, roti canai, chapati, 手抓饼, 手抓饼皮, 手抓饼面皮
steamed bun: 馒头, 花卷, mantou, 窝窝头
stuffed bun: 包子, 小笼包, 生煎包, pau
breadcrumb: bread crumb, panko, panko breadcrumb, 面包糠, 面包屑, serbuk roti
biscuit: cookie, 饼干, biskut
biscuit/digestive: digestive biscuit, graham cracker, graham cracker crumb, 消化饼干, 消化饼
biscuit/oreo: oreo, oreo cookie, 奥利奥, 奥利奥饼干
biscuit/ladyfinger: ladyfinger, lady finger, savoiardi, 手指饼干, 手指饼
biscuit/biscoff: biscoff, biscoff cookie, speculoos
biscuit/cracker: cracker, cream cracker, ritz cracker, saltine, 苏打饼干, 梳打饼干, 丽滋饼干
tortilla chip: corn chip, nacho, nacho chip
potato chip: crisp, 薯片
french fry: fries, frozen fries, frozen french fry, 薯条
hash brown: tater tot, 薯饼
dumpling wrapper: gyoza wrapper, dumpling skin, 饺子皮, 水饺皮, 锅贴皮
wonton wrapper: wonton skin, 馄饨皮, 云吞皮, 抄手皮, 烧卖皮, 烧麦皮
spring roll wrapper: spring roll skin, egg roll wrapper, popiah skin, 春卷皮, 薄饼皮, kulit popia
rice paper: rice paper wrapper, 越南春卷皮, 米纸
puff pastry: puff pastry sheet, puff pastry dough, 酥皮, 千层酥皮, 酥皮面团, 飞饼, 馅饼皮
pie crust: pie shell, pie dough, shortcrust pastry, pastry, 派皮
filo: phyllo, phyllo dough, filo dough, filo pastry, phyllo sheet
egg tart shell: 蛋挞皮, 葡式蛋挞皮
dumpling: gyoza, 饺子, 水饺, 速冻水饺, 速冻饺子, 锅贴, 蒸饺, 虾饺
wonton: 馄饨, 云吞, 抄手, 速冻馄饨
siu mai: 烧卖, 烧麦, siew mai
dough: bread dough, 面团
pizza dough: pizza crust, pizza base, 披萨面团, 披萨饼底, 披萨饼皮
cookie dough
biscuit dough: crescent roll, crescent roll dough, cinnamon roll dough, refrigerated biscuit
pancake mix: baking mix, bisquick, waffle mix, 松饼粉
cake mix: brownie mix, 蛋糕预拌粉
pie filling
batter mix: 炸粉, 炸鸡粉, 脆炸粉, 酥炸粉, 天妇罗粉, tempura flour, tempura batter mix, tepung goreng, tepung goreng ayam
steaming rice powder: 蒸肉米粉, 蒸肉粉
tangyuan: 汤圆, 元宵, 小汤圆, 小圆子
fermented rice: 酒酿, 醪糟, 甜酒酿, 米酒酿
rice cake: 年糕, 年糕片, 年糕条, tteok, tteokbokki
fried dough stick: 油条, youtiao, cakoi
wheat gluten: seitan, 面筋, 油面筋, 水面筋, 烤麸
gluten flour: vital wheat gluten, 谷朊粉
rice flour: 粘米粉, 大米粉, tepung beras
glutinous rice flour: sweet rice flour, mochiko, 糯米粉, 水磨糯米粉, tepung pulut
almond flour: almond meal, ground almond, 杏仁粉
oat flour: 燕麦粉
coconut flour: 椰子粉
buckwheat flour: 荞麦粉, 荞麦面粉
rye flour: 黑麦粉, 裸麦粉
spelt flour: spelt
chickpea flour: gram flour, besan, 鹰嘴豆粉
soy flour: 黄豆粉, 大豆粉, 黄豆面, 豆面, kinako
mung bean flour: 绿豆粉
cornmeal: corn meal, polenta, masa harina, 玉米面, 玉米糁, 玉米碴
semolina: semolina flour, 粗粒小麦粉, suji
konjac powder: 魔芋粉, 蒟蒻粉
purple sweet potato powder: 紫薯粉
pumpkin powder: 南瓜粉
custard powder: 吉士粉, 卡仕达粉, serbuk kastard, tepung kastard
cocoa powder: cocoa, unsweetened cocoa, unsweetened cocoa powder, cacao, cacao powder, 可可粉, 可可, serbuk koko
matcha: matcha powder, 抹茶, 抹茶粉
chocolate: chocolate bar, dark chocolate, milk chocolate, semisweet chocolate, semi sweet chocolate, bittersweet chocolate, 巧克力, 黑巧克力, 黑巧, 牛奶巧克力, coklat
chocolate~chip: chocolate chip, chocolate chunk, dark chocolate chip, milk chocolate chip, semisweet chocolate chip, semi sweet chocolate chip, 巧克力豆, 巧克力币
white chocolate: white chocolate chip, 白巧克力
chocolate rice: chocolate sprinkle, 巧克力米, 巧克力针, 朱古力米
chocolate spread: nutella, hazelnut spread, chocolate hazelnut spread, 巧克力酱, 榛子巧克力酱
chocolate syrup: chocolate sauce, 巧克力糖浆
milo: milo powder, 美禄, serbuk milo
hot chocolate mix: hot chocolate, hot cocoa mix, drinking chocolate, 热巧克力粉
malted milk powder: horlicks, ovaltine, 好立克, 阿华田
sprinkle: rainbow sprinkle, 彩糖针, 糖珠
caramel: caramel sauce, caramel candy, dulce de leche, 焦糖, 焦糖酱
toffee: butterscotch, toffee bit, 太妃糖
candy: 糖果, qq糖, 水果糖, 跳跳糖, 软糖, jelly bean, gummy bear, gummy, gula gula
milk candy: 奶糖, 大白兔奶糖
marshmallow: mini marshmallow, 棉花糖
marshmallow fluff: marshmallow creme
gelatin: gelatine, gelatin powder, gelatine powder, gelatin sheet, 吉利丁, 吉利丁片, 吉利丁粉, 明胶, 明胶粉, 鱼胶, 鱼胶粉, 鱼胶片
jelly powder: jello, jell o, jelly crystal, 果冻粉, 白凉粉
jelly: 果冻
pudding mix: instant pudding, instant pudding mix, vanilla pudding, vanilla pudding mix, chocolate pudding, chocolate pudding mix, 布丁粉
agar: agar agar, agar powder, agar agar powder, 琼脂, 寒天, 寒天粉, 燕菜, 菜燕, serbuk agar agar
grass jelly: 仙草, cincau
grass jelly|starch jelly: 凉粉
ice jelly: 冰粉, 冰粉粉, 冰粉籽
honey: 蜂蜜, 蜜糖, madu
maple syrup: pure maple syrup, pancake syrup, 枫糖浆, 枫糖
golden syrup: 转化糖浆
corn syrup: light corn syrup, glucose syrup, 玉米糖浆, 葡萄糖浆
agave: agave nectar, agave syrup
maltose: brown rice syrup, rice syrup, 麦芽糖, 水饴
molasses: treacle, 糖蜜
gula melaka: palm sugar, coconut sugar, 椰糖, 棕榈糖, 马六甲椰糖
jam: preserve, 果酱, jem
jam~strawberry: strawberry jam, strawberry preserve, 草莓酱, 草莓果酱
jam~blueberry: blueberry jam, 蓝莓酱, 蓝莓果酱
jam~raspberry: raspberry jam, raspberry preserve, 树莓酱
jam~marmalade: marmalade, orange marmalade
kaya: kaya jam, 咖椰, 咖椰酱
nut: mixed nut, 坚果, 混合坚果, 果仁
nut/peanut: peanut, roasted peanut, 花生, 花生米, 花生仁, 熟花生, 熟花生米, 花生碎, kacang tanah
nut/walnut: walnut, 核桃, 核桃仁
nut/pecan: pecan, 碧根果, 山核桃
nut/almond: almond, flaked almond, slivered almond, sliced almond, 杏仁, 杏仁片, 巴旦木, badam
nut/cashew: cashew, 腰果, gajus
nut/pistachio: pistachio, 开心果
nut/hazelnut: hazelnut, 榛子
nut/pine nut: pine nut, 松子, 松仁, 松子仁
nut/macadamia: macadamia, macadamia nut, 夏威夷果
candlenut: 石栗, buah keras
chestnut: 栗子, 板栗
peanut powder: 花生粉
peanut butter: 花生酱
almond butter: nut butter, cashew butter, 杏仁酱
cookie butter: biscoff spread
cocoa butter: 可可脂
sesame seed: sesame, toasted sesame seed, 芝麻, 熟芝麻, bijan
sesame seed~white: white sesame seed, 白芝麻, 熟白芝麻, 白熟芝麻
sesame seed~black: black sesame seed, 黑芝麻, 熟黑芝麻
sesame paste: tahini, 芝麻酱, 麻酱
black sesame paste: black sesame powder, 黑芝麻酱, 黑芝麻糊, 黑芝麻粉
chia seed: 奇亚籽
flaxseed: flax seed, flax, ground flax, flax meal, flaxseed meal, linseed, 亚麻籽, 亚麻籽粉
hemp seed: hemp heart
poppy seed: 罂粟籽
pumpkin seed: pepita, 南瓜子, 南瓜籽, 南瓜子仁
sunflower seed: 葵花籽, 葵花子, 瓜子, 瓜子仁
protein powder: whey, whey protein, vanilla protein powder, chocolate protein powder, 蛋白粉
bean: mixed bean
bean/kidney: kidney bean, red kidney bean, dark red kidney bean, 红腰豆, 红芸豆
bean/pinto: pinto bean, borlotti bean, 花豆
bean/black: black bean, black turtle bean, 黑豆, 黑豆罐头
bean/white: white bean, cannellini bean, great northern bean, navy bean, haricot bean, 白芸豆, 白豆
bean/butter: butter bean, lima bean
baked bean: 焗豆, 茄汁焗豆
refried bean
chili bean
chickpea: garbanzo, garbanzo bean, 鹰嘴豆, kacang kuda
black eyed pea: black eyed bean, 眉豆
hummus: 鹰嘴豆泥
lentil: dal, dhal, toor dal, urad dal, 小扁豆, 兵豆
lentil~red: red lentil, masoor, masoor dal, 红扁豆
lentil~green: green lentil, brown lentil, black lentil
split pea: yellow split pea, green split pea, chana dal
red bean: adzuki bean, azuki bean, 红豆, 赤小豆, 赤豆
red bean paste: 豆沙, 红豆沙, 红豆馅, 红豆泥
mung bean: 绿豆, kacang hijau
mung bean~split: split mung bean, moong dal, mung dal, 去皮绿豆, 绿豆仁, 绿豆瓣
soybean: soya bean, 黄豆, 大豆, kacang soya
starch jelly: 凉皮, 川北凉粉, 绿豆凉粉
stock: broth, bone broth, 高汤, 上汤, 骨汤, 肉汤, stok
stock~chicken: chicken stock, chicken broth, turkey stock, turkey broth, 鸡汤, 清鸡汤, 鲜鸡汤, stok ayam
stock~beef: beef stock, beef broth, 牛骨汤, 牛肉高汤, 牛肉汤
stock~pork: pork stock, 猪骨汤, 排骨汤, 大骨汤, 骨头汤
stock~vegetable: vegetable stock, vegetable broth, veggie stock, veggie broth, veg stock, mushroom stock, 蔬菜高汤
stock~fish: fish stock, seafood stock, clam juice, 鱼汤
stock~cube: maggi cube, bouillon, bouillon cube, bouillon powder, stock cube, stock powder, chicken bouillon, chicken stock cube, chicken stock powder, beef bouillon, 浓汤宝, 高汤块, 鸡汤块, kiub ayam, kiub ikan bilis, serbuk stok ayam
dashi: dashi stock, dashi powder, hondashi, 日式高汤, 出汁
cream of mushroom soup
cream of chicken soup
ketchup: tomato ketchup, 番茄酱, 番茄沙司, 茄汁, sos tomato
tomato sauce: marinara, marinara sauce, pasta sauce, spaghetti sauce, 意面酱, 意大利面酱
tomato sauce~pizza: pizza sauce, 披萨酱
enchilada sauce
salsa: pico de gallo, chunky salsa, salsa verde
pesto: basil pesto, 青酱, 罗勒酱
mayonnaise: mayo, kewpie, kewpie mayonnaise, kewpie mayo, japanese mayo, miracle whip, 蛋黄酱, 美乃滋, 沙拉酱, 丘比沙拉酱, mayonis
salad dressing: 沙拉汁
salad dressing/ranch: ranch, ranch dressing
salad dressing/blue cheese: blue cheese dressing
salad dressing/italian: italian dressing, vinaigrette, 油醋汁
salad dressing/caesar: caesar dressing
salad dressing/thousand island: thousand island dressing, 千岛酱
salad dressing/sesame: sesame dressing, 焙煎芝麻沙拉汁
mustard: yellow mustard, 芥末酱, 黄芥末, 黄芥末酱, mustard sauce
mustard~dijon: dijon, dijon mustard, 第戎芥末
mustard~wholegrain: wholegrain mustard, stone ground mustard, whole grain mustard, grainy mustard, 芥末籽酱
wasabi: wasabi paste, 青芥末, 山葵, 辣根酱
wasabi|mustard: 芥末
barbecue sauce: bbq sauce, barbeque sauce, 烧烤酱, 烤肉酱
worcestershire sauce: worcestershire, 伍斯特酱, 伍斯特沙司, 喼汁, 辣酱油
hot sauce: chili sauce, chilli sauce, 辣椒酱, 辣酱, 辣沙司, 桂林辣椒酱, sos cili
xo sauce: xo酱
hot sauce~garlic: chili garlic sauce, chilli garlic sauce, 蒜蓉辣酱, 蒜蓉辣椒酱
hot sauce~sriracha: sriracha, sriracha sauce, 是拉差, 是拉差辣椒酱
hot sauce~tabasco: tabasco, tabasco sauce, buffalo sauce, 塔巴斯科
sweet chilli sauce: sweet chili sauce, 甜辣酱, 泰式甜辣酱, sos cili manis
chilli paste: chili paste, chile paste, cili boh, cili giling, 辣椒膏
sambal: sambal oelek, sambal tumis, 参巴, 参巴酱, 叁巴, 叁巴酱
garlic sauce: 蒜蓉酱
chilli crisp: chili crisp, chili crisp sauce, chilli crisp sauce, crispy chilli oil, crispy chili oil, lao gan ma, 老干妈, 老干妈豆豉, 油辣椒, 香辣酱, 豆豉辣酱, 辣酱油豆豉
fish sauce: 鱼露, sos ikan
shrimp paste: 虾酱, 虾膏, prawn paste
shrimp paste~belacan: belacan, 峇拉煎, 马拉盏, 马来盏
hae ko: petis udang, 黑虾膏, 虾膏酱
hoisin sauce: hoisin, 海鲜酱
chu hou paste: 柱侯酱, 柱候酱
char siu sauce: 叉烧酱
black pepper sauce: 黑椒酱, 黑胡椒酱, 黑椒汁
teriyaki sauce: teriyaki, 照烧汁, 照烧酱
eel sauce: unagi sauce, 蒲烧汁, 鳗鱼汁
plum sauce: 酸梅酱, 梅子酱, 苏梅酱
bean paste: doubanjiang, chili bean paste, chilli bean paste, broad bean paste, 豆瓣酱, 豆瓣, 郫县豆瓣, 郫县豆瓣酱, 红油豆瓣, 红油豆瓣酱, 红油瓣酱
sweet bean sauce: sweet bean paste, 甜面酱, 甜酱
soybean paste: 黄豆酱, 大酱, 东北大酱, 黄酱, 干黄酱, 豆酱, 面豉, taucu, taucheo
soybean paste~doenjang: doenjang, 韩式大酱
black bean sauce: fermented black bean, black bean garlic sauce, 豆豉, 豆豉酱, 黑豆豉, 豆鼓
gochujang: korean chili paste, 韩式辣酱, 韩式辣椒酱, 韩国辣酱
gochugaru: korean chili flake, korean chili powder, korean red pepper flake, 韩式辣椒粉, 韩国辣椒粉, 韩式辣椒面
miso: miso paste, 味噌, 味增, 味噌酱
miso~white: white miso, white miso paste, 白味噌
miso~red: red miso, red miso paste, 红味噌, 赤味噌
fermented tofu: fermented bean curd, fermented beancurd, white fermented bean curd, 腐乳, 豆腐乳, 白腐乳, 腐乳汁
fermented tofu~red: red fermented bean curd, red fermented beancurd, red fermented tofu, 南乳, 红腐乳, 南腐乳, 红豆腐乳, 南乳汁
shacha sauce: sa cha sauce, 沙茶酱, 沙茶
satay sauce: peanut sauce, 沙嗲酱, 沙爹酱, kuah kacang
curry paste: 咖喱酱, 咖喱膏, pes kari
curry paste/red: red curry paste, thai red curry paste, 红咖喱酱
curry paste/green: green curry paste, thai green curry paste, 绿咖喱酱
curry paste/yellow: yellow curry paste, 黄咖喱酱
curry roux: curry cube, curry block, 咖喱块, 咖喱
tom yam paste: tom yum paste, 冬炎酱, 东炎酱, 冬炎膏, 冬阴功酱, 冬阴功料, pes tomyam
laksa paste: 叻沙酱, 叻沙膏, pes laksa
rendang paste: 仁当酱, pes rendang
hotpot base: hot pot base, hotpot soup base, 火锅底料, 火锅料, 麻辣烫底料, 冒菜底料, 麻辣香锅底料
bak kut teh spice: bak kut teh, 肉骨茶, 肉骨茶包, 肉骨茶料
pickled chilli: pickled chili, pickled jalapeno, 泡椒, 泡辣椒, 红泡椒, 酸辣椒, 野山椒
chopped pickled chilli: 剁椒, 剁辣椒, 剁椒酱
chipotle: chipotle in adobo, chipotle pepper, chipotle chile, chipotle chili, chipotle pepper in adobo sauce, chipotle chile in adobo sauce, adobo sauce
pickled mustard green: 酸菜, 咸酸菜, 潮州咸菜, kiam chye
zha cai: 榨菜, 榨菜丝, 涪陵榨菜
mei cai: 梅菜, 梅干菜, 梅菜干, 霉干菜
xue cai: 雪菜, 雪里蕻, 雪里红
dong cai: 冬菜
yacai: 碎米芽菜, 宜宾芽菜
olive vegetable: 橄榄菜
pickled long bean: 酸豆角, 酸豇豆, 泡豇豆
pickled radish: 泡萝卜, 酸萝卜, 腌萝卜
preserved radish: 萝卜干, 菜脯, chai poh
pickled vegetable: 咸菜, 酱菜, 腌菜
kimchi: 泡菜, 韩式泡菜, 辣白菜
sauerkraut
pickle: gherkin, dill pickle, pickled cucumber, bread and butter pickle, 酸黄瓜, 腌黄瓜
pickle juice: 酸黄瓜汁
olive: 橄榄, zaitun
olive~black: black olive, kalamata olive, 黑橄榄
olive~green: green olive, 绿橄榄, 青橄榄
caper: 刺山柑, 酸豆
tamarind: tamarind paste, tamarind juice, 罗望子, 酸角, 亚参, 亚参膏, 亚参汁, asam, asam jawa, air asam
tamarind slice: 亚参片, asam keping, asam gelugor
beer: lager, ale, stout, guinness, 啤酒, 黑啤酒
white wine: dry white wine, 白葡萄酒, 干白
sparkling wine: prosecco, champagne, 香槟, 起泡酒
red wine: dry red wine, 红酒, 红葡萄酒, 干红, 葡萄酒
fortified wine: sherry, dry sherry, marsala, marsala wine, port, vermouth, 雪莉酒, 马沙拉酒
rum: white rum, dark rum, 朗姆酒, 朗姆, 白朗姆, 黑朗姆, 白朗姆酒, 黑朗姆酒, 金朗姆酒
brandy: cognac, 白兰地, 白兰地酒, 干邑
vodka: 伏特加
whisky: whiskey, bourbon, 威士忌, 波本威士忌
gin: 金酒, 琴酒
tequila: 龙舌兰, 龙舌兰酒
liqueur: liquor, 力娇酒, 利口酒, 甜酒
liqueur/orange: triple sec, cointreau, grand marnier, orange liqueur, 君度, 橙味甜酒
liqueur/coffee: kahlua, coffee liqueur, 咖啡酒, 咖啡力娇酒
liqueur/irish cream: baileys, irish cream, 百利甜, 百利甜酒
liqueur/amaretto: amaretto
liqueur/limoncello: limoncello
sake: 清酒, 日本清酒
soju: 韩国烧酒
mirin: 味淋, 味醂
fruit wine: 果酒, 梅酒
cola: coke, 可乐, 可口可乐, 百事可乐
soft drink: sprite, 7up, 7 up, lemonade, lemon lime soda, 雪碧, 七喜, 汽水
ginger ale: ginger beer
root beer
soda water: sparkling water, club soda, soda, 苏打水, 气泡水, 苏打气泡水
soda water~tonic: tonic water, tonic, 汤力水
tea: tea bag, 茶, 茶叶, 茶包, teh
tea/black: black tea, black tea bag, earl grey, 红茶, 红茶包
tea/green: green tea, green tea bag, 绿茶, 茉莉绿茶, 龙井
tea/oolong: oolong, oolong tea, 乌龙茶, 铁观音
tea/pu'er: 普洱, 普洱茶
tea/jasmine: jasmine tea, 茉莉花茶
chrysanthemum: chrysanthemum tea, 菊花, 菊花茶
rose petal: dried rose, 玫瑰花, 干玫瑰
osmanthus: 桂花, 干桂花, 糖桂花, 桂花酱
flower water: rose water, rosewater, orange blossom water, 玫瑰水
coffee: instant coffee, brewed coffee, coffee powder, ground coffee, coffee ground, coffee bean, espresso powder, instant espresso powder, 咖啡, 咖啡粉, 咖啡豆, 速溶咖啡, kopi
coffee~espresso: espresso, cold brew, 浓缩咖啡, 咖啡液
popcorn: 爆米花
popcorn kernel: popping corn, 爆裂玉米
cereal: 谷物, bijirin
cereal/rice: rice krispies, rice cereal, crispy rice cereal
cereal/cornflake: cornflake, corn flake, 玉米片
cereal/granola: granola, muesli
nutritional yeast: nutritional yeast flake, yeast flake
yeast extract: marmite, vegemite, bovril
liquid smoke
`

// What a kitchen is taken to have, so that nobody has to write it down. The first
// few go without saying; a recipe's others are worth a mention.
export const BASIC = `
salt: 盐, 食盐, 食用盐, 海盐, 粗盐, 细盐, 精盐, 玫瑰盐, sea salt, kosher salt, table salt, salt flake, garam
sugar: 糖, 白糖, 砂糖, 白砂糖, 细砂糖, 赤砂糖, 细糖, 粗糖, 幼糖, 蔗糖, 方糖, 绵白糖, 红糖, 黑糖, 冰糖, 片糖, 糖粉, 黄糖, 糖浆, 糖水, 果糖, 木糖醇, 赤藓糖醇, brown sugar, icing sugar, powdered sugar, simple syrup, sugar syrup, sweetener, stevia, erythritol, 代糖, 零卡糖, gula, gula pasir
water: 水, 清水, 开水, 热水, 温水, 冷水, 凉水, 冰水, 冰块, 冰, 沸水, 滚水, 饮用水, 纯净水, 矿泉水, 凉白开, 白开水, 盐水, 葱姜水, 葱姜花椒水, 花椒水, 淘米水, 煮面水, 面汤, 香菇水, ice, ice cube, ice water, air, ais
oil: 油, 食用油, 植物油, 花生油, 菜籽油, 菜油, 玉米油, 葵花籽油, 大豆油, 豆油, 色拉油, 调和油, 橄榄油, 炒菜油, 炸油, 底油, 猪油, lard, shortening, cooking spray, olive oil, vegetable oil, canola oil, tallow, 牛油果油, avocado oil, sunflower oil, peanut oil, coconut oil, 椰子油, minyak, minyak masak, 沙拉油
pepper: black pepper, white pepper, peppercorn, 胡椒, 胡椒粉, 胡椒面, 胡椒碎, 黑胡椒, 白胡椒, 黑胡椒粉, 白胡椒粉, 黑胡椒碎, 黑胡椒粒, pepper corn, 黑椒, 黑椒粉, 黑椒碎, lada, lada hitam, lada putih, lada sulah
soy sauce: soya sauce, light soy sauce, dark soy sauce, tamari, shoyu, 酱油, 生抽, 老抽, 味极鲜, 蒸鱼豉油, 豉油, 豉汁, 头抽, 鲜酱油, 生抽酱油, 老抽酱油, 一品鲜, kicap, coconut aminos, liquid aminos, 美极鲜, 美极鲜味汁, 鲜味汁, 黑酱油, 酱青, 酱油膏, 红烧酱油, kecap, kicap pekat, kicap manis, kecap manis
vinegar: 醋, 陈醋, 香醋, 白醋, 米醋, 老陈醋, 镇江香醋, 黑醋, rice vinegar, wine vinegar, white wine vinegar, red wine vinegar, cider vinegar, balsamic vinegar, balsamic, cuka
flour: 面粉, 白面, 中筋面粉, 低筋面粉, 高筋面粉, 中筋粉, 低筋粉, 高筋粉, 低粉, 高粉, 中粉, 普通面粉, 小麦粉, 自发粉, 自发面粉, 全麦粉, 全麦面粉, all purpose flour, plain flour, bread flour, cake flour, self raising flour, 面包粉, 蛋糕粉, 饺子粉, pastry flour, wheat flour, whole wheat flour, tepung, tepung gandum, tepung naik sendiri
starch: cornstarch, cornflour, corn starch, corn flour, potato starch, tapioca, tapioca starch, tapioca flour, arrowroot, arrowroot powder, 淀粉, 生粉, 玉米淀粉, 土豆淀粉, 红薯淀粉, 地瓜粉, 木薯粉, 木薯淀粉, 太白粉, 水淀粉, 芡粉, 芡汁, 粟粉, 鹰粟粉, 澄粉, 澄面, 风车粉, 薯粉, 粟米粉, 玉米粉, tepung jagung, tepung ubi, tepung kanji
`
export const STAPLES = `
cooking wine: shaoxing wine, shaohsing wine, chinese cooking wine, rice wine, 料酒, 黄酒, 米酒, 绍兴酒, 绍酒, 花雕, 花雕酒, 加饭酒, 白酒, 高度白酒, 酒, 烧酒, 二锅头, 三花酒, 玫瑰露酒
oyster sauce: 蚝油, 耗油, 素蚝油, sos tiram
sesame oil: toasted sesame oil, 香油, 芝麻油, 芝麻香油, 麻油, 胡麻油, minyak bijan
flavoured oil: chili oil, chilli oil, truffle oil, 辣椒油, 红油, 花椒油, 藤椒油, 油泼辣子, 辣子油, 葱油, 蒜油, 鸡油, 芥末油, bacon fat, bacon grease, duck fat, beef fat, goose fat, chicken fat, schmaltz
baking powder: 泡打粉, 发酵粉, 双效泡打粉, cream of tartar, 塔塔粉, serbuk penaik
baking soda: bicarbonate of soda, bicarb, bicarb soda, sodium bicarbonate, 小苏打, 苏打粉, 食用碱, 碱面粉, 碱水, 枧水, soda bikarbonat
yeast: active dry yeast, instant yeast, dry yeast, 酵母, 酵母粉, 干酵母, yis
vanilla: vanilla extract, vanilla essence, vanilla bean, vanilla bean paste, vanilla paste, vanilla powder, vanilla bean powder, vanilla sugar, extract, essence, 香草精, 香草荚, 香草籽, 香草膏, almond extract, lemon extract, 香草, 香草粉, 香草糖, 香草油
spice: 沙姜, 沙姜粉, 山奈, 白芷, 白蔻, 砂仁, 良姜, 料包, 香料包, 卤料, 卤料包, 卤水, 炖肉料, crushed red pepper, crushed red pepper flake, red pepper flake, pepper flake, 辣椒籽, food coloring, food colouring, food color, 食用色素, 色素, cayenne, cayenne pepper, chili flake, chilli flake, chile flake, thyme, thyme leaf, thyme sprig, rosemary, oregano, sage, marjoram, tarragon, bay leaf, herb, italian herb, mixed herb, garlic powder, onion powder, ginger powder, chili powder, chilli powder, chile powder, curry powder, mustard powder, dry mustard, ground mustard, mustard seed, chicken powder, chicken seasoning powder, mushroom powder, mushroom seasoning, msg, ajinomoto, garam masala, kashmiri powder, fenugreek, fenugreek leaf, fenugreek seed, methi, nigella seed, 葫芦巴, 葫芦巴叶, 葫芦巴籽, five spice, rub, spice rub, dry rub, taco seasoning, turmeric, turmeric powder, coriander powder, coriander seed, fennel seed, celery seed, dill seed, dill weed, 味精, 味素, 鸡精, 鸡粉, 鸡汁, 蘑菇精, 蘑菇粉, 菇粉, 姜黄, 姜黄粉, 黄姜粉, 香菜粉, 芫荽粉, 香菜籽, 小豆蔻, 小豆蔻粉, 豆蔻粉, 香料, 香料粉, 椒盐, 椒盐粉, 麻辣鲜, 草寇, 撒料, 烧烤料, 咖喱粉, 辣椒面, 辣椒粉, 辣椒碎, 干辣椒, 干红辣椒, 干线椒, 干小米椒, 干红椒, 红椒粉, 甜椒粉, 卤包, ground red pepper, 椒面, 花椒面, 孜然面, 藤椒, rempah, kunyit, serbuk kunyit, serbuk kari, serbuk kari ikan, serbuk kari daging, serbuk kari ayam, serbuk cili, cili kering, ketumbar, serbuk ketumbar, jintan, bunga lawang, kayu manis, bunga cengkih, buah pelaga, serbuk perasa
`
