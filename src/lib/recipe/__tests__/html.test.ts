// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { linesOf, oneLine, readPage } from '@/lib/recipe/html'
import { markedRecipe } from '@/lib/recipe/microdata'
import { writtenRecipe } from '@/lib/recipe/written'

describe('readPage', () => {
  it('finds the JSON-LD blocks, however their tag is written', () => {
    const { jsonLd } = readPage(`<head>
      <script type="application/ld+json">{"a":"<b>1</b>"}</script>
      <script class="yoast" type='application/LD+JSON; charset=utf-8'>[2]</script>
      <script>var ld = '3'</script>
    </head>`)
    expect(jsonLd).toEqual(['{"a":"<b>1</b>"}', '[2]'])
  })

  it('takes the page’s own title, not one of its icons', () => {
    const icon = '<svg><title>Menu</title></svg>'
    expect(readPage(`<title>Goulash &amp; dumplings</title>${icon}`).title).toBe('Goulash & dumplings')
    expect(readPage(`<title></title>${icon}`).title).toBe('')
  })

  it('prefers the title it’s shared under, which has no site’s name in it', () => {
    expect(readPage('<title>Goulash | Some Site</title><meta property="og:title" content="Mom&#039;s goulash">').title).toBe('Mom\'s goulash')
    expect(readPage('<title>Goulash | Some Site</title><meta property="og:title" content="">').title).toBe('Goulash | Some Site')
  })

  // All of the page after one of these was lost, as the style of the icon.
  it.each(['<svg viewBox="0 0 9 9"><style /><g><path d="M1 1"/></g></svg>', '<svg><style/></svg>', '<svg><title/><script/></svg>', '<svg/>', '<svg class="icon" />', '<svg><svg/></svg>', '<svg><g><path d="M1 1">', '<svg><style>a{b:c}</style></svg>', '<svg><defs><style type="text/css"><![CDATA[a>b{c:d}]]></style></defs></svg>', '<svg><foreignObject><div>1</div></foreignObject></svg>'])('reads on after the icon %s', (icon) => {
    expect(readPage(`<body>${icon}<p>Soup</p><script type="application/ld+json">{"a":"<b>1</b>"}</script>`).jsonLd).toEqual(['{"a":"<b>1</b>"}'])
    if (/<\/svg>$|^<svg[^>]*\/>$/.test(icon)) expect(readPage(`${icon}<script type="application/ld+json">{"a":"<b>1</b>"}</script>`).jsonLd).toEqual(['{"a":"<b>1</b>"}'])
    expect(linesOf(`Rinse. ${icon}<p>Fry.</p>`).slice(-1)).toEqual(['Fry.'])
    expect(writtenRecipe(`<body><h1>Soup</h1>${icon}<h2>Ingredients</h2><p>2 eggs</p><p>200 g flour</p><h2>Method</h2><p>Whisk it all together until it’s smooth.</p><p>Fry them in butter, one at a time.</p>`)?.recipeIngredient).toEqual(['2 eggs', '200 g flour'])
    expect(markedRecipe(`<div itemscope itemtype="https://schema.org/Recipe">${icon}<p itemprop="recipeIngredient">2 eggs</p></div>`)).toMatchObject({ recipeIngredient: ['2 eggs'] })
  })

  // One of these a few KB long took the whole server down, when pages were
  // built into a tree.
  it('makes nothing of a page nested without end', () => {
    expect(readPage(`${'<div>'.repeat(400_000)}<title>Deep</title>`).title).toBe('Deep')
    expect(readPage(`${'<a><p>'.repeat(300_000)}<title>Deep</title>`).title).toBe('Deep')
    expect(linesOf(`${'<b>'.repeat(300_000)}Mix`)).toEqual(['Mix'])
  })
})

describe('linesOf', () => {
  it('has a line where a reader would see one', () => {
    expect(linesOf('<ol><li>Rinse the\n lentils.</li><li>Fry the <b>onion</b>.</li></ol>')).toEqual(['Rinse the lentils.', 'Fry the onion.'])
    expect(linesOf('Rinse.<br>Fry.<br/><br />Simmer.')).toEqual(['Rinse.', 'Fry.', 'Simmer.'])
    expect(linesOf('<p>Rinse.</p><p>Fry.</p>')).toEqual(['Rinse.', 'Fry.'])
  })

  it('keeps words apart that only their looks do, and no others', () => {
    expect(linesOf('<p><span>2</span><span>eggs</span></p>')).toEqual(['2 eggs'])
    expect(linesOf('<p>Un<span>salted</span> butter</p>')).toEqual(['Unsalted butter'])
  })

  it('goes by the line breaks of plain text', () => {
    expect(linesOf('Rinse.\r\nFry <i>gently</i>.\n\n Simmer. ')).toEqual(['Rinse.', 'Fry gently.', 'Simmer.'])
  })

  it('reads what’s escaped, and what’s escaped twice', () => {
    expect(linesOf('200&nbsp;g cheese &amp; 1 &frac12; onions')).toEqual(['200 g cheese & 1 ½ onions'])
    expect(linesOf('Cook at 350&amp;deg;F')).toEqual(['Cook at 350°F'])
    expect(linesOf('&lt;p&gt;Rinse.&lt;/p&gt;&lt;p&gt;Fry.&lt;/p&gt;')).toEqual(['Rinse.', 'Fry.'])
  })

  it('leaves a < and an & that are only that', () => {
    expect(linesOf('Stir <5 minutes, salt & pepper')).toEqual(['Stir <5 minutes, salt & pepper'])
  })

  it('leaves out scripts and comments', () => {
    expect(linesOf('<p>Mix.<!-- wp:paragraph --></p><script>track("x")</script><style>p{}</style><p>Bake.</p>')).toEqual(['Mix.', 'Bake.'])
  })

  it('can be had as one line', () => {
    expect(oneLine('1 egg<br>beaten')).toBe('1 egg beaten')
    expect(oneLine(' ')).toBe('')
  })
})
