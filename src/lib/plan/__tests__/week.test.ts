import { describe, it, expect, vi } from 'vitest'
import {
  startOfWeek, addWeeks, weekDays, toISODate, fromISODate, isPlanDay,
  groupEntriesByDayAndSlot, MEAL_SLOTS, dayName, dayOfMonth, mealAt, weekdayName, weekToOpen,
} from '@/lib/plan/week'

describe('a day a meal can be on', () => {
  it('is one there is, in a year anyone plans for', () => {
    for (const day of ['2026-12-29', '2028-02-29', '2000-01-01', '2099-12-31']) expect(isPlanDay(day), day).toBe(true)
    for (const no of ['', '0026-12-30', '0202-01-01', '1999-12-31', '2100-01-01', '20260-01-01', '2027-02-29', '2026-13-01', '2026-00-10', '26-12-30', '2026-12-30T00:00']) {
      expect(isPlanDay(no), no).toBe(false)
    }
  })
})

describe('the week the plan opens on', () => {
  const THIS = '2026-12-28' // a Monday

  it('is this one', () => {
    expect(weekToOpen(undefined, THIS, 1)).toBe(THIS)
  })

  it('is the one its address asks for, by any of its days', () => {
    for (const day of ['2027-01-04', '2027-01-07', '2027-01-10']) expect(weekToOpen(day, THIS, 1), day).toBe('2027-01-04')
    expect(weekToOpen('2026-12-27', THIS, 1)).toBe('2026-12-21') // gone by
  })

  it('starts on the day of theirs', () => {
    expect(weekToOpen('2027-01-04', '2026-12-27', 0)).toBe('2027-01-03')
    expect(weekToOpen('2027-01-04', '2027-01-01', 5)).toBe('2027-01-01')
  })

  it('is this one when what’s asked for is no day', () => {
    for (const no of ['', 'next', '2027-1-4', '2027-13-01', '2027-02-30', '0027-01-04', '2027-01-04T00:00']) {
      expect(weekToOpen(no, THIS, 1), no).toBe(THIS)
    }
    // ?week=…&week=… comes as a list.
    expect(weekToOpen(['2027-01-04', 'x'] as unknown as string, THIS, 1)).toBe(THIS)
  })
})

describe('the meal that’s next', () => {
  it('goes by the time of day', () => {
    expect([0, 6, 9].map(mealAt)).toEqual(['breakfast', 'breakfast', 'breakfast'])
    expect([10, 13].map(mealAt)).toEqual(['lunch', 'lunch'])
    expect([14, 18, 23].map(mealAt)).toEqual(['dinner', 'dinner', 'dinner'])
  })
})

describe('how a day is written', () => {
  const week = weekDays(new Date(2026, 11, 27)) // Sun 27 Dec 2026
  it('in English', () => {
    expect(week.map((d) => dayName(d, 'en'))).toEqual(['Sun 27 Dec', 'Mon 28 Dec', 'Tue 29 Dec', 'Wed 30 Dec', 'Thu 31 Dec', 'Fri 1 Jan', 'Sat 2 Jan'])
    expect(dayOfMonth(week[1], 'en')).toBe('28 Dec')
    expect(weekdayName(week[1], 'en')).toBe('Mon')
  })
  it('in Chinese', () => {
    expect(week.map((d) => dayName(d, 'zh'))).toEqual(['12月27日周日', '12月28日周一', '12月29日周二', '12月30日周三', '12月31日周四', '1月1日周五', '1月2日周六'])
    expect(dayOfMonth(week[1], 'zh')).toBe('12月28日')
    expect(weekdayName(week[1], 'zh')).toBe('周一')
  })
  it('with every month its own name', () => {
    expect(Array.from({ length: 12 }, (_, m) => dayOfMonth(new Date(2026, m, 5), 'en'))).toEqual([
      '5 Jan', '5 Feb', '5 Mar', '5 Apr', '5 May', '5 Jun', '5 Jul', '5 Aug', '5 Sept', '5 Oct', '5 Nov', '5 Dec',
    ])
  })
  // A phone's own language data may write it another way than the server's.
  it('whatever language data the phone has', () => {
    const own = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () { throw new Error('asked the phone') } as never)
    expect(dayName(week[1], 'en') + dayName(week[1], 'zh')).toBe('Mon 28 Dec12月28日周一')
    own.mockRestore()
  })
})

describe('startOfWeek', () => {
  it('returns the same day for a Monday', () => {
    expect(toISODate(startOfWeek(new Date(2026, 5, 29)))).toBe('2026-06-29') // Mon 29 Jun 2026
  })
  it('returns Monday for a mid-week day', () => {
    expect(toISODate(startOfWeek(new Date(2026, 6, 1)))).toBe('2026-06-29') // Wed 1 Jul -> Mon 29 Jun
  })
  it('returns the previous Monday for a Sunday', () => {
    expect(toISODate(startOfWeek(new Date(2026, 6, 5)))).toBe('2026-06-29') // Sun 5 Jul -> Mon 29 Jun
  })
  it('supports a Sunday start (weekStartsOn=0)', () => {
    expect(toISODate(startOfWeek(new Date(2026, 6, 1), 0))).toBe('2026-06-28') // Wed 1 Jul -> Sun 28 Jun
    expect(toISODate(startOfWeek(new Date(2026, 6, 5), 0))).toBe('2026-07-05') // Sun 5 Jul -> same Sunday
  })
  it('supports a Wednesday start (weekStartsOn=3)', () => {
    expect(toISODate(startOfWeek(new Date(2026, 6, 1), 3))).toBe('2026-07-01') // Wed 1 Jul -> same Wednesday
    expect(toISODate(startOfWeek(new Date(2026, 5, 30), 3))).toBe('2026-06-24') // Tue 30 Jun -> prev Wed 24 Jun
  })
  it('defaults to a Monday start when weekStartsOn is omitted', () => {
    expect(toISODate(startOfWeek(new Date(2026, 6, 1)))).toBe('2026-06-29') // Wed 1 Jul -> Mon 29 Jun
  })
})

describe('weekDays', () => {
  it('returns 7 consecutive days Mon..Sun', () => {
    const days = weekDays(new Date(2026, 5, 29)).map(toISODate)
    expect(days).toEqual([
      '2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05',
    ])
  })
})

describe('addWeeks', () => {
  it('shifts by whole weeks forward and back', () => {
    expect(toISODate(addWeeks(new Date(2026, 5, 29), 1))).toBe('2026-07-06')
    expect(toISODate(addWeeks(new Date(2026, 5, 29), -1))).toBe('2026-06-22')
  })
})

describe('toISODate / fromISODate', () => {
  it('pads and round-trips with no off-by-one', () => {
    expect(toISODate(new Date(2026, 0, 3))).toBe('2026-01-03')
    expect(toISODate(fromISODate('2026-01-03'))).toBe('2026-01-03')
  })
})

describe('groupEntriesByDayAndSlot', () => {
  it('buckets by day then slot and keeps multiple per slot', () => {
    const g = groupEntriesByDayAndSlot([
      { plan_date: '2026-06-29', meal_slot: 'dinner', id: 'a' },
      { plan_date: '2026-06-29', meal_slot: 'dinner', id: 'b' },
      { plan_date: '2026-06-30', meal_slot: 'breakfast', id: 'c' },
    ])
    expect(g['2026-06-29'].dinner.map((e) => e.id)).toEqual(['a', 'b'])
    expect(g['2026-06-29'].breakfast).toEqual([])
    expect(g['2026-06-30'].breakfast.map((e) => e.id)).toEqual(['c'])
  })
  it('exposes the three slots in order', () => {
    expect(MEAL_SLOTS).toEqual(['breakfast', 'lunch', 'dinner'])
  })
})
