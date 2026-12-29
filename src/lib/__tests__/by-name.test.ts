// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { byName } from '@/lib/by-name'

describe('names in order', () => {
  const names = ['鸡蛋', 'Yam', '白菜', 'XO酱', 'apple', 'Éclair', '7up', '（新鲜）菠菜', 'eggs', '番茄', '紫菜']

  it('go by the alphabet in English, with Chinese ones after the rest', () => {
    expect([...names].sort(byName('en'))).toEqual(['7up', 'apple', 'Éclair', 'eggs', 'XO酱', 'Yam', '（新鲜）菠菜', '白菜', '番茄', '鸡蛋', '紫菜'])
  })

  it('go by how they’re said in Chinese', () => {
    const chinese = [...names].sort(byName('zh')).filter((name) => /^\p{Script=Han}/u.test(name))
    expect(chinese).toEqual(['白菜', '番茄', '鸡蛋', '紫菜'])
  })

  // Else sorting them comes out as it happens.
  it('are never before one another in a circle', () => {
    for (const locale of ['en', 'zh'] as const) {
      const compare = byName(locale), sorted = [...names].sort(compare)
      for (let i = 0; i < sorted.length; i++) for (let j = i; j < sorted.length; j++) expect(Math.sign(compare(sorted[i], sorted[j]))).toBe(i === j ? 0 : -1)
    }
  })
})
