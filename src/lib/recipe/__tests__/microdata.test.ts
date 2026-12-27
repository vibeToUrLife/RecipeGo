// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { markedRecipe } from '@/lib/recipe/microdata'
import { normalizeRecipe } from '@/lib/recipe/normalize'

const read = (html: string) => {
  const found = markedRecipe(html)
  return found && normalizeRecipe(found, 'https://example.com/')
}
const recipe = (inner: string) => read(`<div itemscope itemtype="http://schema.org/Recipe">${inner}</div>`)

describe('markedRecipe', () => {
  it('reads microdata', () => {
    expect(recipe(`<div itemprop="author" itemscope itemtype="http://schema.org/Person"><span itemprop="name">Jo</span></div>
      <a class="fn">Jo’s kitchen</a><h1 itemprop="name">Goulash</h1>
      <span itemprop="recipeYield">4 servings</span> <meta itemprop="prepTime" content="PT20M"> <time itemprop="cookTime" datetime="PT2H">two hours</time>
      <ul><li itemprop="recipeIngredient">1 kg <a>beef</a></li><li itemprop="recipeIngredient">3 onions</li></ul>
      <div itemprop="recipeInstructions"><p>Brown the beef.</p><p>Simmer it with the onions.</p></div>`)).toMatchObject({
      name: 'Goulash', servings: 4, prepMinutes: 20, cookMinutes: 120, ingredients: ['1 kg beef', '3 onions'], instructions: ['Brown the beef.', 'Simmer it with the onions.'],
    })
  })

  it('reads the parts’ older names, and steps marked one by one', () => {
    expect(recipe('<p itemprop="ingredients">1 kg beef</p><p itemprop="ingredients">3 onions</p><p itemprop="recipeInstructions">Brown it.</p><p itemprop="recipeInstructions">Simmer it.</p>'))
      .toMatchObject({ ingredients: ['1 kg beef', '3 onions'], instructions: ['Brown it.', 'Simmer it.'] })
  })

  it('takes the amount next to an ingredient whose name only is marked', () => {
    expect(recipe('<ul><li><b>1 kg</b> <span itemprop="recipeIngredient">beef</span></li><li><b>3</b> <span itemprop="recipeIngredient">onions</span></li></ul>')?.ingredients).toEqual(['1 kg beef', '3 onions'])
    expect(recipe('<table><tr><td>1 kg</td><td itemprop="recipeIngredient">beef</td></tr></table>')?.ingredients).toEqual(['1 kg beef'])
  })

  it('reads lists whose items aren’t closed', () => {
    expect(recipe('<ul><li itemprop="recipeIngredient">1 kg beef<li itemprop="recipeIngredient">3 onions</ul>')?.ingredients).toEqual(['1 kg beef', '3 onions'])
    expect(recipe('<p itemprop="recipeIngredient">1 kg beef<p itemprop="recipeInstructions">Brown it.')).toMatchObject({ ingredients: ['1 kg beef'], instructions: ['Brown it.'] })
  })

  it('reads microformats', () => {
    const [old, present] = [
      read('<div class="hrecipe"><h2 class="fn">Goulash</h2><span class="yield">4</span><li class="ingredient">1 kg beef</li><div class="instructions">Brown it.</div></div>'),
      read('<div class="h-recipe"><h2 class="p-name">Goulash</h2><span class="p-yield">4</span><li class="p-ingredient">1 kg beef</li><div class="e-instructions">Brown it.</div></div>'),
    ]
    expect(old).toMatchObject({ name: 'Goulash', servings: 4, ingredients: ['1 kg beef'], instructions: ['Brown it.'] })
    expect(present).toEqual(old)
    expect(read('<li class="ingredient">1 kg beef</li>')).toBeNull() // just a class
  })

  it('takes the one that says most, and the first of those', () => {
    const one = (name: string, more = '') => `<div itemscope itemtype="https://schema.org/Recipe"><b itemprop="name">${name}</b>${more}</div>`
    const whole = '<li itemprop="recipeIngredient">1 egg</li><p itemprop="recipeInstructions">Boil it.</p>'
    expect(read(one('A teaser') + one('Eggs', whole) + one('More eggs', whole))?.name).toBe('Eggs')
  })

  it('has nothing to say of other pages', () => {
    expect(markedRecipe('<div itemscope itemtype="http://schema.org/Article"><h1 itemprop="name">News</h1></div>')).toBeNull()
  })

  it.each([
    ['nested without end', '<div itemscope itemtype="http://schema.org/Recipe">'.repeat(50_000)],
    ['with a tag closed again and again', `<div itemscope itemtype="http://schema.org/Recipe">${'<b>'.repeat(100_000)}${'</i>'.repeat(300_000)}`],
    ['with one part that’s all of it', `<div itemscope itemtype="http://schema.org/Recipe"><p itemprop="recipeIngredient">${'盐、'.repeat(500_000)}`],
  ])('isn’t held up by a page %s', (_, html) => {
    expect(() => read(html)).not.toThrow()
  })
})
