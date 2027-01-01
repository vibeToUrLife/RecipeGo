// Pure week/date helpers for the meal planner. No I/O — unit-tested.
import type { Locale } from '@/lib/i18n'

export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner'] as const
export type MealSlot = (typeof MEAL_SLOTS)[number]

// The meal that's next, or being cooked, at that hour of the day.
export const mealAt = (hour: number): MealSlot => (hour < 10 ? 'breakfast' : hour < 14 ? 'lunch' : 'dinner')

// Start (00:00 local) of the week containing `date`.
// weekStartsOn: 0=Sunday … 6=Saturday. Default 1 = Monday.
export function startOfWeek(date: Date, weekStartsOn = 1): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diff = (d.getDay() - weekStartsOn + 7) % 7 // days since the chosen start day
  d.setDate(d.getDate() - diff)
  return d
}

export function addWeeks(weekStart: Date, n: number): Date {
  const d = new Date(weekStart)
  d.setDate(d.getDate() + n * 7)
  return d
}

// It and the six days after it.
export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + i)
    return d
  })
}

// Local-time YYYY-MM-DD (avoids the UTC shift of toISOString()).
export function toISODate(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${day}`
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// The first day of the week the plan is to show: the one its address asks for by
// any of its days (?week=), or else this week.
export function weekToOpen(asked: string | undefined, thisWeek: string, weekStartsOn: number): string {
  return asked && isPlanDay(asked) ? toISODate(startOfWeek(fromISODate(asked), weekStartsOn)) : thisWeek
}

// A day a meal can be on: there is one, in a year anyone plans for. A date box
// takes any year at all: on a computer, "26" typed in it is the year 26, and
// what's moved there is as good as gone.
export const FIRST_DAY = '2000-01-01'
export const LAST_DAY = '2099-12-31'
export const isPlanDay = (s: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= FIRST_DAY && s <= LAST_DAY && toISODate(fromISODate(s)) === s

// How a day is written: "Mon 28 Dec", 12月28日周一. By hand rather than with
// Intl, whose words come with the phone: an older iPhone writes "Mon, 28 Dec".
// That isn't what the server wrote, and React then draws the page all over.
const WEEKDAYS = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']

export const weekdayName = (date: Date, locale: Locale): string => WEEKDAYS[locale][date.getDay()]

export const dayOfMonth = (date: Date, locale: Locale): string =>
  locale === 'zh' ? `${date.getMonth() + 1}月${date.getDate()}日` : `${date.getDate()} ${MONTHS[date.getMonth()]}`

export const dayName = (date: Date, locale: Locale): string =>
  locale === 'zh' ? dayOfMonth(date, locale) + weekdayName(date, locale) : `${weekdayName(date, locale)} ${dayOfMonth(date, locale)}`

// { 'YYYY-MM-DD': { breakfast: T[], lunch: T[], dinner: T[] } }
export function groupEntriesByDayAndSlot<
  T extends { plan_date: string; meal_slot: MealSlot },
>(entries: T[]): Record<string, Record<MealSlot, T[]>> {
  const out: Record<string, Record<MealSlot, T[]>> = {}
  for (const e of entries) {
    const day = (out[e.plan_date] ??= { breakfast: [], lunch: [], dinner: [] })
    day[e.meal_slot].push(e)
  }
  return out
}
