// The words a step is told with, in what has nothing else to tell it by: a message,
// or a page without the headings of a recipe.

// What a step says to do. Chinese has it anywhere in the line, as a word that's
// not in the name of a food; other languages at the start of it.
export const DOES = new RegExp([
  String.raw`切(?:[成块塊片丝絲丁段碎末好开開薄]|[，,。]|$)|撕|洗[净淨干乾]|去[皮骨籽核壳殼蒂]|打[散匀勻发發]|拌[匀勻入好]|[搅攪]|翻[炒拌面]|炒[匀勻香熟至到软軟散出干乾一]|爆香|煸|[煎炸][至到成熟香]|[煮熬炖燉焖燜][至到开開沸熟软軟成烂爛约約\d]|[蒸烤][至到熟约約\d]|烧[开開热熱]|燒[开開热熱]|热[锅鍋油]|熱[锅鍋油]|[起下出冷]锅|[起下出冷]鍋|装盘|裝盤|[倒放加]入|放[油盐鹽糖水]|[下倒]油|加[盐鹽水糖油点點上]|焯|汆|过[筛篩水]|過[筛篩水]|盖[上好]|蓋[上好]|腌[制製\d]|醃[制製\d]|泡[水软軟发發]|[沥瀝][干乾]|捞|撈|盛[出起]|关火|關火|[大中小]火|收汁|勾芡|撒[上些在]|淋[上入在]|放[在到进進]|[浇澆]|[铺鋪][上在]|放[凉涼]|冷[藏冻凍却卻]|[预預][热熱]|即可|搞定|[备備]用|分[钟鐘]|小[时時]|一下|就(?:可以|好|行)|(?:^|[，,])(?:先|再|然后|然後|接着|最后|最後|首先|之后|之後|另起|等|把|将|將|用(?!料)|继续|直到)`,
  String.raw`^[^\p{L}\d]*(?:then|now|next|first(?:ly)?|finally|meanwhile|lastly|once|when|while|after|until|in an? |in the (?:morning|meantime|end|(?:[\p{L}-]+ ){0,3}(?:bowl|pan|pot|skillet|saucepan|wok|mixer|blender|processor|jug))|the next (?:day|morning)|(?:just |right )?before (?:serving|you)|at the end|into |using |with an? |(?:very |quickly |gently |slowly |carefully )*(?:add|adjust|allow|arrange|assembl(?:e|ing)|bake|baste|beat|begin|blanch|blend|blitz|boil|braise|bring|broil|brown the|brush|check|chill|chop|coat|combine|continue|cook|cool|cover|crack|crush|cut|decorate|deep-?fry|defrost|deglaze|dice|dip|discard|dissolve|divide|do not|don['’]t|drain|dredge|drizzle|drop|dust|fill|finish|flatten|flip|fluff|fold|form|freeze|fry|garnish|gather|get|gradually|grate|grease|grill|grind|heat|increase|insert|invert|keep|knead|ladle|lay|layer|leave|let|lift|line|lower|mak(?:e|ing)|marinate|mash|measure|melt|microwave|mix|open|pan-?(?:fry|roast|sear)|pat|peel|pipe|place|poach|pop|pour|pre-?heat|prepar(?:e|ing)|press|prick|process|pulse|push|put|reduce|refrigerate|remove|repeat|reserve|rest|return|rinse|roll|rub the|sauté|saute|scatter|scoop|scramble|scrape|sear|season|separate|serve|set|shake|shape|shred|sieve|sift|simmer|skim|slice|smash|soak|soften|spoon|spray|spread the|sprinkle|squeeze|start|steam|steep|stir(?:-?fry)?|store|strain|stretch|stuff|sweat|swirl|take|taste|tear|thicken|thread|tip|top with|toss|transfer|trim|turn|unroll|use|wait|warm|wash|whip|whisk|whizz|wipe|wrap|(?:caramelize|char|core|cream|crisp|crumble|cube|debone|glaze|halve|juice|mince|pick|plate|pound|quarter|sandwich|scale|score|split|toast|zest) (?:the|together|up|your|each|both|all)))(?!\p{L}|-\p{L}| of\b| or two\b)`,
  String.raw`^[^\p{L}\d]*(?:mula|kemudian|akhir|setelah|apabila|goreng|tumis|masuk|masukkan|kacau|gaul|potong|hiris|rebus|kukus|bakar|panaskan|campur|campurkan|tambah|tambahkan|hidangkan|angkat|toskan|ketepikan|perap|perapkan|cincang|kisar|tuang|tuangkan|letak|letakkan|biarkan|basuh|rendam|uli|canai|ratakan|sejukkan|tutup|kecilkan|sapu|tabur|taburkan|didihkan|bersihkan|sediakan|pukul|ayak|adun)\b`,
].join('|'), 'iu')

// Something to do for all the amount in it: Cut into 6 slices, 加水500ml, 分成8份,
// 红豆提前一晚泡水.
// Not 加盐黄油 50克, nor a dip: 2 tbsp of this, 1 of that.
export const ORDER = new RegExp([
  String.raw`^[^\p{L}\d]*(?:(?:再|先|然后|然後|接着|接著|最后|最後|锅[中里]|鍋[中裡]|碗[中里裡])[，,]?)*(?:[加倒放打下撒淋拌混舀]入|撒(?![尿子])|淋|倒(?!挂)|预热|預熱|烤箱|放(?![养養山牧])|加(?![碘钙鈣州拿工]|[盐鹽糖](?:黄油|黃油|牛油|炼|煉|豆|酸|奶)))`,
  String.raw`(?:[切分揉擀搓做捏剪包]成|^[^\p{L}\d]*[切打煎煮蒸烤炒炸])\s*[约約]?\s*(?:\d|[半一二两兩三四五六七八九十][个個份块塊片段条條张張])`,
  String.raw`^[^\d(（,，:：]{0,8}提[前早](?!.*的)`, String.raw`(?:[后後]|[水油锅鍋][开開热熱滚滾])[，,]?再?[加放倒下打撒]`, String.raw`^[^\p{L}\d]*(?:准备|準備)好?(?:所有|全部)?(?:食材|材料)`, String.raw`^[^\p{L}\d]*(?:fan |hot )?oven[\s:]*(?:to |at |on )?\d`,
].join('|'), 'iu')
