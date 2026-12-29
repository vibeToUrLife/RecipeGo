// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { normalizeRecipe } from '@/lib/recipe/normalize'
import { kindOf, writtenRecipe } from '@/lib/recipe/written'

const read = (html: string, title?: string) => {
  const found = writtenRecipe(html, title)
  return found && normalizeRecipe(found, 'https://example.com/')
}

describe('writtenRecipe', () => {
  it('reads what’s under its headings, and nothing around it', () => {
    expect(read(`
      <nav><ul><li>Home</li><li>1 cup of tea with us</li></ul></nav>
      <h1>Pancakes</h1><p>My grandma made these every Sunday, with 3 eggs if we’d been good.</p><p>Serves 4</p>
      <h2>Ingredients</h2><ul><li>200 g flour</li><li>2 eggs</li><li>Salt</li></ul>
      <h2>Method</h2><ol><li>Whisk it all together, then let it rest for half an hour.</li><li>Fry them in butter, one at a time.</li></ol>
      <h2>Notes</h2><ul><li>2 cups of buckwheat flour work as well.</li></ul>
      <h3>3 comments</h3><p>Lovely! I used 3 eggs.</p>
      <footer>1 cup, 2 spoons and a blog</footer>`, 'Pancakes | A Blog')).toMatchObject({
      name: 'Pancakes', servings: 4, ingredients: ['200 g flour', '2 eggs', 'Salt'],
      instructions: ['Whisk it all together, then let it rest for half an hour.', 'Fry them in butter, one at a time.'],
    })
  })

  // Headings that are only bold, a line break after each line.
  it('reads a blog’s', () => {
    expect(read(`<title>小厨娘: 班兰戚风蛋糕</title><h3>班兰戚风蛋糕</h3><div>这个周末做了班兰戚风，家人都喜欢。<br /><br />
      <b>材料A：</b><br />蛋黄 5粒（A蛋）<br />细砂糖 20克<br /><br /><b>材料B：</b><br />蛋白 5粒<br />塔塔粉 1/4茶匙<br /><br />
      <b>做法：</b><br />1）蛋黄加入糖搅拌均匀，加入油和班兰汁拌匀。<br />2）蛋白打至硬性发泡，分三次加入蛋黄糊拌匀。<br />3）以160度烤50分钟。<br /><br />谢谢你的到访！</div>
      <h4>3 条评论:</h4><p>请问要用 1 个多少寸的模具？</p>`, '小厨娘: 班兰戚风蛋糕')).toMatchObject({
      name: '班兰戚风蛋糕', ingredients: ['蛋黄 5粒（A蛋）', '细砂糖 20克', '蛋白 5粒', '塔塔粉 1/4茶匙'],
      instructions: ['蛋黄加入糖搅拌均匀，加入油和班兰汁拌匀。', '蛋白打至硬性发泡，分三次加入蛋黄糊拌匀。', '以160度烤50分钟。'],
    })
  })

  it('reads ingredients and steps that are all on one line', () => {
    expect(read(`<p>主料：鲈鱼1条（约500克）</p><p>调料：姜丝10克，葱丝20克，盐少许</p>
      <p>做法：①鲈鱼洗净，两面划刀，抹盐和姜丝腌10分钟。②水开后上锅蒸8分钟，倒掉盘中的水。③铺上葱丝，再浇上热油即可。</p><p>注意：蒸的时间看鱼的大小。</p>`)).toMatchObject({
      ingredients: ['鲈鱼1条（约500克）', '姜丝10克', '葱丝20克', '盐少许'],
      instructions: ['鲈鱼洗净，两面划刀，抹盐和姜丝腌10分钟。', '水开后上锅蒸8分钟，倒掉盘中的水。', '铺上葱丝，再浇上热油即可。'],
    })
  })

  it('reads Malay', () => {
    expect(read(`<b>Hidangan: 5 orang</b><br/><b>Bahan-bahan :</b><br/>1 ekor ayam - dipotong 12<br/>4 sudu besar cili kisar<br/>Garam secukup rasa<br/>
      <b>Cara-cara :</b><br/>1. Gaul ayam dengan garam, kemudian goreng separuh masak.<br/>2. Tumis cili kisar hingga pecah minyak.<br/>3. Masukkan ayam goreng dan gaul hingga sebati.<br/><br/>Selamat mencuba!`)).toMatchObject({
      servings: 5, ingredients: ['1 ekor ayam - dipotong 12', '4 sudu besar cili kisar', 'Garam secukup rasa'],
      instructions: ['Gaul ayam dengan garam, kemudian goreng separuh masak.', 'Tumis cili kisar hingga pecah minyak.', 'Masukkan ayam goreng dan gaul hingga sebati.'],
    })
  })

  it('keeps a step with the same in another language under it', () => {
    expect(read(`<p><b>材料 Ingredients：</b></p><p>300克 面粉 flour<br />180毫升 热水 hot water</p><p><b>做法 Directions：</b></p>
      <p>1. 把热水倒入面粉，揉成面团。<br />Pour the water into the flour and knead.</p><p>2. 擀薄，两面煎至金黄。<br />Roll it out and fry until golden.</p>`)?.instructions)
      .toEqual(['把热水倒入面粉，揉成面团。 Pour the water into the flour and knead.', '擀薄，两面煎至金黄。 Roll it out and fry until golden.'])
  })

  it('reads the rows of a table, with one ingredient to each or more', () => {
    expect(read(`<h1>番茄炒蛋</h1><h2>用料</h2><table><tr><td colspan="2">主料</td></tr><tr><td><span>番茄</span><span>2个</span></td><td><span>鸡蛋</span><span>3个</span></td></tr>
      <tr><td>盐</td><td>1茶匙</td></tr></table><h2>番茄炒蛋的做法</h2><p>步骤1</p><div>番茄切块，鸡蛋打散，加少许盐。</div><p>步骤2</p><div>热锅下油，倒入蛋液，下番茄炒软。</div>`)).toMatchObject({
      ingredients: ['番茄 2个', '鸡蛋 3个', '盐 1茶匙'], instructions: ['番茄切块，鸡蛋打散，加少许盐。', '热锅下油，倒入蛋液，下番茄炒软。'],
    })
  })

  // Nothing says so, but the amounts and the numbers do.
  it('finds one without headings', () => {
    const steps = `<div>1</div><div>西兰花切成小朵，用盐水泡十分钟，洗净。</div><div>2</div><div>水开后把西兰花焯水一分钟，捞出过冷水。</div><div>3</div><div>热油爆香蒜末，放入西兰花大火快炒。</div>`
    const amounts = '<div>西兰花</div><div>1棵</div><div>大蒜</div><div>5瓣</div><div>盐</div><div>适量</div><div>蚝油</div><div>1勺</div>'
    expect(read(`<h1>蒜蓉西兰花</h1><div>清爽好吃</div>${amounts}${steps}<div>返回首页</div>`)).toMatchObject({
      ingredients: ['西兰花 1棵', '大蒜 5瓣', '盐 适量', '蚝油 1勺'],
      instructions: ['西兰花切成小朵，用盐水泡十分钟，洗净。', '水开后把西兰花焯水一分钟，捞出过冷水。', '热油爆香蒜末，放入西兰花大火快炒。'],
    })
    expect(read(`<h1>价目表</h1>${amounts}`)).toBeNull() // only a list with amounts, which much else has
  })

  const STEPS = ['Whisk it all together until it’s smooth.', 'Fry them in butter, one at a time.']
  const steps = STEPS.map((step) => `<p>${step}</p>`).join('')
  const things = '<p>200 g flour</p><p>2 eggs</p>'

  it('tells a heading from a sentence with its word in it, and from what’s only in bold in one', () => {
    expect(read(`<p>Ingredients</p>${things}<p>Method</p><p>Mix all the ingredients in a bowl, by any method.</p><p>Notes on the pan: fry them in a <b>small</b> one.</p>`)).toMatchObject({
      ingredients: ['200 g flour', '2 eggs'], instructions: ['Mix all the ingredients in a bowl, by any method.', 'Notes on the pan: fry them in a small one.'],
    })
  })

  it('takes ingredients in more than one list, A and B', () => {
    expect(read(`<p>Ingredients A (blend)</p><p>10 shallots</p><p>5 cloves garlic</p><p>Ingredients B</p><p>100 g ikan bilis</p><p>Method</p>${steps}`)).toMatchObject({
      ingredients: ['10 shallots', '5 cloves garlic', '100 g ikan bilis'], instructions: STEPS,
    })
  })

  // The main ones come first, and only what goes with them has a heading.
  it('takes what’s over the heading of a sauce as well', () => {
    expect(read(`<h1>宫保鸡丁</h1><p>我家常做的一道菜。</p><p>鸡胸肉300克</p><p>花生米50克</p><h3>调料</h3><p>生抽2勺</p><p>醋1勺</p>
      <h3>做法</h3><p>1. 鸡胸肉切丁，用生抽腌10分钟。</p><p>2. 下锅炒熟，加入醋和花生米炒匀。</p>`)).toMatchObject({
      ingredients: ['鸡胸肉300克', '花生米50克', '生抽2勺', '醋1勺'], instructions: ['鸡胸肉切丁，用生抽腌10分钟。', '下锅炒熟，加入醋和花生米炒匀。'],
    })
    expect(read(`<h1>Steak</h1><p>We had this 2 times last week.</p><p>2 steaks</p><p>1 tbsp oil</p><h3>For the sauce</h3><ul><li>200 ml cream</li><li>1 tsp pepper</li></ul>
      <h3>Method</h3><ol><li>Fry the steaks in the oil until brown on both sides.</li><li>Stir the cream and the pepper into the pan.</li></ol>`)).toMatchObject({
      ingredients: ['2 steaks', '1 tbsp oil', '200 ml cream', '1 tsp pepper'],
      instructions: ['Fry the steaks in the oil until brown on both sides.', 'Stir the cream and the pepper into the pan.'],
    })
  })

  // 第一步：准备食材 looks like the heading of a list, and 开始制作 like that of the method.
  describe('reads steps that have titles', () => {
    const [cut, fry, serve] = ['番茄切成小块，鸡蛋打散备用，葱切成葱花放一边。', '锅里放油，先把鸡蛋炒熟盛出来，再炒番茄炒出汁水。', '把鸡蛋倒回锅里一起炒匀，撒上葱花就可以吃了。']
    const list = '<ul><li>番茄2个</li><li>鸡蛋3个</li><li>葱1根</li></ul>'
    const under = (tag: string, titles: string[], texts: string[]) => titles.map((title, i) => `<${tag}>${title}</${tag}><p>${texts[i]}</p>`).join('')
    it.each([
      ['with a number, under the heading of the method', `<h2>食材</h2>${list}<h2>做法</h2>${under('h3', ['第一步：准备食材', '第二步：下锅炒', '第三步：出锅'], [cut, fry, serve])}`, [`准备食材：${cut}`, `下锅炒：${fry}`, `出锅：${serve}`]],
      ['with a number, and no such heading', `<h2>食材</h2>${list}${under('h2', ['第一步：准备食材', '第二步：开始制作', '第三步：装盘'], [cut, fry, serve])}`, [`准备食材：${cut}`, `开始制作：${fry}`, `装盘：${serve}`]],
      ['with nothing else to tell them', `<h3>食材</h3>${list}${under('h3', ['备料', '开始制作', '装盘'], [cut, fry, serve])}`, [`备料：${cut}`, `开始制作：${fry}`, `装盘：${serve}`]],
      ['in paragraphs like any other', `<p>食材</p>${list}<p>做法</p>${under('p', ['1. 准备食材', '2. 下锅炒', '3. 出锅'], [cut, fry, serve])}`, [`准备食材：${cut}`, `下锅炒：${fry}`, `出锅：${serve}`]],
      ['of their number alone', `<h2>食材</h2>${list}${under('h3', ['第一步', '第二步', '第三步'], [cut, fry, serve])}`, [cut, fry, serve]],
    ])('%s', (_, html, instructions) => expect(read(html)).toMatchObject({ ingredients: ['番茄2个', '鸡蛋3个', '葱1根'], instructions }))

    it('and a list for the first of them', () => {
      expect(read(`<h3>第一步：准备食材</h3>${list}<h3>第二步：开始制作</h3><p>${cut}</p><p>${fry}</p>`)).toMatchObject({ ingredients: ['番茄2个', '鸡蛋3个', '葱1根'], instructions: [cut, fry] })
    })
    it('and a list for the first of three', () => {
      expect(read(`<h3>第一步：准备食材</h3><p>番茄2个</p><p>鸡蛋3个</p><h3>第二步：切菜</h3><p>${cut}</p><h3>第三步：下锅炒</h3><p>${fry}</p>`)).toMatchObject({ ingredients: ['番茄2个', '鸡蛋3个'], instructions: [`切菜：${cut}`, `下锅炒：${fry}`] })
    })
    it('and more than one thing to do under each', () => {
      expect(read(`<h2>Ingredients</h2>${things}<h2>Method</h2><p>Heat the oven to 180°C.</p><h3>Step 1: Make the batter.</h3><p>${STEPS[0]}</p><p>Leave it to rest.</p><h3>Step 2: Fry!</h3><p>${STEPS[1]}</p><p>Keep them warm in the oven.</p><p>@pancakes</p><p>Serve them with butter and syrup.</p><h2>Notes</h2><p>Freeze well.</p>`)?.instructions)
        .toEqual(['Heat the oven to 180°C.', `Make the batter: ${STEPS[0]}`, 'Leave it to rest.', `Fry: ${STEPS[1]}`, 'Keep them warm in the oven.', 'Serve them with butter and syrup.'])
    })
    it('of nothing but how many there are', () => {
      expect(read(`<h2>食材</h2>${list}<h3>Step 1 of 3</h3><p>${cut}</p><h3>Step 2 of 3</h3><p>${fry}</p><h3>Step 3/3</h3><p>${serve}</p>`)?.instructions).toEqual([cut, fry, serve])
    })
    it('and not what has a heading of its own right before the method', () => {
      expect(read(`<h2>Ingredients</h2><ul><li>200 g flour</li><li>2 eggs</li></ul><h2>Cooking mode</h2><p>Keep your screen on while you cook and stir with both hands.</p><h2>Method</h2>${steps}`)?.instructions).toEqual(STEPS)
    })
  })

  // Each heading there may be the first step's: it took minutes once.
  it.each(['<p>2 eggs</p><h3>Prep the dish</h3>', '<h3>Step 1: Prep</h3><p>Chop the onion and fry it.</p>', '<p>2 eggs</p><h3>For the sauce</h3><ul><li>1 cup milk</li></ul>', '<h3>食材</h3><p>番茄切成小块，下锅炒熟。</p>'])('is quick about page after page of %s', (part) => {
    const start = performance.now()
    read(part.repeat(10_000))
    expect(performance.now() - start).toBeLessThan(3000)
  })

  // The frosting's heading is just like that of the method, and so is that of the tips.
  it('goes on where the method has more than one part', () => {
    expect(read(`<h3>Ingredients</h3>${things}<h3>Method</h3><ol><li>${STEPS[0]}</li><li>${STEPS[1]}</li></ol><h3>Frosting</h3><ol><li>Beat the butter and the sugar until light and fluffy.</li></ol>
      <h3>Tips for the best cake</h3><ul><li>Use butter at room temperature, it makes all the difference to the cake.</li></ul>`)?.instructions).toEqual([...STEPS, 'Beat the butter and the sugar until light and fluffy.'])
  })

  const LEFT = 'It is then left alone in the fridge, for a night or a day.'
  it('takes the list that says what to do, not the first there is', () => {
    expect(read(`<h2>Ingredients</h2>${things}<h2>Method</h2><ul><li>One big pan</li></ul><ol><li>${STEPS[0]}</li><li>${LEFT}</li></ol>`)?.instructions).toEqual([STEPS[0], LEFT])
  })
  it('keeps the ingredients out of the steps where the method’s heading is over both', () => {
    expect(read(`<h2>How to make it</h2>${things}<p>300 ml milk</p><p>1 pinch salt</p>${steps}<p>${LEFT}</p><p>Serve them warm with the butter.</p><p>Eat them the same day, they go hard in the fridge.</p>`)).toMatchObject({ ingredients: ['200 g flour', '2 eggs', '300 ml milk', '1 pinch salt'], instructions: [...STEPS, LEFT, 'Serve them warm with the butter.', 'Eat them the same day, they go hard in the fridge.'] })
  })
  const readers = (length: number) => Array.from({ length }, (_, i) => `<p>Reader number ${i} says it’s good.</p>`).join('')
  it('finds the method further down, after what else there is to say', () => {
    const more = readers(70)
    expect(read(`<h3>Ingredients</h3>${things}<h1>Pancakes</h1><p>Last updated in May, when we all sat down to cook them.</p>${more}<h2>Method</h2>${steps}`)?.instructions).toEqual(STEPS)
  })
  it('takes the list with its steps, not the next with whatever is under it', () => {
    const after = ['Enter your email address', 'Forgot your password?', 'Send me a new one', 'English (Singapore)', 'Terms and conditions'].map((row) => `<p>${row}</p>`).join('')
    expect(read(`<h2>Ingredients</h2>${things}<h2>Method</h2>${steps}<h2>Comments</h2>${readers(310)}<h2>Ingredients</h2>${things}<h2>Newsletter</h2>${after}`)?.instructions).toEqual(STEPS)
  })
  it('doesn’t take a time for an ingredient', () => {
    expect(read(`<h2>Ingredients</h2><p>2 steaks</p><p>10 min</p><h3>For the sauce</h3><ul><li>200 ml cream</li><li>1 tsp pepper</li></ul><h2>Method</h2>${steps}`)?.ingredients).toEqual(['2 steaks', '200 ml cream', '1 tsp pepper'])
  })
  it('has no steps rather than the ingredients once more', () => {
    expect(read(`<h2>Ingredients</h2><ul><li>200 g flour</li><li>2 eggs</li><li>300 ml milk</li></ul><h2>Pancakes</h2><p>All in cups</p><p>Of the same size</p><p>As far as we can</p><p>1 1/2 cups flour</p><p>2 large eggs</p><p>1 1/4 cups milk</p><p>1 tbsp of melted butter</p>`)?.instructions).toEqual([])
  })

  it('leaves out what its parts are called', () => {
    expect(read(`<h3>Ingredients</h3>${things}<h3>For the sauce</h3><p>1 tbsp soy sauce</p><p><b>To serve</b></p><p>A lemon</p>
      <h3>Method</h3><p><b>The batter</b></p><p>${STEPS[0]}</p><h4>To serve</h4><p>${STEPS[1]}</p>`)).toMatchObject({
      ingredients: ['200 g flour', '2 eggs', '1 tbsp soy sauce', 'A lemon'], instructions: STEPS,
    })
    expect(read(`<h2>用料</h2><table><tr><td>豆腐</td><td>1块</td></tr><tr><td>酱油</td><td>2勺</td></tr><tr><td>咸鲜</td><td>口味</td></tr><tr><td>简单</td><td>难度</td></tr></table>`)?.ingredients).toEqual(['豆腐 1块', '酱油 2勺'])
  })

  it('stops where the page goes on to something else, heading or not', () => {
    for (const next of ['<p>Notes:</p>', '<p>12 comments</p>', '<p>You may also like</p>', '<h2>More pancakes</h2>', '<p>小贴士：</p>', '<script>window.ads = ["Buy a new pan today, for half the price."]</script><footer>']) {
      expect(read(`<p>Ingredients</p>${things}<p>Method</p>${steps}${next}<p>I like mine with 2 spoons of syrup, and a bit of lemon.</p>`.replace(/(<script.*)<p>I like.*$/, '$1'))?.instructions).toEqual(STEPS)
    }
  })

  it('tells the numbers of steps from others', () => {
    // Amounts that happen to run 1, 2, 3.
    expect(read(`<p>Ingredients</p><p>1 egg</p><p>2 onions</p><p>3 carrots</p><p>Method</p>${steps}`)).toMatchObject({ ingredients: ['1 egg', '2 onions', '3 carrots'], instructions: STEPS })
    // One that isn't next.
    const numbered = STEPS.map((step, i) => `<p>${i + 1}. ${step}</p>`).join('')
    expect(read(`<p>Ingredients</p>${things}<p>Method</p>${numbered}<p>7. December, by Jo, who can’t get enough of them</p>`)?.instructions).toEqual(STEPS)
    // Without a heading of their own, they end the ingredients.
    expect(read(`<p>Ingredients</p>${things}${numbered}`)).toMatchObject({ ingredients: ['200 g flour', '2 eggs'], instructions: STEPS })
  })

  it.each([
    ['a heading that doesn’t say so', '<h2>Off we go</h2>'],
    ['none', ''],
  ])('finds steps under %s', (_, heading) => {
    expect(read(`<h2>Ingredients</h2><ul><li>200 g flour</li><li>2 eggs</li></ul>${heading}<p>Whisk the eggs into the flour, a little at a time, until it’s all smooth.</p><p>${STEPS[1]}</p>`)?.instructions)
      .toEqual(['Whisk the eggs into the flour, a little at a time, until it’s all smooth.', STEPS[1]])
  })

  it('has all of a list without a heading, also what has no amount', () => {
    expect(read(`<p>Good for a Sunday.</p><ul><li>Salt</li><li>200 g flour</li><li>100 ml milk</li><li>50 g butter</li><li>2 eggs</li><li>Pepper</li></ul><h2>Method</h2>${steps}`)?.ingredients)
      .toEqual(['Salt', '200 g flour', '100 ml milk', '50 g butter', '2 eggs', 'Pepper'])
  })

  it('finds the steps where they come first', () => {
    expect(read(`<h2>Method</h2><p>Bring the stock to a boil and add the lentils to it.</p><p>Simmer them for an hour, then serve.</p>
      <h2>Ingredients</h2><p>1 l stock</p><p>200 g lentils</p>`)).toMatchObject({
      ingredients: ['1 l stock', '200 g lentils'],
      instructions: ['Bring the stock to a boil and add the lentils to it.', 'Simmer them for an hour, then serve.'],
    })
  })

  it('takes the recipe, not what’s told about it before', () => {
    expect(read(`<h2>Ingredients you’ll need</h2><p>Flour: any will do, 1 brand is as good as the next.</p><p>Eggs: the 2 freshest you have.</p>
      <h2>How to make pancakes</h2><p>It’s easy: you mix it, and then you fry it, in a pan that’s not too hot.</p>
      <h2>Ingredients</h2><ul><li>200 g flour</li><li>2 eggs</li></ul><h2>Instructions</h2><ol><li>Whisk the eggs into the flour until it’s smooth.</li><li>Fry them in butter, one at a time.</li></ol>
      <h2>Nutrition</h2><table><tr><td>Protein</td><td>6 g</td></tr><tr><td>Fat</td><td>4 g</td></tr><tr><td>Sodium</td><td>1 g</td></tr></table>`)).toMatchObject({
      ingredients: ['200 g flour', '2 eggs'], instructions: ['Whisk the eggs into the flour until it’s smooth.', 'Fry them in butter, one at a time.'],
    })
  })

  it.each([
    ['Serves 4', 'Prep time: 20 mins', 'Cook time 1 hour 30 minutes', [4, 20, 90]],
    ['4人份', '准备时间：20分钟', '烹饪时间：1小时30分钟', [4, 20, 90]],
    ['Yields: 12 cookies', 'Preparation: 1 hr', 'Baking time: 25-30 min', [12, 60, 30]],
    ['Serving size: 80 g', 'Prepared with love', 'Cooked in 1 pot', [null, undefined, undefined]],
    ['Makes 500 ml', '', '', [null, undefined, undefined]],
  ])('reads “%s”, “%s” and “%s”', (serves, prep, cook, wanted) => {
    const out = read(`<h1>Stew</h1><p>${serves}</p><p>${prep}</p><p>${cook}</p><h2>Ingredients</h2><ul><li>1 kg beef</li></ul>`)!
    expect([out.servings, out.prepMinutes, out.cookMinutes]).toEqual(wanted)
  })

  it('makes nothing of a page that’s about something else', () => {
    const rows = (...rows: string[]) => rows.map((row) => `<tr><td>${row.split('|').join('</td><td>')}</td></tr>`).join('')
    for (const page of [
      '<h1>About us</h1><p>We’re 3 friends who like to cook, and have done so for 20 years in 2 kitchens.</p>',
      `<h1>Gold price today</h1><table>${rows('1 g|RM 512', '5 g|RM 2,530', '10 g|RM 5,020', '1 kg|RM 498,000')}</table><p>Prices are for reference only, and change through the day with the market.</p>`,
      `<h1>We buy gold</h1><table>${rows('1 g|RM 512', '5 g|RM 2,530', '10 g|RM 5,020', '1 kg|RM 498,000')}</table><p>Prices are for reference only, and change through the day.</p><p>Bring the receipt and your identity card when you sell us any.</p>`,
      `<h1>What’s in it</h1><table>${rows('Protein|6 g', 'Fat|4 g', 'Sodium|1 g', 'Fibre|2 g')}</table><p>Per 100 g, going by what each of the ingredients has in it.</p><p>Talk to your doctor before you change what you eat for it.</p>`,
      `<h1>Versions</h1><table>${rows('14.0.1|219,874|9/21/2026', '14.0.0|1,402,113|9/2/2026', '13.0.4|429,360|9/16/2025')}</table><ol><li>Install the package with the command line tool.</li><li>Add it to the project’s own settings file.</li></ol>`,
      '<h1>How to install it</h1><ol><li>Download the 2 files from the page over there.</li><li>Put them where the others are, and restart it.</li></ol>',
      '', 'Hello', '{"not": "a page"}',
    ]) expect(read(page)).toBeNull()
  })

  // Each of these used to take a time that grew with the square of its length, or did in a first version.
  it.each([
    ['nested without end', '<div>'.repeat(300_000)],
    ['of nothing but short lines', '<p>a'.repeat(300_000)],
    ['of nothing but amounts', '<p>1 g'.repeat(200_000)],
    ['of nothing but numbers', '<p>1<p>2'.repeat(150_000)],
    ['of nothing but headings', '<h2>Ingredients</h2><p>1 g salt</p><h2>Method</h2><p>Mix</p>'.repeat(20_000)],
    ['with all its methods first', '<h2>Method</h2><p>Mix</p>'.repeat(20_000) + '<h2>Ingredients</h2><p>1 g salt</p>'.repeat(20_000)],
    ['of one line', '材料：' + '盐、'.repeat(500_000)],
  ])('isn’t held up by a page %s', { timeout: 30_000 }, (_, html) => {
    expect(() => read(html)).not.toThrow()
  })
  it('looks no further than the first 10,000 lines', () => {
    const recipe = `<h2>Ingredients</h2>${things}<h2>Method</h2>${steps}`
    expect(read('<p>a'.repeat(9_000) + recipe)?.instructions).toEqual(STEPS)
    expect(read('<p>a'.repeat(10_000) + recipe)).toBeNull()
  })
})

describe('kindOf', () => {
  it.each([
    ['食材', 'ingredients'], ['一、食材', 'ingredients'], ['（二）做法', 'method'], ['2. Method', 'method'], ['第一步：准备食材', 'ingredients'],
    ['开始做', 'method'], ['开始制作', 'method'], ['小贴士', 'after'], ['Dry ingredients', 'ingredients'], ['For the wet ingredients:', 'ingredients'],
    ['Zutaten für 4 Personen', 'ingredients'], ['Nutrition', 'after'], ['Save this recipe', 'after'], ['You may also like', 'after'],
    // An ingredient, or a step, with the word of one in it.
    ['火锅调料：1包', undefined], ['1. 准备食材', undefined], ['水开下调料', undefined], ['准备好所有材料', undefined], ['重复以上步骤', undefined],
    ['Nutritional yeast', undefined], ['Save it for the sauce', undefined], ['You may also use butter', undefined], ['Zutaten vermischen', undefined],
  ] as const)('knows what “%s” is', (text, kind) => expect(kindOf(text, 0)).toBe(kind))

  // As far as they're headings to look at.
  it.each([
    ['How to make it', 'method'], ['Cooking directions', 'method'], ['Storage', 'after'], ['Cake ingredients', 'ingredients'],
    ['½ cup soy milk (see notes)', undefined], ['Mix the dry ingredients', undefined],
    ['To freeze, let it cool, wrap it well and freeze it for up to three months.', undefined],
  ] as const)('knows what “%s” is, set as a heading', (text, kind) => expect(kindOf(text, 1)).toBe(kind))
})
