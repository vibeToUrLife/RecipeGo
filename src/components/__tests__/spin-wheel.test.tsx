import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SpinWheel } from '@/components/spin-wheel'
import type { Recipe } from '@/lib/db-types'

const recipes = (titles: string[]) => titles.map((title, i) => ({ id: `r${i}`, title }) as Recipe)
const labels = (container: HTMLElement) => [...container.querySelectorAll('text')].map((el) => el.textContent)
const wheel = (container: HTMLElement) => container.querySelector('svg')!.parentElement!

describe('SpinWheel', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('stops with the recipe it names under the pointer', () => {
    const list = recipes(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
    const { container } = render(<SpinWheel recipes={list} />)
    for (const winner of [3, 0, 6, 6]) {
      vi.spyOn(Math, 'random').mockReturnValue((winner + 0.5) / list.length)
      fireEvent.click(screen.getByRole('button'))
      act(() => { vi.advanceTimersByTime(4300) })
      expect(screen.getByRole('heading')).toHaveTextContent(list[winner].title)
      // Slices run clockwise from the top; so does the turning.
      const turned = Number(/rotate\((.+)deg\)/.exec(wheel(container).style.transform)![1]) % 360
      expect(Math.floor(((360 - turned) % 360) / (360 / list.length))).toBe(winner)
    }
  })

  it('leaves the taps to the button, which its corners reach over as it turns', () => {
    const { container } = render(<SpinWheel recipes={recipes(['A', 'B', 'C'])} />)
    expect(wheel(container)).toHaveClass('pointer-events-none')
  })

  it('writes each name in the colour that can be read on its slice', () => {
    const { container } = render(<SpinWheel recipes={recipes(['A', 'B', 'C', 'D'])} />)
    const fills = (what: string) => [...container.querySelectorAll(what)].map((el) => el.getAttribute('fill'))
    expect(fills('path')).toEqual(['var(--primary)', 'var(--accent)', 'var(--secondary)', 'var(--primary)'])
    expect(fills('text')).toEqual(['var(--primary-foreground)', 'var(--accent-foreground)', 'var(--secondary-foreground)', 'var(--primary-foreground)'])
  })

  it('cuts a name to its slice, a Chinese one sooner', () => {
    const { container, rerender } = render(<SpinWheel recipes={recipes(['外婆的家常红烧肉配青菜', 'Mapo tofu'])} />)
    expect(labels(container)).toEqual(['外婆的家常红烧肉配青菜', 'Mapo tofu'])
    rerender(<SpinWheel recipes={recipes(Array.from({ length: 12 }, (_, i) => (i % 2 ? '外婆的家常红烧肉配青菜' : 'Pumpkin risotto')))} />)
    expect(labels(container).slice(0, 2)).toEqual(['Pumpki…', '外婆的…'])
  })
})
