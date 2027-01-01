import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drafts, forgetAllDrafts, forgetDraft, keepDraft, timesForgotten } from '@/lib/recipe/drafts'
import { blankValues, isNew, sameValues, typedOver, type RecipeFormValues } from '@/lib/recipe/form-values'

const soup: RecipeFormValues = { ...blankValues('room-1'), title: 'Soup', ingredients: [{ name: 'leek', qty: '200', unit: 'g' }] }
const DAY = 24 * 60 * 60_000
const titles = (owner: string, recipeId: string | null) => drafts(owner, recipeId).map(({ values }) => values.title)

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('a draft', () => {
  it('is found by whose it is and what it’s of', () => {
    const mine = keepDraft('u1', null, soup, null)
    keepDraft('u1', 'r1', { ...soup, title: 'Stew' }, null)
    expect(drafts('u1', null)).toEqual([mine])
    expect(mine?.values).toEqual(soup)
    expect(titles('u1', 'r1')).toEqual(['Stew'])
    expect([drafts('u2', null), drafts('u1', 'r2'), drafts('u1', 'r')]).toEqual([[], [], []])
    forgetDraft(mine)
    expect([titles('u1', null), titles('u1', 'r1')]).toEqual([[], ['Stew']])
  })

  // Two windows with a new recipe: whatever was done in the one wrote over, or
  // threw away, what was typed in the other.
  it('is a form’s own: another that’s open keeps one beside it', () => {
    vi.useFakeTimers({ now: new Date('2027-01-01') })
    const one = keepDraft('u1', null, soup, null)
    vi.advanceTimersByTime(1000)
    const other = keepDraft('u1', null, { ...soup, title: 'Stew' }, null)
    expect(titles('u1', null)).toEqual(['Stew', 'Soup']) // the newest first
    vi.advanceTimersByTime(1000)
    const later = keepDraft('u1', null, { ...soup, title: 'Leek soup' }, one)
    expect(titles('u1', null)).toEqual(['Leek soup', 'Stew'])
    forgetDraft(other)
    expect(drafts('u1', null)).toEqual([later])
  })

  it('that another window has gone on with isn’t written over, or thrown away', () => {
    vi.useFakeTimers({ now: new Date('2027-01-01') })
    const found = keepDraft('u1', 'r1', soup, null) // and both are filled with it
    vi.advanceTimersByTime(1000)
    keepDraft('u1', 'r1', { ...soup, title: 'Leek soup' }, found)
    forgetDraft(found)
    expect(titles('u1', 'r1')).toEqual(['Leek soup'])
    vi.advanceTimersByTime(1000)
    keepDraft('u1', 'r1', { ...soup, title: 'Cold soup' }, found)
    expect(titles('u1', 'r1')).toEqual(['Cold soup', 'Leek soup'])
  })

  it('is given up after half a year, the others staying', () => {
    vi.useFakeTimers({ now: new Date('2027-01-01') })
    keepDraft('u1', 'old', soup, null)
    vi.setSystemTime(Date.now() + 100 * DAY)
    keepDraft('u1', 'newer', soup, null)
    vi.setSystemTime(Date.now() + 90 * DAY)
    expect([titles('u1', 'old'), titles('u1', 'newer')]).toEqual([[], ['Soup']])
    expect(localStorage).toHaveLength(1)
  })

  // Kept by the version of the app before, as a save had no answer: the page
  // that's loaded after it is this one.
  it('is also what the last version of the app kept', () => {
    sessionStorage.setItem('recipego:unsaved-recipe:new', JSON.stringify(soup))
    expect(drafts('u1', null).map(({ values }) => values)).toEqual([soup])
    expect(sessionStorage).toHaveLength(0)
    const [mine] = drafts('u1', null)
    expect(mine.values).toEqual(soup)
    forgetDraft(mine)
    expect(drafts('u1', null)).toEqual([])
  })

  it('isn’t whatever else may be there, and nothing of that gets in the way', () => {
    for (const odd of ['', 'null', '5', '"x"', '[]', '{', '{"values":{}}', '{"values":{"title":"x","ingredients":5,"steps":[]},"at":9e15}']) {
      localStorage.setItem('recipego:draft:u1:new:1', odd)
      localStorage.setItem('recipego:draft:u1:other:1', odd)
      sessionStorage.setItem('recipego:unsaved-recipe:new', odd)
      expect(drafts('u1', null), odd).toEqual([])
    }
    keepDraft('u1', null, soup, null)
    expect(titles('u1', null)).toEqual(['Soup'])
    expect(localStorage.getItem('recipego:draft:u1:other:1')).not.toBeNull() // dated ahead: kept till then
  })

  it('from a version that knew of fewer boxes has the others empty', () => {
    localStorage.setItem('recipego:draft:u1:new:1', JSON.stringify({ values: { title: 'Soup', ingredients: [], steps: [] }, at: Date.now() }))
    expect(drafts('u1', null)[0].values).toEqual({ ...blankValues(null), title: 'Soup', ingredients: [], steps: [] })
  })

  it('is nobody’s any more once they sign out, and nothing else goes with them', () => {
    keepDraft('u1', null, soup, null)
    keepDraft('u2', 'r1', soup, null)
    sessionStorage.setItem('recipego:unsaved-recipe:r1', JSON.stringify(soup))
    localStorage.setItem('theme', 'dark')
    const before = timesForgotten()
    forgetAllDrafts()
    expect([drafts('u1', null), drafts('u2', 'r1'), drafts('u1', 'r1')]).toEqual([[], [], []])
    expect(localStorage.getItem('theme')).toBe('dark')
    expect(timesForgotten()).toBe(before + 1)
  })

  it('isn’t kept on a phone that’s full or won’t have it, which it says, and nothing breaks', () => {
    const mine = keepDraft('u1', null, soup, null)
    sessionStorage.setItem('recipego:unsaved-recipe:new', JSON.stringify({ ...soup, title: 'Stew' }))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    expect(keepDraft('u1', null, { ...soup, title: 'Leek soup' }, mine)).toBeNull()
    expect(titles('u1', null)).toEqual(['Stew', 'Soup']) // what there is still is
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
    expect([keepDraft('u1', null, soup, mine), drafts('u1', null)]).toEqual([null, []])
    expect(() => { forgetDraft(mine); forgetAllDrafts() }).not.toThrow()
  })
})

// Somebody gave the recipe another photo since: saved with the old one, which
// wasn't there any more, it ended up with none.
describe('what was typed, over the recipe as it is now', () => {
  const now = { ...soup, photo: 'u2/theirs.jpg', photoWas: 'u2/theirs.jpg', seen: 'now' }
  it('has the photo it has now, if nobody touched it here', () => {
    expect(typedOver(now, { ...soup, title: 'Stew', photo: 'u1/old.jpg', photoWas: 'u1/old.jpg', seen: 'then' }))
      .toEqual({ ...soup, title: 'Stew', photo: 'u2/theirs.jpg', photoWas: 'u2/theirs.jpg', seen: 'then' })
  })
  it('keeps one that was picked and isn’t in the recipe yet', () => {
    const mine = { ...soup, photo: 'u1/new.jpg', photoWas: 'u1/old.jpg' }
    expect(typedOver(now, mine)).toBe(mine)
  })
})

describe('what’s in the boxes as the page comes to life', () => {
  const blank = blankValues('room-1')
  it('is nothing new if it’s what the form was opened with, or what was typed before', () => {
    expect(isNew(blank, [blank])).toBe(false)
    expect(isNew({ ...blank, title: 'Soup ' }, [blank, soup])).toBe(false) // put back by the browser
    expect(isNew(soup, [blank, soup])).toBe(false)
  })
  it('is if it’s in neither', () => {
    expect(isNew({ ...blank, title: 'S' }, [blank])).toBe(true)
    expect(isNew({ ...blank, title: 'Stew' }, [blank, soup])).toBe(true)
    expect(isNew({ ...blank, ingredients: [{ name: 'leek', qty: '', unit: '' }] }, [blank, soup])).toBe(true)
    expect(isNew({ ...blank, steps: [{ text: 'Soup', photo: '' }] }, [blank, soup])).toBe(true)
  })
})

describe('the same recipe', () => {
  it('is that whatever’s empty or at the end of a box', () => {
    const more = { ...soup, title: 'Soup ', description: '\r\n', ingredients: [...soup.ingredients, { name: ' ', qty: '', unit: '' }], steps: [{ text: ' ', photo: '' }], seen: 'later', photoWas: 'x' }
    expect(sameValues(soup, more)).toBe(true)
    expect(sameValues({ ...soup, description: 'a\nb' }, { ...soup, description: 'a\r\nb' })).toBe(true)
    // Nor is a line break in a box that can't have any.
    expect(sameValues({ ...soup, ingredients: [{ name: 'flour\nsifted', qty: '', unit: '' }] }, { ...soup, ingredients: [{ name: 'floursifted', qty: '', unit: '' }] })).toBe(true)
  })

  it.each([
    { title: 'Stew' }, { room: '' }, { servings: '2' }, { category: 'soup' }, { photo: 'u1/a.jpg' }, { ingredients: [] },
    { ingredients: [{ name: 'leek', qty: '200', unit: 'kg' }] }, { steps: [{ text: '', photo: 'u1/b.jpg' }] },
  ])('isn’t with %o', (change) => {
    expect(sameValues(soup, { ...soup, ...change })).toBe(false)
  })
})
