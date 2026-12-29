import { describe, expect, it } from 'vitest'
import { goneFrom, planRandomFill, toPickFrom, weeksSince, type FillPick, type HomeFirst } from '@/lib/plan/random-fill'
import { NO_FILTER } from '@/lib/recipe/filter'
import { aRecipe } from '@/lib/__tests__/a-recipe'
import { MEAL_SLOTS, type MealSlot } from '@/lib/plan/week'

const MON = '2026-06-29'
const TUE = '2026-06-30'
const WED = '2026-07-01'
const WEEK = [MON, TUE, WED, '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05']
const ALL = [...MEAL_SLOTS]

const meal = (plan_date: string, meal_slot: MealSlot, recipe_id: string) => ({ plan_date, meal_slot, recipe_id })
const recipes = (n: number) => Array.from({ length: n }, (_, i) => `r${i + 1}`)
// A sequence of "random" numbers, the same every run.
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const inMeal = (picks: FillPick[], date: string, slot: MealSlot) =>
  picks.filter((p) => p.planDate === date && p.slot === slot).map((p) => p.recipeId)

describe('planRandomFill', () => {
  it('fills every chosen meal of every chosen day to the number asked for', () => {
    const picks = planRandomFill([], recipes(60), { perMeal: 2, slots: ALL, days: WEEK }, seeded())
    expect(picks).toHaveLength(7 * 3 * 2)
    for (const day of WEEK) for (const slot of MEAL_SLOTS) expect(inMeal(picks, day, slot)).toHaveLength(2)
  })

  it('adds only what a meal is short of: one taken off a meal of two, and one comes back', () => {
    // Two dishes a meal all week, then Monday's breakfast loses one.
    const full = planRandomFill([], recipes(60), { perMeal: 2, slots: ALL, days: WEEK }, seeded())
    const week = full.map((p) => meal(p.planDate, p.slot, p.recipeId))
    const gone = week.findIndex((e) => e.plan_date === MON && e.meal_slot === 'breakfast')
    const kept = week.filter((_, i) => i !== gone)

    const picks = planRandomFill(kept, recipes(60), { perMeal: 2, slots: ALL, days: WEEK }, seeded(7))
    expect(picks).toHaveLength(1)
    expect(picks[0]).toMatchObject({ planDate: MON, slot: 'breakfast' })
    // And with nothing missing, nothing is added.
    expect(planRandomFill(week, recipes(60), { perMeal: 2, slots: ALL, days: WEEK }, seeded(7))).toEqual([])
  })

  it('leaves a meal with more than that alone, taking nothing off', () => {
    const three = [meal(MON, 'dinner', 'r1'), meal(MON, 'dinner', 'r2'), meal(MON, 'dinner', 'r3')]
    expect(planRandomFill(three, recipes(10), { perMeal: 2, slots: ['dinner'], days: [MON] }, seeded())).toEqual([])
  })

  it('fills only the meals chosen', () => {
    const picks = planRandomFill([], recipes(30), { perMeal: 1, slots: ['lunch', 'dinner'], days: WEEK }, seeded())
    expect(picks).toHaveLength(14)
    expect(new Set(picks.map((p) => p.slot))).toEqual(new Set(['lunch', 'dinner']))
  })

  it('fills only the days chosen, each once however often it’s named', () => {
    const picks = planRandomFill([], recipes(30), { perMeal: 1, slots: ALL, days: [TUE, WED, TUE] }, seeded())
    expect(picks).toHaveLength(6)
    expect(new Set(picks.map((p) => p.planDate))).toEqual(new Set([TUE, WED]))
  })

  it('never gives a meal a recipe it already has, even the one least used on the week', () => {
    // r1 is on the week once, at Monday's dinner; r2 and r3 twice each elsewhere.
    const there = [
      meal(MON, 'dinner', 'r1'),
      meal(TUE, 'lunch', 'r2'), meal(WED, 'lunch', 'r2'),
      meal(TUE, 'dinner', 'r3'), meal(WED, 'dinner', 'r3'),
    ]
    for (let seed = 1; seed <= 25; seed++) {
      const two = planRandomFill(there, recipes(3), { perMeal: 2, slots: ['dinner'], days: [MON] }, seeded(seed))
      expect(two).toHaveLength(1)
      expect(['r2', 'r3']).toContain(two[0].recipeId)
      const three = planRandomFill(there, recipes(3), { perMeal: 3, slots: ['dinner'], days: [MON] }, seeded(seed))
      expect(three.map((p) => p.recipeId).sort()).toEqual(['r2', 'r3'])
    }
  })

  it('gives a meal as many as there are, with fewer recipes than asked for', () => {
    const picks = planRandomFill([], recipes(2), { perMeal: 5, slots: ['dinner'], days: [MON, TUE] }, seeded())
    expect(inMeal(picks, MON, 'dinner').sort()).toEqual(['r1', 'r2'])
    expect(inMeal(picks, TUE, 'dinner').sort()).toEqual(['r1', 'r2'])
    expect(planRandomFill([], [], { perMeal: 2, slots: ALL, days: WEEK }, seeded())).toEqual([])
  })

  it('repeats nothing on the week while a recipe is still unused, what’s on it already counted', () => {
    // 21 meals, 3 on the plan already, 21 recipes: each ends up on it exactly once.
    const there = [meal(MON, 'breakfast', 'r1'), meal(TUE, 'lunch', 'r2'), meal(WED, 'dinner', 'r3')]
    for (let seed = 1; seed <= 10; seed++) {
      const picks = planRandomFill(there, recipes(21), { perMeal: 1, slots: ALL, days: WEEK }, seeded(seed))
      expect(picks).toHaveLength(18)
      expect(new Set(picks.map((p) => p.recipeId)).size).toBe(18)
      expect(picks.map((p) => p.recipeId)).not.toEqual(expect.arrayContaining(['r1']))
    }
  })

  it('goes round every recipe again before any comes up a third time', () => {
    const picks = planRandomFill([], recipes(5), { perMeal: 1, slots: ALL, days: WEEK }, seeded(3))
    const times = recipes(5).map((id) => picks.filter((p) => p.recipeId === id).length)
    // 21 meals over 5 recipes: four each, and one a fifth time.
    expect(times.sort()).toEqual([4, 4, 4, 4, 5])
  })

  it('takes a dish not on that day yet over one that is, where it can', () => {
    // Two recipes each used once: r1 at Monday's lunch, r2 on Tuesday.
    const there = [meal(MON, 'lunch', 'r1'), meal(TUE, 'lunch', 'r2')]
    for (let seed = 1; seed <= 25; seed++) {
      const picks = planRandomFill(there, recipes(2), { perMeal: 1, slots: ['dinner'], days: [MON] }, seeded(seed))
      expect(picks).toEqual([{ planDate: MON, slot: 'dinner', recipeId: 'r2' }])
    }
  })

  it('doesn’t put a dish straight back on the meal it was just taken off', () => {
    // Every recipe on the week twice but r1, taken off Monday's breakfast: the
    // least used by far, and still not the one that comes back there.
    const there = recipes(5).slice(1).flatMap((id) => [meal(TUE, 'lunch', id), meal(WED, 'lunch', id)])
    const avoid = [{ planDate: MON, slot: 'breakfast' as const, recipeId: 'r1' }]
    for (let seed = 1; seed <= 25; seed++) {
      const picks = planRandomFill(there, recipes(5), { perMeal: 1, slots: ['breakfast'], days: [MON], avoid }, seeded(seed))
      expect(picks).toHaveLength(1)
      expect(picks[0].recipeId).not.toBe('r1')
    }
    // Without that, it's r1 every time.
    expect(planRandomFill(there, recipes(5), { perMeal: 1, slots: ['breakfast'], days: [MON] }, seeded())[0].recipeId).toBe('r1')
  })

  it('but may put it on another meal, and back on its own when there’s nothing else to give', () => {
    const avoid = [{ planDate: MON, slot: 'breakfast' as const, recipeId: 'r1' }]
    // Monday's lunch isn't where it was taken from.
    expect(planRandomFill([], ['r1'], { perMeal: 1, slots: ['lunch'], days: [MON], avoid }, seeded()))
      .toEqual([{ planDate: MON, slot: 'lunch', recipeId: 'r1' }])
    // Two recipes, r2 already at Monday's breakfast: r1 is all there is to add.
    expect(planRandomFill([meal(MON, 'breakfast', 'r2')], recipes(2), { perMeal: 2, slots: ['breakfast'], days: [MON], avoid }, seeded()))
      .toEqual([{ planDate: MON, slot: 'breakfast', recipeId: 'r1' }])
  })

  it('picks by chance: another run of numbers, another week', () => {
    const a = planRandomFill([], recipes(40), { perMeal: 1, slots: ALL, days: WEEK }, seeded(1))
    const b = planRandomFill([], recipes(40), { perMeal: 1, slots: ALL, days: WEEK }, seeded(2))
    const again = planRandomFill([], recipes(40), { perMeal: 1, slots: ALL, days: WEEK }, seeded(1))
    expect(a).toEqual(again)
    expect(a.map((p) => p.recipeId)).not.toEqual(b.map((p) => p.recipeId))
  })

  it('stays inside the list even on the very last number a random source can give', () => {
    const picks = planRandomFill([], recipes(4), { perMeal: 1, slots: ['dinner'], days: [MON] }, () => 1)
    expect(picks).toHaveLength(1)
    expect(recipes(4)).toContain(picks[0].recipeId)
  })
})

describe('planRandomFill, by what was eaten lately', () => {
  const dinners = (n: number) => ({ perMeal: 1, slots: ['dinner' as const], days: WEEK.slice(0, n) })
  const ids = (picks: FillPick[]) => picks.map((p) => p.recipeId)

  it('takes the ones not eaten lately first, then the one longest ago', () => {
    const lately = new Map([['r1', 1], ['r2', 3], ['r3', 2]])
    for (let seed = 1; seed < 20; seed++) {
      const picks = ids(planRandomFill([], recipes(5), { ...dinners(5), lately }, seeded(seed)))
      expect(new Set(picks.slice(0, 2))).toEqual(new Set(['r4', 'r5']))
      expect(picks.slice(2)).toEqual(['r2', 'r3', 'r1'])
    }
  })

  it('rather has one of last week than the same dish twice this week', () => {
    const lately = new Map([['r1', 1]])
    expect(ids(planRandomFill([meal(MON, 'lunch', 'r2')], recipes(2), { perMeal: 1, slots: ['dinner'], days: [MON], lately }, seeded()))).toEqual(['r1'])
    expect(ids(planRandomFill([meal(TUE, 'lunch', 'r2')], recipes(2), { perMeal: 1, slots: ['dinner'], days: [MON], lately }, seeded()))).toEqual(['r1'])
  })

  it('and one of last week than the dish just taken off that meal', () => {
    const avoid = [{ planDate: MON, slot: 'dinner' as const, recipeId: 'r1' }]
    expect(ids(planRandomFill([], recipes(2), { ...dinners(1), avoid, lately: new Map([['r2', 1]]) }, seeded()))).toEqual(['r2'])
  })
})

describe('planRandomFill, with what’s at home first', () => {
  const ids = (picks: FillPick[]) => picks.map((p) => p.recipeId)
  // What each recipe uses of what's at home, and how many things it wants besides.
  const home = (recipes: Record<string, [string[], number]>, over: Partial<HomeFirst> = {}): HomeFirst => ({
    today: MON, ahead: [], ...over, recipes: new Map(Object.entries(recipes).map(([id, [uses, missing]]) => [id, { uses, missing }])),
  })
  const dinners = { perMeal: 1, slots: ['dinner' as const], days: WEEK }
  const every = (run: (seed: number) => void) => { for (let seed = 1; seed <= 25; seed++) run(seed) }

  it('takes those that use some of it first, the less they want besides the sooner', () => {
    every((seed) => {
      const picks = ids(planRandomFill([], recipes(12), { ...dinners, home: home({ r3: [['fish'], 9], r7: [['egg'], 3], r9: [['pork'], 0], r12: [['leek'], 1] }) }, seeded(seed)))
      expect(picks[0]).toBe('r9')
      expect(new Set(picks.slice(1, 3))).toEqual(new Set(['r7', 'r12']))
      expect(picks[3]).toBe('r3')
      expect(new Set(picks).size).toBe(7)
    })
  })

  it('counts on each thing once: a dozen eggs don’t make a week of egg dishes', () => {
    const eggs = Object.fromEntries(recipes(8).map((id) => [id, [['egg'], 0] as [string[], number]]))
    const seen = new Set<string>()
    every((seed) => {
      const picks = ids(planRandomFill([], recipes(40), { ...dinners, home: home({ ...eggs, r9: [['egg', 'leek'], 2] }) }, seeded(seed)))
      // One with nothing to buy, then the leek's, and from there on any at all.
      expect(Number(picks[0].slice(1))).toBeLessThanOrEqual(8)
      expect(picks[1]).toBe('r9')
      for (const id of picks.slice(2)) seen.add(id)
    })
    expect(seen.size).toBeGreaterThan(30)
  })

  it('leaves alone what a meal still to come is to use', () => {
    const recipesAtHome = { r1: [['egg'], 0], r2: [['leek'], 3], r3: [['egg'], 1] } as Record<string, [string[], number]>
    every((seed) => {
      const fill = (ahead: string[]) => ids(planRandomFill([], recipes(9), { ...dinners, days: [TUE], home: home(recipesAtHome, { ahead }) }, seeded(seed)))
      expect(fill([])).toEqual(['r1'])
      // Its recipe may be one that isn't picked from, or has gone.
      expect(fill(['r3', 'gone'])).toEqual(['r2'])
    })
  })

  it('uses nothing up for a day that has passed', () => {
    const uses = home({ r1: [['egg'], 0] }, { today: WED })
    every((seed) => {
      const picks = planRandomFill([], recipes(2), { ...dinners, days: [MON, TUE, WED], perMeal: 1, home: uses, lately: new Map([['r1', 1]]) }, seeded(seed))
      expect(ids(picks).slice(0, 2)).toEqual(['r2', 'r1']) // as without
      // By Wednesday it's its turn, unless it came up by chance before.
      expect(ids(planRandomFill([], recipes(30), { ...dinners, days: [MON, TUE, WED], home: uses }, seeded(seed)))).toContain('r1')
    })
  })

  it('still repeats nothing before every recipe has had its turn, nor puts back what was taken off', () => {
    const uses = home({ r1: [['egg'], 0] })
    every((seed) => {
      expect(ids(planRandomFill([meal(MON, 'lunch', 'r1')], recipes(8), { ...dinners, home: uses }, seeded(seed)))).not.toContain('r1')
      const avoid = [{ planDate: MON, slot: 'dinner' as const, recipeId: 'r1' }]
      expect(ids(planRandomFill([], recipes(8), { ...dinners, days: [MON], avoid, home: uses }, seeded(seed)))).not.toContain('r1')
    })
  })

  it('goes by what was eaten lately among those as good', () => {
    const uses = home({ r1: [['egg'], 0], r2: [['leek'], 0], r3: [['pork'], 0] })
    every((seed) => expect(ids(planRandomFill([], recipes(20), { ...dinners, lately: new Map([['r1', 1], ['r3', 2]]), home: uses }, seeded(seed))).slice(0, 3)).toEqual(['r2', 'r3', 'r1']))
  })

  it('is as ever with nothing at home that any recipe uses', () => {
    expect(planRandomFill([], recipes(30), { ...dinners, home: home({}) }, seeded(4))).toEqual(planRandomFill([], recipes(30), dinners, seeded(4)))
  })
})

describe('weeksSince', () => {
  const on = (plan_date: string, recipe_id: string) => ({ plan_date, recipe_id })

  it('tells how many weeks before the week each recipe was last on the plan', () => {
    // The week starts on Monday the 29th: from the 22nd to the 28th is one week before.
    expect(weeksSince(MON, [on('2026-06-28', 'a'), on('2026-06-22', 'b'), on('2026-06-21', 'c'), on('2026-06-08', 'd')]))
      .toEqual(new Map([['a', 1], ['b', 1], ['c', 2], ['d', 3]]))
  })

  it('goes by the last time, in whichever order they come', () => {
    expect(weeksSince(MON, [on('2026-06-10', 'a'), on('2026-06-24', 'a')])).toEqual(new Map([['a', 1]]))
    expect(weeksSince(MON, [on('2026-06-24', 'a'), on('2026-06-10', 'a')])).toEqual(new Map([['a', 1]]))
  })

  it('isn’t put out by the clocks going forward or back in between', () => {
    // Where they change, the last Sundays of March and October are an hour off.
    expect(weeksSince('2026-03-30', [on('2026-03-23', 'a'), on('2026-03-22', 'b')])).toEqual(new Map([['a', 1], ['b', 2]]))
    expect(weeksSince('2026-10-26', [on('2026-10-19', 'a'), on('2026-10-18', 'b')])).toEqual(new Map([['a', 1], ['b', 2]]))
  })
})

describe('toPickFrom', () => {
  const chicken = aRecipe({ id: 'chicken', kind: 'meat', favourite: true })
  const soup = aRecipe({ id: 'soup', kind: 'soup', cook_minutes: 20 })
  const cake = aRecipe({ id: 'cake', kind: 'dessert', favourite: true })
  const tea = aRecipe({ id: 'tea', kind: 'drink' })
  const dip = aRecipe({ id: 'dip', kind: 'sauce' })
  const all = [chicken, soup, cake, tea, dip]

  it('leaves out desserts, drinks and sauces, which are no meal', () => {
    expect(toPickFrom(all, NO_FILTER)).toEqual([chicken, soup])
    expect(toPickFrom(all, { ...NO_FILTER, favourite: true })).toEqual([chicken])
    expect(toPickFrom(all, { ...NO_FILTER, quick: true })).toEqual([soup])
  })

  it('unless they’re asked for, or are all there is', () => {
    expect(toPickFrom(all, { ...NO_FILTER, category: 'dessert' })).toEqual([cake])
    expect(toPickFrom([cake, tea], NO_FILTER)).toEqual([cake, tea])
    expect(toPickFrom([cake, soup], { ...NO_FILTER, favourite: true })).toEqual([cake])
  })
})

describe('goneFrom', () => {
  const at = (id: string, plan_date: string, meal_slot: MealSlot, recipe_id: string) => ({ id, plan_date, meal_slot, recipe_id })
  const before = [at('a', MON, 'breakfast', 'r1'), at('b', MON, 'breakfast', 'r2'), at('c', TUE, 'dinner', 'r3')]

  it('is nothing while every meal stays where it is, whatever else is added', () => {
    expect(goneFrom(before, [...before])).toEqual([])
    expect(goneFrom(before, [...before, at('d', WED, 'lunch', 'r4')])).toEqual([])
    expect(goneFrom([], before)).toEqual([])
  })

  it('is each dish taken off, with the meal it was on', () => {
    expect(goneFrom(before, [before[1]])).toEqual([
      { planDate: MON, slot: 'breakfast', recipeId: 'r1' },
      { planDate: TUE, slot: 'dinner', recipeId: 'r3' },
    ])
  })

  it('counts a dish moved to another day or meal as gone from where it was', () => {
    const moved = [before[0], before[1], at('c', TUE, 'lunch', 'r3')]
    expect(goneFrom(before, moved)).toEqual([{ planDate: TUE, slot: 'dinner', recipeId: 'r3' }])
    expect(goneFrom(before, [before[0], at('b', WED, 'breakfast', 'r2'), before[2]])).toEqual([{ planDate: MON, slot: 'breakfast', recipeId: 'r2' }])
  })
})
