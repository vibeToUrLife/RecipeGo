// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { recipeFrom } from '@/lib/recipe/from-page'

const data = (recipe: object) => `<script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', ...recipe })}</script>`
const read = (body: string) => recipeFrom(`<title>The page</title>${body}`, 'https://example.com/r')
const written = `<h1>Pancakes</h1><p>Serves 2</p><h2>Ingredients</h2><ul><li>200 g flour</li><li>2 eggs</li></ul>
  <h2>Method</h2><ol><li>Whisk it all together and let it rest.</li><li>Fry them in butter, one at a time.</li></ol>`
const steps = ['Whisk it all together and let it rest.', 'Fry them in butter, one at a time.']

describe('recipeFrom', () => {
  it('goes by the page’s data', () => {
    const recipe = read(data({ name: 'Crêpes', recipeIngredient: ['1 egg'], recipeInstructions: ['Fry'] }) + written)
    expect(recipe).toMatchObject({ name: 'Crêpes', servings: null, ingredients: ['1 egg'], instructions: ['Fry'], sourceUrl: 'https://example.com/r' })
    expect(recipe.fromText).toBeUndefined()
  })

  it('goes by how the page is marked up when it has no data', () => {
    const recipe = read(`<div itemscope itemtype="http://schema.org/Recipe"><b itemprop="name">Crêpes</b><p itemprop="recipeIngredient">1 egg</p><p itemprop="recipeInstructions">Fry</p></div>${written}`)
    expect(recipe).toMatchObject({ name: 'Crêpes', ingredients: ['1 egg'], instructions: ['Fry'] })
    expect(recipe.fromText).toBeUndefined()
  })

  it('goes by what it says when that’s all there is, and says so', () => {
    expect(read(written)).toMatchObject({ name: 'The page', servings: 2, ingredients: ['200 g flour', '2 eggs'], instructions: steps, fromText: true })
  })

  it('looks for what one has left out in the next', () => {
    expect(read(data({ name: 'Crêpes', recipeYield: '6', recipeIngredient: ['1 egg'] }) + written))
      .toMatchObject({ name: 'Crêpes', servings: 6, ingredients: ['1 egg'], instructions: steps, fromText: true })
    expect(read(data({ name: 'Crêpes' }) + written)).toMatchObject({ name: 'Crêpes', servings: 2, ingredients: ['200 g flour', '2 eggs'], instructions: steps })
  })

  it('has only the title of a page without a recipe', () => {
    expect(read('<h1>Our story</h1>')).toMatchObject({ name: 'The page', ingredients: [], instructions: [] })
  })
})
