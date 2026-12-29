import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { AtHome } from '@/components/at-home'
import { I18nProvider } from '@/components/i18n-provider'
import { atHomeFor } from '@/lib/cook/at-home'

vi.mock('server-only', () => ({}))

const says = (name: string, home: Record<string, string>, locale: 'en' | 'zh' = 'zh') => {
  const atHome = atHomeFor([name], Object.entries(home).map(([its, amount]) => ({ name: its, amount: amount || null })))
  return render(<I18nProvider locale={locale}><AtHome name={name} atHome={atHome} /></I18nProvider>).container.textContent!.trim()
}

it('says it’s at home, how much of it, and what it is, where the recipe doesn’t', () => {
  expect(says('番茄', { 番茄: '' })).toBe('家里有')
  expect(says(' 番茄 2个，切块', { 番茄: '3个' })).toBe('家里有：3个')
  expect(says('番茄', { 西红柿: '' })).toBe('家里有：西红柿')
  expect(says('番茄', { 西红柿: '2个', 番茄: '1袋' })).toBe('家里有：2个 + 1袋')
  expect(says('鸡肉', { 鸡腿: '4只', 鸡胸肉: '' })).toBe('家里有：鸡腿 4只、鸡胸肉')
  expect(says('鸡肉', { 鸡肉: '', 鸡胸肉: '' })).toBe('家里有：鸡肉、鸡胸肉')
  expect(says('Chicken', { 'chicken thighs': '500 g' }, 'en')).toBe('At home: Chicken thighs 500 g')
  expect(says('3 large Eggs, beaten', { eggs: '' }, 'en')).toBe('At home')
})

it('says which, of several that go by one name', () => {
  expect(says('番茄或土豆', { 番茄: '' })).toBe('家里有：番茄')
  expect(says('番茄、土豆', { 番茄: '2个', 土豆: '' })).toBe('家里有：番茄 2个、土豆')
})

it('says nothing of what isn’t', () => {
  expect(says('番茄', { 土豆: '' })).toBe('')
  // Wings are chicken, but not what's meant where a recipe just says chicken.
  expect(says('鸡肉', { 鸡翅: '' })).toBe('')
  expect(render(<I18nProvider locale="en"><AtHome name="Eggs" /></I18nProvider>).container).toBeEmptyDOMElement()
})
