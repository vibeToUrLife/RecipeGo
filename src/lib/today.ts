import 'server-only'
import { cookies, headers } from 'next/headers'
import { fromISODate, mealAt, startOfWeek, toISODate, type MealSlot } from '@/lib/plan/week'

// What day it is, as YYYY-MM-DD, where the person is. By the server's own clock,
// which is on UTC, it's still Sunday in Kuala Lumpur until eight on Monday
// morning, and the plan opened on the week before.
export const todayISO = async (): Promise<string> => (await here()).date

// The first day of the week that's in.
export async function thisWeekISO(weekStartsOn: number): Promise<string> {
  return toISODate(startOfWeek(fromISODate(await todayISO()), weekStartsOn))
}

// The meal that's next there.
export const mealNow = async (): Promise<MealSlot> => mealAt((await here()).hour)

interface Now { date: string; hour: number }

async function here(): Promise<Now> {
  const zone = (await cookies()).get('time_zone')?.value // components/remember-time-zone.tsx
  // Before a first page has been opened to set that: where Vercel places them.
  const guess = (await headers()).get('x-vercel-ip-timezone')
  return nowIn(zone) ?? nowIn(guess) ?? nowIn('UTC')!
}

// The date and the hour in a time zone; null if it isn't one.
function nowIn(timeZone: string | null | undefined): Now | null {
  if (!timeZone) return null
  try {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date())
    const part = (type: string) => parts.find((p) => p.type === type)!.value
    return { date: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')) }
  } catch {
    return null
  }
}
