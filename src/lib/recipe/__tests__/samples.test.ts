import { describe, expect, it } from 'vitest'
import { guessCategory } from '@/lib/recipe/guess-category'
import { MAX_INGREDIENT, MAX_QUANTITY, MAX_TITLE } from '@/lib/recipe/limits'
import { samplesIn } from '@/lib/recipe/samples'
import { VALID_UNITS } from '@/lib/unit-options'

describe.each(['zh', 'en'] as const)('the sample recipes in %s', (locale) => {
  const samples = samplesIn(locale)

  it('are each of another kind, and are found by it', () => {
    const kinds = samples.map((sample) => sample.category)
    expect(new Set(kinds).size).toBe(kinds.length)
    expect(samples.map((sample) => guessCategory(sample.title, sample.ingredients.map((i) => i.name)))).toEqual(kinds)
  })

  it('have names of their own, for the library takes each only once', () => {
    expect(new Set(samples.map((sample) => sample.title.toLowerCase())).size).toBe(samples.length)
  })

  it('are what the form would send: amounts read out of the lines, and steps in order', () => {
    for (const sample of samples) {
      expect(sample.title.length).toBeLessThanOrEqual(MAX_TITLE)
      expect(sample.description).toBeTruthy()
      expect(sample.room_id).toBeNull()
      expect(sample.ingredients.map((i) => i.position)).toEqual(sample.ingredients.map((_, i) => i))
      expect(sample.steps.map((s) => s.step_number)).toEqual(sample.steps.map((_, i) => i + 1))
      for (const { name, quantity, unit } of sample.ingredients) {
        expect(name).not.toMatch(/\d/)
        expect(name.length).toBeLessThanOrEqual(MAX_INGREDIENT)
        if (quantity !== null) expect(quantity > 0 && quantity <= MAX_QUANTITY).toBe(true)
        expect(unit === null || VALID_UNITS.includes(unit)).toBe(true)
        if (unit) expect(quantity).not.toBeNull()
      }
    }
  })

  it('use in their steps what they have among their ingredients', () => {
    // By its last word, or last two characters: 生抽 in 加生抽和盐.
    for (const sample of samples) {
      const steps = sample.steps.map((s) => s.text.toLowerCase()).join(' ')
      const names = sample.ingredients.map(({ name }) => name.replace(/（.*）/, '').toLowerCase())
      const unused = names.filter((name) => !steps.includes(locale === 'en' ? name.split(' ').at(-1)!.replace(/(e?s|y)$/, '') : name.slice(0, 2)))
      expect([sample.title, unused]).toEqual([sample.title, []])
    }
  })
})

it('has the same dishes in both languages', () => {
  const shape = (locale: 'zh' | 'en') => samplesIn(locale).map(({ category, servings, prep_minutes, cook_minutes, steps }) => ({ category, servings, prep_minutes, cook_minutes, steps: steps.length }))
  expect(shape('en')).toEqual(shape('zh'))
})
