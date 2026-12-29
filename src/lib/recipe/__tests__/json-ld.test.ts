// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { findRecipe } from '@/lib/recipe/json-ld'

const ramen = { '@type': 'Recipe', name: 'Ramen', recipeIngredient: ['200 g noodles'], recipeInstructions: ['Boil.'] }
const nameIn = (...blocks: unknown[]) => findRecipe(blocks.map((b) => (typeof b === 'string' ? b : JSON.stringify(b))))?.name

describe('findRecipe', () => {
  it.each([
    ['on its own', ramen],
    ['in a list', [{ '@type': 'WebPage' }, ramen]],
    ['in a graph', { '@graph': [{ '@type': 'WebPage' }, ramen] }],
    ['as the whole graph', { '@graph': ramen }],
    ['as what the page is about', { '@type': 'WebPage', mainEntity: ramen }],
    ['in a list of items', { '@type': 'ItemList', itemListElement: [{ '@type': 'ListItem', item: ramen }] }],
    ['being something else too', { ...ramen, '@type': ['Recipe', 'NewsArticle'] }],
    ['with its type’s address', { ...ramen, '@type': 'http://schema.org/Recipe' }],
    ['with its type’s prefix', { ...ramen, '@type': 'schema:Recipe' }],
  ])('finds a recipe %s', (_, block) => {
    expect(nameIn(block)).toBe('Ramen')
  })

  it('finds none where there’s none', () => {
    expect(findRecipe([])).toBeNull()
    expect(findRecipe(['{"@type":"WebPage","name":"RecipeBook"}', '{"@type":"CookingRecipes"}', 'null', '7', '', 'nonsense'])).toBeNull()
  })

  it('takes the one with the most to it, not the first', () => {
    const rating = { '@type': 'Recipe', name: 'Ramen, 4.8 stars', recipeIngredient: [], recipeInstructions: '' }
    expect(nameIn(rating, ramen)).toBe('Ramen')
    expect(nameIn({ '@graph': [{ '@type': 'Recipe', name: 'You may also like' }, ramen, { ...ramen, name: 'Another' }] })).toBe('Ramen')
    expect(nameIn(rating)).toBe('Ramen, 4.8 stars')
  })

  const json = JSON.stringify(ramen)
  it.each([
    ['a line break in a text', json.replace('Boil.', 'Boil.\nServe.')],
    ['a tab in a text', json.replace('Boil.', 'Boil.\tServe.')],
    ['a comma too many', json.replace(/]/g, ' , ]').replace(/}$/, ',}')],
    ['a \\\' in a text', json.replace('Boil.', "Don\\'t boil.")],
    ['quotes escaped for HTML', json.replaceAll('"', '&quot;')],
    ['a CDATA mark around it', `//<![CDATA[\n${json}\n//]]>`],
    ['a CDATA mark around a list', `<![CDATA[[${json}]]]>`],
    ['an HTML comment around it', `<!--\n${json}\n-->`],
    ['a comment and a semicolon', `/* recipe */ ${json};`],
    ['a byte order mark', `\uFEFF${json}`],
  ])('reads JSON with %s', (_, block) => {
    expect(nameIn(block)).toBe('Ramen')
  })

  it('leaves texts as they are while mending the rest', () => {
    const found = findRecipe(['{"@type":"Recipe","name":"a, ] \\" \\u00e9 \\\\ b","recipeInstructions":["x\ny",]}'])
    expect(found).toMatchObject({ name: 'a, ] " é \\ b', recipeInstructions: ['x\ny'] })
  })

  it('isn’t stopped by a type that can’t be read', () => {
    expect(nameIn('{"@type":[{"toString":false},7,null]}', ramen)).toBe('Ramen')
  })

  it('isn’t stopped by one nested without end', () => {
    expect(nameIn(`${'['.repeat(200_000)}${']'.repeat(200_000)}`, ramen)).toBe('Ramen')
  })
})
