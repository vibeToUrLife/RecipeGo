'use server'
import { revalidatePath } from 'next/cache'
import { MAX_AMOUNT } from '@/lib/cook/match'
import { addPantryItem, copyPantryToRoom, removePantryItem, setPantryAmount } from '@/lib/data/pantry'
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

export async function setPantryItemAction(roomId: string | null, name: string, present: boolean): Promise<Answer> {
  if (present) await addPantryItem(roomId, cleanName(name))
  else await removePantryItem(roomId, cleanName(name))
  revalidatePath('/', 'layout')
  return {}
}

export async function setPantryAmountAction(roomId: string | null, name: string, amount: string): Promise<Answer> {
  const amt = (amount ?? '').trim()
  if (amt.length > MAX_AMOUNT) throw new Error('Amount too long')
  await setPantryAmount(roomId, cleanName(name), amt || null)
  revalidatePath('/', 'layout')
  return {}
}

export async function copyMyPantryAction(roomId: string): Promise<Answer> {
  await copyPantryToRoom(roomId)
  revalidatePath('/', 'layout')
  return {}
}
