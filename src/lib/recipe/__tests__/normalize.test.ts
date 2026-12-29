// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { parseDurationToMinutes, normalizeInstructions, normalizeRecipe } from '@/lib/recipe/normalize'

describe('parseDurationToMinutes', () => {
  it('parses PT25M and PT1H30M', () => {
    expect(parseDurationToMinutes('PT25M')).toBe(25)
    expect(parseDurationToMinutes('PT1H30M')).toBe(90)
  })
  it.each([
    ['P0Y0M0DT0H35M0.000S', 35], ['P0DT1H15M', 75], ['P1DT2H', 1560], ['P2D', 2880], ['PT5400S', 90], ['PT30S', 1],
    ['PT1H 30M', 90], ['P1H30M', 90], ['PT1H30', 90], ['PT1,5H', 90], ['PT30MIN', 30], ['30', 30],
    ['30 minutes', 30], ['1 hour 30 minutes', 90], ['20-30 min', 30], ['1:30', 90], ['0:30:00', 30], ['1小时30分钟', 90],
  ])('reads %s', (text, minutes) => {
    expect(parseDurationToMinutes(text)).toBe(minutes)
  })
  it('finds it in a list or an object', () => {
    expect(parseDurationToMinutes(['PT30M'])).toBe(30)
    expect(parseDurationToMinutes({ '@type': 'Duration', name: 'PT30M' })).toBe(30)
  })
  it('returns undefined for junk', () => {
    for (const junk of ['soon', 42, null, '', 'PT0M', '-PT30M', 'PT..M', 'P99999D']) expect(parseDurationToMinutes(junk)).toBeUndefined()
  })
})

describe('normalizeInstructions', () => {
  const step = (text: string, name?: string) => ({ '@type': 'HowToStep', text, name })

  it('handles a string', () => {
    expect(normalizeInstructions('Mix.\nBake.')).toEqual(['Mix.', 'Bake.'])
    expect(normalizeInstructions('<p>Mix.</p><p>Bake.</p>')).toEqual(['Mix.', 'Bake.'])
  })
  it('handles HowToStep array', () => {
    expect(normalizeInstructions([step('Stir'), step('Serve')])).toEqual(['Stir', 'Serve'])
  })
  it('flattens HowToSection', () => {
    const out = normalizeInstructions([
      { '@type': 'HowToSection', name: 'Batter', itemListElement: [step('A'), step('B')] },
    ])
    expect(out).toEqual(['A', 'B'])
  })
  it('takes apart a method that’s all in one step', () => {
    expect(normalizeInstructions([step('<p>Rinse.</p><p>Fry.</p>')])).toEqual(['Rinse.', 'Fry.'])
  })
  it('finds a step’s words further in, or in its name', () => {
    expect(normalizeInstructions([
      { '@type': 'HowToStep', name: 'Step 1', itemListElement: { '@type': 'HowToDirection', text: 'Boil it.' } },
      { '@type': 'ListItem', item: step('Peel it.') },
      step('', 'Eat it.'),
    ])).toEqual(['Boil it.', 'Peel it.', 'Eat it.'])
  })
  it('drops the numbers a site puts before its steps', () => {
    expect(normalizeInstructions('1. Rinse.\n2) Fry.\nStep 3: Simmer.\nSTEP 4\nServe.')).toEqual(['Rinse.', 'Fry.', 'Simmer.', 'Serve.'])
    expect(normalizeInstructions('1、焯水\n第二步：炒糖色\n步骤3 小火炖\n④装盘')).toEqual(['焯水', '炒糖色', '小火炖', '装盘'])
  })
  it('takes apart steps that are all on one line', () => {
    expect(normalizeInstructions('1. Mix at 2.5 speed.2. Bake for 10 min. 3) Eat 4 of them.')).toEqual(['Mix at 2.5 speed.', 'Bake for 10 min.', 'Eat 4 of them.'])
    expect(normalizeInstructions('1、番茄切丁备用 2、鸡肉切块，腌制15分钟 3、下锅')).toEqual(['番茄切丁备用', '鸡肉切块，腌制15分钟', '下锅'])
    expect(normalizeInstructions('①拌匀②烤熟')).toEqual(['拌匀', '烤熟'])
    expect(normalizeInstructions('Use 1. the pan, 2. the lid.')).toEqual(['Use 1. the pan, 2. the lid.'])
  })
  it('leaves out rows with no words in them', () => {
    expect(normalizeInstructions(['Mix.', ',', '1.', 'Bake.'])).toEqual(['Mix.', 'Bake.'])
  })
  it('keeps the numbers that belong to a step', () => {
    const steps = ['10 minutes later, stir.', '2.5 cups of water go in.', '3-4 times, fold it.', '2 eggs next.']
    expect(normalizeInstructions(steps)).toEqual(steps)
  })
})

describe('normalizeRecipe', () => {
  const recipe = (node: object) => normalizeRecipe({ name: 'Soup', ...node }, 'http://src')

  it('maps core fields', () => {
    const out = normalizeRecipe({
      name: 'Soup',
      recipeYield: '4 servings',
      prepTime: 'PT10M',
      cookTime: 'PT20M',
      recipeIngredient: ['1 onion', '500ml stock'],
      recipeInstructions: ['Chop', 'Simmer'],
    }, 'http://src')
    expect(out.name).toBe('Soup')
    expect(out.servings).toBe(4)
    expect(out.prepMinutes).toBe(10)
    expect(out.cookMinutes).toBe(20)
    expect(out.ingredients).toHaveLength(2)
    expect(out.instructions).toEqual(['Chop', 'Simmer'])
    expect(out.sourceUrl).toBe('http://src')
  })

  it('reads its name', () => {
    expect(recipe({ name: undefined }).name).toBe('')
    expect(recipe({ name: ['', 'Bread'] }).name).toBe('Bread')
    expect(recipe({ name: { '@value': 'Bread', '@language': 'en' } }).name).toBe('Bread')
    expect(recipe({ name: 'Mac &amp; Cheese &#8211; Mom&#039;s' }).name).toBe('Mac & Cheese – Mom\'s')
  })

  it.each([
    [['4', '4 servings'], 4], [4, 4], [['', '6 servings'], 6], ['4–6 servings', 4], ['Serves 8-10', 8], ['3人份', 3],
    ['Yield: 24 cookies, 12 servings', 12], ['1 9x13-inch pan (12 servings)', 12], ['24 cookies', 24], [{ value: 4 }, 4],
    ['One loaf', null], ['', null], [undefined, null], ['0', null], ['100000', null],
  ])('reads how many %j serves', (recipeYield, servings) => {
    expect(recipe({ recipeYield }).servings).toBe(servings)
  })

  it('reads ingredients in whatever shape', () => {
    const flourAndSalt = ['500 g flour', '10 g salt']
    expect(recipe({ recipeIngredient: '500 g flour\n10 g salt' }).ingredients).toEqual(flourAndSalt)
    expect(recipe({ recipeIngredient: ['<ul><li>500 g flour</li><li>10 g salt</li></ul>'] }).ingredients).toEqual(flourAndSalt)
    expect(recipe({ recipeIngredient: [['500 g flour'], ['10 g salt']] }).ingredients).toEqual(flourAndSalt)
    expect(recipe({ recipeIngredient: [{ name: 'flour', value: '500', unitText: 'g' }, { name: '10 g salt' }] }).ingredients).toEqual(flourAndSalt)
    expect(recipe({ recipeIngredient: ['<b>500 g</b> <a href="/f">flour</a>', '10&nbsp;g salt', null, ' '] }).ingredients).toEqual(flourAndSalt)
    expect(recipe({ ingredients: flourAndSalt }).ingredients).toEqual(flourAndSalt)
    expect(recipe({ recipeIngredient: ['1 egg<br>beaten', '1 leek'] }).ingredients).toEqual(['1 egg beaten', '1 leek'])
    expect(recipe({}).ingredients).toEqual([])
  })

  it('takes apart ingredients that are all in one text', () => {
    expect(recipe({ recipeIngredient: '鸡蛋2个、面粉200克；盐适量' }).ingredients).toEqual(['鸡蛋2个', '面粉200克', '盐适量'])
    expect(recipe({ recipeIngredient: '2 eggs, 1 onion, sliced, 200 g flour' }).ingredients).toEqual(['2 eggs', '1 onion, sliced', '200 g flour'])
    expect(recipe({ recipeIngredient: '1 onion (red, 2 cm), sliced' }).ingredients).toEqual(['1 onion (red, 2 cm), sliced'])
  })

  it('leaves out what a group of ingredients is for', () => {
    expect(recipe({ recipeIngredient: ['For the sauce:', '1 onion', '酱料：', '2勺酱油', '-'] }).ingredients).toEqual(['1 onion', '2勺酱油'])
  })

  // For a wide screen and a narrow one, or in two systems of units.
  it('takes a list once that a page has twice', () => {
    const [flour, eggs, salt] = ['200 g flour', '2 eggs', '1 tsp salt']
    expect(recipe({ recipeIngredient: [flour, eggs, salt, flour, eggs, salt], recipeInstructions: ['Mix', 'Bake', 'Mix', 'Bake'] }))
      .toMatchObject({ ingredients: [flour, eggs, salt], instructions: ['Mix', 'Bake'] })
    expect(recipe({ recipeIngredient: ['7 oz flour', '2 eggs', '4 oz butter', '200 g flour', '2 eggs', '110 g butter'] }).ingredients)
      .toEqual(['200 g flour', '2 eggs', '110 g butter'])
    const twice = [flour, eggs, 'For the top', salt, '1 onion', '3 carrots', salt] // salt in both parts of it
    expect(recipe({ recipeIngredient: twice }).ingredients).toEqual(twice)
    // Only one of them with an amount isn't the same in other units.
    const peppers = ['White pepper', '500 g ribs', '1/2 tsp pepper', '500 g ribs']
    expect(recipe({ recipeIngredient: peppers }).ingredients).toEqual(peppers)
  })

  it('keeps what two parts of a recipe have in common', () => {
    const cake = ['2 cups flour', '1 cup butter', '1 cup sugar', '1 tsp vanilla', '3 eggs', '1/2 cup milk']
    const both = [...cake, '1 cup butter', '1 cup sugar', '1 tsp vanilla', '2 cups icing sugar']
    expect(recipe({ recipeIngredient: both }).ingredients).toEqual(both)
    const again = ['Fold the dough', 'Rest for 30 minutes', 'Fold the dough', 'Rest for 30 minutes', 'Roll it out', 'Cut it', 'Bake for 20 minutes']
    expect(recipe({ recipeInstructions: again }).instructions).toEqual(again)
    const halves = ['100 g sugar', '2 eggs', '100 g flour', '50 g sugar', '2 yolks', '30 g starch']
    expect(recipe({ recipeIngredient: halves }).ingredients).toEqual(halves)
  })

  // The headings of its parts may be in one of them alone.
  it('takes a long list once that has the same again after something else', () => {
    const list = ['200 g flour', '2 eggs', '1 tsp salt', '300 ml milk', '50 g butter', '1 tbsp sugar']
    expect(recipe({ recipeIngredient: ['1 vanilla pod', ...list, ...list, 'Icing sugar'] }).ingredients).toEqual(['1 vanilla pod', ...list, 'Icing sugar'])
  })

  it('stops at more rows than any recipe has', () => {
    const many = Array.from({ length: 20_000 }, (_, i) => `${i} g salt`)
    expect(recipe({ recipeIngredient: many, recipeInstructions: many })).toMatchObject({ ingredients: { length: 200 }, instructions: { length: 200 } })
  })

  // Looking for a number's end from each of its digits took minutes.
  it('isn’t held up by texts without end', () => {
    const digits = '1'.repeat(1_000_000)
    const out = recipe({ name: digits, recipeYield: digits, prepTime: `P${digits}T`, cookTime: digits, recipeIngredient: [digits, digits], recipeInstructions: digits })
    expect(out).toMatchObject({ servings: null, prepMinutes: undefined, cookMinutes: undefined })
    expect(JSON.stringify(out).length).toBeLessThan(10_000)
  })
})
