// Tells what a name is from the words in it: an ingredient's aisle, a dish's
// kind.

// The words are in simplified characters: each with its traditional one before it.
const SIMPLIFIED = new Map((
  '乾干 優优 凍冻 參参 圓圆 團团 堅坚 塊块 壽寿 孃娘 層层 帶带 張张 懶懒 捲卷 撻挞 東东 梘枧 條条 棗枣 極极 樂乐 檸柠 歐欧 殺杀 氣气 涼凉 湯汤 滷卤 漢汉 漿浆 烏乌 ' +
  '無无 煉炼 熱热 燒烧 燙烫 獅狮 瑤瑶 瑪玛 筍笋 籠笼 粵粤 糉粽 糰团 紅红 紹绍 絲丝 綠绿 線线 羅罗 腳脚 腸肠 膠胶 臘腊 興兴 莢荚 華华 葉叶 蒔莳 蓮莲 蔔卜 蔘参 蔥葱 ' +
  '蔭荫 蕃番 薈荟 薑姜 薩萨 薺荠 藥药 蘆芦 蘇苏 蘭兰 蘿萝 蜆蚬 蝦虾 蟶蛏 蠔蚝 蠣蛎 蠶蚕 裏里 裝装 裡里 調调 諾诺 豬猪 貝贝 費费 貼贴 賣卖 賽赛 車车 鄉乡 醃腌 醣糖 ' +
  '醬酱 釀酿 釐厘 鈴铃 銀银 鍋锅 鐵铁 開开 關关 陰阴 陳陈 隊队 雞鸡 雲云 電电 韓韩 頌颂 頭头 風风 飩饨 飯饭 飲饮 餃饺 餅饼 餈糍 餛馄 餬糊 饃馍 饅馒 馬马 驢驴 鬆松 ' +
  '魚鱼 鮑鲍 鮮鲜 鴨鸭 鴿鸽 鵝鹅 鵪鹌 鶉鹑 鷄鸡 鹵卤 鹼碱 鹽盐 麗丽 麥麦 麪面 麵面 黃黄 齋斋 龍龙 龜龟 亞亚 兒儿 內内 淨净 鳳凤 劍剑 動动 雙双 發发 後后 鹹咸 圍围 ' +
  '國国 殼壳 奧奥 寶宝 寬宽 對对 爾尔 庫库 異异 時时 雜杂 來来 楓枫 慄栗 欖榄 櫻樱 濃浓 澱淀 溫温 滾滚 燉炖 點点 獼猕 窩窝 籮箩 秈籼 純纯 細细 結结 絞绞 絹绢 綿绵 ' +
  '縮缩 臟脏 脫脱 節节 蕓芸 莧苋 蘋苹 荊荆 蕎荞 蓀荪 萵莴 藍蓝 螄蛳 貢贡 貽贻 軟软 達达 錦锦 鎮镇 長长 陽阳 須须 鬚须 飛飞 飴饴 餡馅 饢馕 魷鱿 魯鲁 鱸鲈 鮭鲑 鰱鲢 ' +
  '鰹鲣 鯉鲤 鯽鲫 鯖鲭 鯧鲳 鯰鲶 鯷鳀 鯿鳊 鱈鳕 鰻鳗 鱅鳙 鱖鳜 鱔鳝 麩麸 紙纸 鴻鸿 鮪鲔 鯛鲷 櫛栉'
).split(' ').map((pair) => [pair[0], pair[1]]))

// Small letters, without accents, dashes or traditional characters.
export const plainly = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[\s/-]+/g, ' ').replace(/[\u4e00-\u9fff]/g, (c) => SIMPLIFIED.get(c) ?? c).trim()

// Whether the text is between two letters of one word there: an eggplant is no
// egg. (Chinese has no spaces to go by, and needs none.)
const isLetter = (code: number) => code > 96 && code < 123
const insideWord = (text: string, at: number) => isLetter(text.charCodeAt(at - 1)) && isLetter(text.charCodeAt(at))

// From lists of words with commas between them, each under what they are: looks
// up the last of them in a text (written plainly), as that's what the thing is:
// chicken stock is stock, and 番茄酱 is 酱. Of those that end together it's the
// longest: ice cream isn't cream, nor 玉米 米. So a general word (酱, sauce)
// covers most of its kind, and only the exceptions need listing. `before` is what
// comes before that word, and `after` what does after it.
export function lastOf<Kind extends string>(lists: Record<Kind, string>): (text: string) => { kind: Kind; before: string; after: string } | undefined {
  const words = new Map<string, Kind>()
  for (const kind in lists) for (const word of lists[kind].split(',')) words.set(word.trim(), kind)
  // Their plurals too, but for one listed as something else: pepper is a spice,
  // peppers are vegetables.
  for (const [word, kind] of [...words]) {
    for (const plural of [word + 's', word + 'es', word.replace(/y$/, 'ies'), word.replace(/f$/, 'ves')]) {
      if (!words.has(plural)) words.set(plural, kind)
    }
  }
  const longest = Math.max(...[...words.keys()].map((word) => word.length))
  return (text) => {
    for (let end = text.length; end > 0; end--) {
      if (insideWord(text, end)) continue
      for (let start = Math.max(0, end - longest); start < end; start++) {
        const kind = insideWord(text, start) ? undefined : words.get(text.slice(start, end))
        if (kind) return { kind, before: text.slice(0, start), after: text.slice(end) }
      }
    }
  }
}
