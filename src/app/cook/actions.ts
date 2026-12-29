'use server'
import { revalidatePath } from 'next/cache'
import { typedFoods } from '@/lib/cook/at-home'
import { MAX_AMOUNT, normalizeIng, type AtHome } from '@/lib/cook/match'
import { MAX_TYPED } from '@/lib/cook/typed'
import { addToPantry, copyPantryToRoom, removeFromPantry, setPantryAmount } from '@/lib/data/pantry'
import type { Answer } from '@/lib/attempt'

// What there is at home: a room's, or your own (null). The shopping list says
// what's on it too, so every page is drawn anew after a change.

// How long a name can be is for the database to say: most come from a recipe or
// the shopping list, and one that's there has to go, or get an amount, as it is.
function cleanName(name: string): string {
  const clean = name?.trim()
  if (!clean) throw new Error('No ingredient name')
  return clean
}

function cleanAmount(amount: string | null): string | null {
  const clean = (amount ?? '').trim()
  if (clean.length > MAX_AMOUNT) throw new Error('Amount too long')
  return clean || null
}

// Several at once is one line typed, or all there is of one food.
const MOST = 200
function few<T>(things: T[]): T[] {
  if (!Array.isArray(things) || things.length === 0 || things.length > MOST) throw new Error('Not a few ingredients')
  return things
}

// What's typed to say what there is at home: `names` is what it's there as now.
export async function addTypedAction(roomId: string | null, typed: string): Promise<Answer<{ names: string[] }>> {
  if (typeof typed !== 'string' || typed.length > MAX_TYPED) throw new Error('Not a line typed')
  const things = typedFoods(typed)
  await addToHomeAction(roomId, things)
  return { names: things.map((thing) => normalizeIng(thing.name)) }
}

export async function addToHomeAction(roomId: string | null, things: AtHome[]): Promise<Answer> {
  await addToPantry(roomId, few(things).map(({ name, amount }) => ({ name: cleanName(name), amount: cleanAmount(amount) })))
  revalidatePath('/', 'layout')
  return {}
}

export async function usedUpAction(roomId: string | null, names: string[]): Promise<Answer> {
  await removeFromPantry(roomId, few(names).map(cleanName))
  revalidatePath('/', 'layout')
  return {}
}

export async function setPantryAmountAction(roomId: string | null, name: string, amount: string): Promise<Answer> {
  await setPantryAmount(roomId, cleanName(name), cleanAmount(amount))
  revalidatePath('/', 'layout')
  return {}
}

export async function copyMyPantryAction(roomId: string): Promise<Answer> {
  await copyPantryToRoom(roomId)
  revalidatePath('/', 'layout')
  return {}
}
