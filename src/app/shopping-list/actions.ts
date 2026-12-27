'use server'
import { revalidatePath } from 'next/cache'
import {
  addRecipeToList,
  setItemChecked,
  setItemQuantity,
  setItemName,
  removeItem,
  addShoppingItem,
  completeShopping,
  clearShoppingList,
} from '@/lib/data/shopping'
import type { Unit } from '@/lib/types'
import type { Answer } from '@/lib/attempt'
import { VALID_UNITS } from '@/lib/unit-options'
import { MAX_QUANTITY, MAX_SERVINGS } from '@/lib/recipe/limits'
import { getT } from '@/lib/i18n-server'
import { notifyRoom } from '@/lib/push/send'

// Adding to a room's list, and finishing its shop, tell the room's other
// members (see notifyRoom). Ticks, edits and removals don't: they'd buzz
// someone's phone for every item.

const MAX_NAME = 200

// A quantity as it's stored, to two decimals; undefined for one that can't be.
function cleanQuantity(quantity: number | null): number | null | undefined {
  if (quantity === null) return null
  if (!Number.isFinite(quantity) || quantity < 0 || quantity > MAX_QUANTITY) return undefined
  return Math.round(quantity * 100) / 100
}

// A change to an item someone else has taken off the list meanwhile: the list
// comes back without it, and this says why.
async function stillThere(changed: boolean): Promise<Answer> {
  revalidatePath('/', 'layout')
  return changed ? {} : { error: (await getT())('shop.itemGone') }
}

export async function addToListAction(recipeId: string, servings: number): Promise<Answer> {
  const t = await getT()
  if (!Number.isInteger(servings) || servings < 1 || servings > MAX_SERVINGS) return { error: t('plan.badServings', { n: MAX_SERVINGS }) }
  const added = await addRecipeToList(recipeId, servings)
  if (!added) return { error: t('plan.recipeGone') }
  revalidatePath('/', 'layout')
  notifyRoom({ roomId: added.roomId, change: { kind: 'listRecipe', recipe: added.title } })
  return {}
}

export async function toggleItemAction(id: string, checked: boolean): Promise<Answer> {
  return stillThere(await setItemChecked(id, checked === true))
}

// Changes nothing: revalidating sends back the list as the server has it now,
// for a page opened from the copy this phone kept for offline.
export async function refreshListAction() {
  revalidatePath('/', 'layout')
}

export async function removeItemAction(id: string): Promise<Answer> {
  await removeItem(id)
  revalidatePath('/', 'layout')
  return {}
}

export async function updateItemQuantityAction(id: string, quantity: number | null): Promise<Answer> {
  const clean = cleanQuantity(quantity)
  if (clean === undefined) return { error: (await getT())('shop.badQty') }
  return stillThere(await setItemQuantity(id, clean))
}

export async function updateItemNameAction(id: string, name: string): Promise<Answer> {
  const clean = name.trim()
  if (!clean) return { error: (await getT())('shop.enterName') }
  if (clean.length > MAX_NAME) return { error: (await getT())('shop.nameTooLong') }
  return stillThere(await setItemName(id, clean))
}

export async function addShoppingItemAction(
  roomId: string | null,
  input: { name: string; isFood: boolean; quantity: number | null; unit: Unit },
): Promise<Answer> {
  const name = input.name.trim()
  if (!name) return { error: (await getT())('shop.enterName') }
  if (name.length > MAX_NAME) return { error: (await getT())('shop.nameTooLong') }
  const quantity = cleanQuantity(input.quantity)
  if (quantity === undefined) return { error: (await getT())('shop.badQty') }
  // Only accept a known unit; anything else (or none) stores no unit.
  const unit: Unit = input.unit && VALID_UNITS.includes(input.unit) ? input.unit : null

  await addShoppingItem({ name, isFood: input.isFood === true, quantity, unit, roomId })
  revalidatePath('/', 'layout')
  notifyRoom({ roomId, change: { kind: 'listItem', item: name } })
  return {}
}

export async function completeShoppingAction(roomId: string | null = null): Promise<Answer<{ saved: number; cleared: number }>> {
  const result = await completeShopping(roomId)
  // shopping list changed, and the pantry (Ingredients) changed too
  revalidatePath('/', 'layout')
  if (result.cleared > 0) notifyRoom({ roomId, change: { kind: 'listDone', n: result.cleared } })
  return result
}

export async function clearShoppingListAction(roomId: string | null = null): Promise<Answer> {
  await clearShoppingList(roomId)
  revalidatePath('/', 'layout')
  return {}
}
