import { describe, it, expect } from 'vitest'
import { translate } from '@/lib/i18n'

describe('translate', () => {
  it('fills in what’s given', () => {
    expect(translate('en', 'cookMode.stepOf', { n: 2, total: 5 })).toBe('Step 2 of 5')
    expect(translate('zh', 'cookMode.stepOf', { n: 2, total: 5 })).toBe('第 2 步 / 共 5 步')
  })

  it('says one of something as one, in English', () => {
    expect(translate('en', 'card.servingsCount', { n: 1 })).toBe('1 serving')
    expect(translate('en', 'card.servingsCount', { n: 2 })).toBe('2 servings')
    expect(translate('zh', 'card.servingsCount', { n: 1 })).toBe('1 份')
  })

  it('shows the key of a text that isn’t there', () => {
    expect(translate('en', 'no.such')).toBe('no.such')
  })
})
