// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { normalizeRecipe } from '@/lib/recipe/normalize'
import { writtenRecipe } from '@/lib/recipe/written'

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
  ])('reads “%s”, “%s” and “%s”', (serves, prep, cook, wanted) => {
    const out = read(`<h1>Stew</h1><p>${serves}</p><p>${prep}</p><p>${cook}</p><h2>Ingredients</h2><ul><li>1 kg beef</li></ul>`)!
    expect([out.servings, out.prepMinutes, out.cookMinutes]).toEqual(wanted)
  })

  it('makes nothing of a page that’s about something else', () => {
    const rows = (...rows: string[]) => rows.map((row) => `<tr><td>${row.split('|').join('</td><td>')}</td></tr>`).join('')
    for (const page of [
      '<h1>About us</h1><p>We’re 3 friends who like to cook, and have done so for 20 years in 2 kitchens.</p>',
      `<h1>Gold price today</h1><table>${rows('1 g|RM 512', '5 g|RM 2,530', '10 g|RM 5,020', '1 kg|RM 498,000')}</table><p>Prices are for reference only, and change through the day with the market.</p>`,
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
  ])('isn’t held up by a page %s', (_, html) => {
    expect(() => read(html)).not.toThrow()
  })
})
