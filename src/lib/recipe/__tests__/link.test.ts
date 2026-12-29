// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { asLink, linkIn } from '@/lib/recipe/link'

describe('asLink', () => {
  it('takes a text that’s nothing but a link, https:// or not', () => {
    expect(asLink(' https://www.xiachufang.com/recipe/100352761/\n')).toBe('https://www.xiachufang.com/recipe/100352761/')
    expect(asLink('www.recipetineats.com/fried-rice/')).toBe('https://www.recipetineats.com/fried-rice/')
    expect(asLink('example.com?r=1')).toBe('https://example.com?r=1')
    expect(asLink('file:///etc/passwd')).toBe('file:///etc/passwd') // a bad one, not a text
  })
  it('takes nothing else', () => {
    for (const text of ['', 'Pancakes', '2.5', 'Mix. Bake.', 'https://example.com/ is where it is', 'https://a.example\nhttps://b.example', '番茄炒蛋']) expect(asLink(text), text).toBeNull()
  })
})

describe('linkIn', () => {
  it('finds the first link in a message, without what comes after it', () => {
    expect(linkIn('Look at this one! https://www.bbcgoodfood.com/recipes/chicken-pie. Shall we?')).toBe('https://www.bbcgoodfood.com/recipes/chicken-pie')
    expect(linkIn('可乐鸡翅 http://xhslink.com/a/AbCdE，复制本条信息，打开【小红书】App')).toBe('http://xhslink.com/a/AbCdE')
    expect(linkIn('51 【可乐鸡翅】 😆 AbC 😆 https://www.xiaohongshu.com/discovery/item/66aa?source=webshare&xsec_token=AB1c=')).toBe('https://www.xiaohongshu.com/discovery/item/66aa?source=webshare&xsec_token=AB1c=')
    expect(linkIn('(from https://a.example/x) and https://b.example')).toBe('https://a.example/x')
  })
  it('gives the same answer when asked again', () => {
    expect([1, 2, 3].map(() => linkIn('see https://a.example'))).toEqual(Array(3).fill('https://a.example'))
    expect(linkIn('no link here')).toBeNull()
  })
  it('passes over one that leads nowhere', () => {
    expect(linkIn('http://, or was it https://a.example/x?')).toBe('https://a.example/x')
    expect(linkIn('https://...')).toBeNull()
  })
  it('is quick about a long row of what ends a sentence', () => {
    const start = performance.now()
    expect(linkIn(`https://a.example/x${'!'.repeat(100_000)}去`)).toBe('https://a.example/x')
    expect(performance.now() - start).toBeLessThan(1000)
  })
})
