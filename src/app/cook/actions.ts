'use server'
import { MAX_AMOUNT } from '@/lib/cook/match'
import { addPantryItem, removePantryItem, setPantryAmount } from '@/lib/data/pantry'

// How long a name can be is for the database to say: most come from a recipe or
// the shopping list, and one that's there has to go, or get an amount, as it is.
function cleanName(name: string): string {
  const clean = name?.trim()
  if (!clean) throw new Error('No ingredient name')
  return clean
}

export async function setPantryItemAction(name: string, present: boolean) {
  if (present) await addPantryItem(cleanName(name))
  else await removePantryItem(cleanName(name))
}

export async function setPantryAmountAction(name: string, amount: string) {
  const amt = (amount ?? '').trim()
  if (amt.length > MAX_AMOUNT) throw new Error('Amount too long')
  await setPantryAmount(cleanName(name), amt || null)
}
