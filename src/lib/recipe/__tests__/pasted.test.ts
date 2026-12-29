// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { blankValues, importedValues } from '@/lib/recipe/form-values'
import { MAX_PASTED, MAX_TEXT } from '@/lib/recipe/limits'
import { pastedRecipe } from '@/lib/recipe/pasted'
import { samples } from './pasted-samples'

// What it puts in the form.
function filled(text: string) {
  const recipe = pastedRecipe(text)
  if (!recipe) return null
  const { title, servings, prep, cook, source, description, ingredients, steps } = importedValues(recipe, blankValues(null))
  return {
    title, servings, prep, cook, source, notes: description,
    ingredients: ingredients.filter((i) => i.name).map((i) => `${i.name}|${i.qty && Math.round(Number(i.qty) * 1000) / 1000}|${i.unit}`),
    steps: steps.map((s) => s.text).filter(Boolean),
  }
}

describe('pastedRecipe', () => {
  it.each(samples)('reads $id', ({ text, title, servings = '', prep = '', cook = '', source = '', notes = '', ingredients, steps }) => {
    expect(filled(text)).toEqual({ title, servings: `${servings}`, prep: `${prep}`, cook: `${cook}`, source, notes, ingredients, steps })
  })

  it('says that it’s from a text, for the form to say so', () => {
    expect(pastedRecipe('Tea\n1 tea bag\n250 ml water\nSteep it for 3 minutes.')).toMatchObject({ pasted: true, sourceUrl: '' })
  })

  it('finds none where there is none', () => {
    for (const text of ['', ' \n ', '今晚吃什么', 'See you at 7 then!', 'Ingredients', '材料：', '1. 2. 3.', 'Ingredients\nStep 1\nStep 2', '材料\n第一步\n第二步', '😋😋😋', 'Shall we make this one on Sunday? Dad says he’ll buy the chicken.']) {
      expect(pastedRecipe(text), text).toBeNull()
    }
    // What people share from an app: a name, and a link to it.
    expect(pastedRecipe('可乐鸡翅这样做真的绝了 http://xhslink.com/a/AbCdE，复制本条信息，打开【小红书】App查看精彩内容！')).toBeNull()
  })

  // A page a site won't give to another app, selected and copied.
  it('finds the recipe in a whole page', () => {
    const page = [
      'Skip to content', 'Home', 'Recipes', 'About me', 'Dinner', 'Soups', 'Contact', ...Array.from({ length: 30 }, (_, i) => `Popular recipe ${'abcdefghij'[i % 10].toUpperCase()}`),
      'Creamy Pumpkin Soup', 'By Jo on 3 March', 'Jump to recipe',
      'This creamy pumpkin soup is what we have when it rains. My grandmother made it with 3 pumpkins from her garden, and it was always gone by the evening.',
      ...Array.from({ length: 20 }, () => 'There’s something about a pumpkin soup that makes a house feel warm, and it freezes well, so I tend to make twice as much as we need of it.'),
      'Creamy Pumpkin Soup', 'Serves 4', 'Prep time: 15 minutes', 'Print', 'Ingredients', '1 kg pumpkin, cubed', '1 onion, chopped', '750 ml vegetable stock', '100 ml cream', 'salt', '',
      'Instructions', 'Soften the onion in a little oil over a low heat.', 'Add the pumpkin and stock and simmer for 20 minutes.', 'Blend it until smooth, then stir in the cream.', '',
      'Did you make this recipe?', 'Tag me!', 'You might also like', 'Tomato Soup', 'Leek Soup', '24 comments', 'Ann says', 'Lovely! I used 2 cups of milk instead of the cream.', 'Reply', ...Array.from({ length: 20 }, () => 'So good!'),
    ].join('\n')
    expect(filled(page)).toEqual({
      title: 'Creamy Pumpkin Soup', servings: '4', prep: '15', cook: '', source: '', notes: '',
      ingredients: ['pumpkin, cubed|1|kg', 'onion, chopped|1|', 'vegetable stock|750|ml', 'cream|100|ml', 'salt||'],
      steps: ['Soften the onion in a little oil over a low heat.', 'Add the pumpkin and stock and simmer for 20 minutes.', 'Blend it until smooth, then stir in the cream.'],
    })
  })

  it('stays within what a recipe can hold', () => {
    const recipe = pastedRecipe(`Soup\nIngredients\n${'1 cup stock, homemade\n'.repeat(900)}Method\n1. Heat it.\nNotes\n${'It keeps for a week. '.repeat(3000)}`)!
    expect(recipe.ingredients.length).toBeLessThanOrEqual(200)
    expect(recipe.description!.length).toBeLessThanOrEqual(MAX_TEXT)
  })

  // A row of the same emoji once took it longer than anyone would wait, and so
  // did empty lines; the rest of these are made to. With a Chinese character at
  // the end, as without one there's much that needn't even be looked for.
  it.each(['😋', '👨‍👩‍👧 ', '1️⃣', ' ', '\n', '\r\n', '- ', '**', '#a ', '蛋1个', '1个，', '一、', '材料：', '酱：', '1 cup ', 'a: ', '(', '【', 'https://a.b/', '!'])('is quick about any number of %j', (bit) => {
    const start = performance.now()
    pastedRecipe(`1 ${bit.repeat(4000).slice(0, 4000)} 切\n`.repeat(MAX_PASTED / 4000))
    pastedRecipe(`${bit.repeat(MAX_PASTED / bit.length - 1)}切`)
    expect(performance.now() - start).toBeLessThan(3000)
  })
})
