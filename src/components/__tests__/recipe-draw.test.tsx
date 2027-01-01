import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecipeDraw } from '@/components/recipe-draw'
import { EVERYTHING, keepLook } from '@/lib/recipe/last-look'
import type { LibraryRecipe } from '@/lib/db-types'
import { aRecipe } from '@/lib/__tests__/a-recipe'

const named = (titles: string[]) => titles.map((title) => aRecipe({ id: title, title, kind: 'meat' }))
const many = named(Array.from({ length: 40 }, (_, i) => `Dish ${i}`))

// A table of its own for each test: what's on one is kept for later.
let room = 0
const put = (recipes: LibraryRecipe[], roomId: string | null = `room-${++room}`) => {
  const page = render(<RecipeDraw recipes={recipes} roomId={roomId} />)
  return { ...page, roomId, now: (now: LibraryRecipe[]) => page.rerender(<RecipeDraw recipes={now} roomId={roomId} />) }
}
const faceDown = () => screen.queryAllByRole('button', { name: /^Card \d, face down$/ })
const faceUp = () => screen.queryAllByRole('button').filter((button) => button.style.getPropertyValue('--from') && !faceDown().includes(button))
const names = () => faceUp().map((card) => card.textContent)
const shown = () => screen.queryByRole('heading')?.textContent ?? null
// Every card there is, and what each is found to be.
const turnAll = () => {
  const cards = faceDown().map((card) => { fireEvent.click(card); return shown()! })
  expect(faceDown()).toEqual([])
  return cards
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const scrolledTo = vi.fn()
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.scrollIntoView = scrolledTo
})
afterEach(() => {
  cleanup()
  keepLook(null, EVERYTHING)
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('RecipeDraw', () => {
  it('deals three cards, face down, however many recipes there are', () => {
    put(many)
    expect(faceDown()).toHaveLength(3)
    expect(screen.getByRole('status')).toHaveTextContent('Dealt from 40 recipes. Tap one to turn it over.')
    expect(document.body).not.toHaveTextContent(/Dish/)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('turns one over, and says which it is', () => {
    put(named(['Laksa']).concat(aRecipe({ id: 'mapo', title: 'Mapo tofu', prep_minutes: 5, cook_minutes: 15, ingredient_names: ['tofu', 'pork mince'] })))
    expect(turnAll()).toContain('Mapo tofu')
    fireEvent.click(screen.getByRole('button', { name: 'Mapo tofu' }))
    expect(screen.getByRole('status')).toHaveTextContent('Tonight, make:Mapo tofu20 min · tofu, pork mince')
    expect(screen.getByRole('link', { name: 'View recipe' })).toHaveAttribute('href', '/recipes/mapo')
    // Where it says so may be off a small screen.
    expect(scrolledTo).toHaveBeenLastCalledWith({ block: 'nearest', behavior: 'smooth' })
  })

  it('lets them look at the others, and go back to one', () => {
    put(many)
    fireEvent.click(faceDown()[1])
    const first = shown()
    fireEvent.click(faceDown()[0])
    expect(shown()).not.toBe(first)
    expect(faceUp().map((card) => card.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    fireEvent.click(faceUp()[1])
    expect(shown()).toBe(first)
    expect(names()).toContain(first)
    expect(faceDown()).toHaveLength(1)
  })

  it('draws again, with what they’ve seen after all the rest', () => {
    put(many.slice(0, 12))
    const seen: string[] = []
    for (let draw = 0; draw < 4; draw++) {
      expect(faceDown()).toHaveLength(3)
      seen.push(...turnAll())
      const cards = faceUp()
      press('Draw again')
      expect(shown()).toBeNull()
      // Others, rather than these turned back: that'd show what they've become.
      for (const card of cards) expect(card).not.toBeInTheDocument()
    }
    expect(new Set(seen).size).toBe(12)
  })

  it('goes on from the cards after a key has drawn again, and only then', () => {
    put(many)
    fireEvent.click(faceDown()[2])
    fireEvent.click(screen.getByRole('button', { name: 'Draw again' }), { detail: 1 })
    expect(document.body).toHaveFocus()
    fireEvent.click(faceDown()[2])
    fireEvent.click(screen.getByRole('button', { name: 'Draw again' }), { detail: 0 })
    expect(faceDown()[0]).toHaveFocus()
  })

  it('has a card for each of a few, and nothing to draw again with one', () => {
    put(many.slice(0, 2))
    expect(faceDown()).toHaveLength(2)
    cleanup()
    put(many.slice(0, 1))
    expect(screen.getByRole('status')).toHaveTextContent('Tap it to turn it over.')
    fireEvent.click(faceDown()[0])
    expect(shown()).toBe('Dish 0')
    expect(screen.queryByRole('button', { name: 'Draw again' })).toBeNull()
  })

  const mixed = [aRecipe({ id: 'a', title: 'Roast', kind: 'meat' }), aRecipe({ id: 'b', title: 'Miso', kind: 'soup' }), aRecipe({ id: 'c', title: 'Laksa', kind: 'soup' })]

  it('deals from the recipes chosen only', () => {
    put(mixed)
    fireEvent.click(faceDown()[0])
    press('Soups')
    expect(shown()).toBeNull()
    expect(faceDown()).toHaveLength(2)
    expect(turnAll().sort()).toEqual(['Laksa', 'Miso'])
  })

  it('starts with what the list it was opened from was showing', () => {
    keepLook('soups', { q: 'miso', filter: { favourite: false, quick: false, category: 'soup' } })
    put(mixed, 'soups')
    expect(screen.getByRole('button', { name: 'Soups' })).toHaveAttribute('aria-pressed', 'true')
    expect(faceDown()).toHaveLength(2)
  })

  it('says so when there’s none like that, or none at all', () => {
    keepLook('hearts', { q: '', filter: { favourite: true, quick: false, category: null } })
    put(mixed, 'hearts')
    expect(screen.getByText('No recipes like that.')).toBeInTheDocument()
    expect(faceDown()).toEqual([])
    press('Favourites')
    expect(faceDown()).toHaveLength(3)
    cleanup()
    put([])
    expect(screen.getByText(/^Add a few recipes first/)).toBeInTheDocument()
  })

  it('leaves out what’s no meal, and says so, unless it’s asked for', () => {
    put([...mixed, aRecipe({ id: 'd', title: 'Chilli sauce', kind: 'sauce' })])
    expect(screen.getByRole('status')).toHaveTextContent('Dealt from 3 recipes')
    expect(screen.getByRole('status')).toHaveTextContent('Desserts, drinks and sauces aren’t picked')
    press('Sauces & dips')
    expect(screen.getByRole('status')).not.toHaveTextContent('aren’t picked')
    fireEvent.click(faceDown()[0])
    expect(shown()).toBe('Chilli sauce')
  })

  it('is as they left it, gone back to from the recipe; opened anew, it’s dealt anew', () => {
    const { roomId, unmount } = put(mixed)
    press('Soups')
    fireEvent.click(faceDown()[1])
    const [first, cards] = [shown(), names()]
    unmount()

    window.dispatchEvent(new PopStateEvent('popstate'))
    const back = put(mixed, roomId)
    expect(shown()).toBe(first)
    expect(names()).toEqual(cards)
    expect(faceDown()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Soups' })).toHaveAttribute('aria-pressed', 'true')
    back.unmount()

    put(mixed, roomId)
    expect(shown()).toBeNull()
    expect(faceDown()).toHaveLength(3)
  })

  it('remembers what they’ve seen, opened anew', () => {
    const first = put(many.slice(0, 6))
    const seen = turnAll()
    first.unmount()
    put(many.slice(0, 6), first.roomId)
    expect(turnAll().filter((name) => seen.includes(name))).toEqual([])
  })

  it('takes away the card of a recipe someone else deletes, and deals again once there’s none', () => {
    const { now } = put(many.slice(0, 3))
    fireEvent.click(faceDown()[0])
    const gone = shown()
    now(many.slice(0, 3).filter(({ title }) => title !== gone))
    expect(shown()).toBeNull()
    expect(faceUp()).toEqual([])
    expect(faceDown()).toHaveLength(2)
    now(many.slice(20))
    expect(faceDown()).toHaveLength(3)
    fireEvent.click(faceDown()[2])
    expect(shown()).toMatch(/^Dish [23]/)
    now([])
    expect(screen.getByText(/^Add a few recipes first/)).toBeInTheDocument()
  })

  describe('on the page the server sent', () => {
    let host: HTMLElement
    beforeEach(() => {
      host = document.createElement('div')
      host.innerHTML = renderToString(<RecipeDraw recipes={many} roomId={`room-${++room}`} />)
      document.body.append(host)
    })
    afterEach(() => host.remove())
    const wrong = vi.fn()
    const wake = () => hydrateRoot(host, <RecipeDraw recipes={many} roomId={`room-${room}`} />, { onRecoverableError: wrong })

    it('deals once it’s there, as the server would have dealt others', async () => {
      expect(host).not.toHaveTextContent(/Dish/)
      expect(within(host).getAllByRole('button', { name: /face down/ })).toHaveLength(3)
      const root = await act(async () => wake())
      expect(wrong).not.toHaveBeenCalled()
      fireEvent.click(faceDown()[0])
      expect(shown()).toMatch(/^Dish/)
      act(() => root.unmount())
    })

    it('turns over a card tapped before that', async () => {
      const root = await act(async () => {
        const root = wake()
        within(host).getAllByRole('button', { name: /face down/ })[1].click()
        return root
      })
      expect(wrong).not.toHaveBeenCalled()
      expect(shown()).toMatch(/^Dish/)
      expect(names()).toEqual([shown()])
      expect(faceDown()).toHaveLength(2)
      act(() => root.unmount())
    })
  })
})
