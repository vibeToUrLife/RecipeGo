import 'server-only'
import { cookies, headers } from 'next/headers'
import { fromISODate, startOfWeek, toISODate } from '@/lib/plan/week'

// What day it is, as YYYY-MM-DD, where the person is. By the server's own clock,
// which is on UTC, it's still Sunday in Kuala Lumpur until eight on Monday
// morning, and the plan opened on the week before.
export async function todayISO(): Promise<string> {
  const zone = (await cookies()).get('time_zone')?.value // components/remember-time-zone.tsx
  // Before a first page has been opened to set that: where Vercel places them.
  const guess = (await headers()).get('x-vercel-ip-timezone')
  return dateIn(zone) ?? dateIn(guess) ?? dateIn('UTC')!
}

// The first day of the week that's in.
export async function thisWeekISO(weekStartsOn: number): Promise<string> {
  return toISODate(startOfWeek(fromISODate(await todayISO()), weekStartsOn))
}

// Today's date in a time zone, as YYYY-MM-DD; null if it isn't one.
function dateIn(timeZone: string | null | undefined): string | null {
  if (!timeZone) return null
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
    const part = (type: string) => parts.find((p) => p.type === type)!.value
    return `${part('year')}-${part('month')}-${part('day')}`
  } catch {
    return null
  }
}
