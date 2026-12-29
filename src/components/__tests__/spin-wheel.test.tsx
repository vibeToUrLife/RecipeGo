import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SpinWheel } from '@/components/spin-wheel'
import { EVERYTHING, keepLook } from '@/lib/recipe/last-look'
import { aRecipe } from '@/lib/__tests__/a-recipe'

const recipes = (titles: string[]) => titles.map((title, i) => aRecipe({ id: `r${i}`, title }))
const labels = (container: HTMLElement) => [...container.querySelectorAll('text')].map((el) => el.textContent)
const wheel = (container: HTMLElement) => container.querySelector('svg')!.parentElement!

describe('SpinWheel', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    keepLook(null, EVERYTHING)
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('stops with the recipe it names under the pointer', () => {
    const list = recipes(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
    const { container } = render(<SpinWheel recipes={list} roomId={null} />)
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

  it('keeps its corners, as it turns, off the button and inside the screen', () => {
    const { container } = render(<SpinWheel recipes={recipes(['A', 'B', 'C'])} roomId={null} />)
    expect(wheel(container).parentElement).toHaveClass('overflow-hidden')
  })

  it('writes each name in the colour that can be read on its slice', () => {
    const { container } = render(<SpinWheel recipes={recipes(['A', 'B', 'C', 'D'])} roomId={null} />)
    const fills = (what: string) => [...container.querySelectorAll(what)].map((el) => el.getAttribute('fill'))
    expect(fills('path')).toEqual(['var(--primary)', 'var(--accent)', 'var(--secondary)', 'var(--primary)'])
    expect(fills('text')).toEqual(['var(--primary-foreground)', 'var(--accent-foreground)', 'var(--secondary-foreground)', 'var(--primary-foreground)'])
  })

  it('cuts a name to its slice, a Chinese one sooner', () => {
    const { container, rerender } = render(<SpinWheel recipes={recipes(['外婆的家常红烧肉配青菜', 'Mapo tofu'])} roomId={null} />)
    expect(labels(container)).toEqual(['外婆的家常红烧肉配青菜', 'Mapo tofu'])
    rerender(<SpinWheel recipes={recipes(Array.from({ length: 12 }, (_, i) => (i % 2 ? '外婆的家常红烧肉配青菜' : 'Pumpkin risotto')))} roomId={null} />)
    expect(labels(container).slice(0, 2)).toEqual(['Pumpki…', '外婆的…'])
  })

  const mixed = [aRecipe({ id: 'a', title: 'Roast', kind: 'meat' }), aRecipe({ id: 'b', title: 'Miso', kind: 'soup' }), aRecipe({ id: 'c', title: 'Laksa', kind: 'soup' })]

  it('has only the recipes chosen on it, which can’t be changed while it turns', () => {
    const { container } = render(<SpinWheel recipes={mixed} roomId={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Soups' }))
    expect(labels(container)).toEqual(['Miso', 'Laksa'])
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(screen.getByRole('button', { name: 'Meat' })).toBeDisabled()
    act(() => { vi.advanceTimersByTime(4300) })
    expect(['Miso', 'Laksa']).toContain(screen.getByRole('heading').textContent)
    // Another choice, and the dish it stopped at isn't on it any more.
    fireEvent.click(screen.getByRole('button', { name: 'Meat' }))
    expect(screen.queryByRole('heading')).toBeNull()
    expect(labels(container)).toEqual(['Roast'])
  })

  it('starts with what the list it was opened from was showing', () => {
    keepLook('room-1', { q: 'miso', filter: { favourite: false, quick: false, category: 'soup' } })
    const { container } = render(<SpinWheel recipes={mixed} roomId="room-1" />)
    expect(labels(container)).toEqual(['Miso', 'Laksa'])
  })

  it('says so when there’s none like that, and there’s nothing to spin', () => {
    keepLook(null, { q: '', filter: { favourite: true, quick: false, category: null } })
    render(<SpinWheel recipes={mixed} roomId={null} />)
    expect(screen.getByText('No recipes like that.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Favourites' }))
    expect(screen.getByRole('button', { name: 'Spin' })).toBeInTheDocument()
  })
})
