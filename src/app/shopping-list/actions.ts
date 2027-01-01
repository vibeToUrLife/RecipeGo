'use server'
import { revalidatePath } from 'next/cache'
import {
  addMissingToList,
  addRecipeToList,
  setItemChecked,
  setItemQuantity,
  setItemName,
  stepItemQuantity,
  removeItem,
  addShoppingItem,
  completeShopping,
  clearShoppingList,
} from '@/lib/data/shopping'
import type { Unit } from '@/lib/types'
import type { Answer } from '@/lib/attempt'
import { VALID_UNITS } from '@/lib/unit-options'
import { MAX_QUANTITY, MAX_SERVINGS } from '@/lib/recipe/limits'
import { listAmount } from '@/lib/units'
import { isUuid } from '@/lib/is-uuid'
import { getT } from '@/lib/i18n-server'
import { notifyRoom } from '@/lib/push/send'

// Adding to a room's list, and finishing its shop, tell the room's other
// members (see notifyRoom). Ticks, edits and removals don't: they'd buzz
// someone's phone for every item.

const MAX_NAME = 200

// A quantity as it's stored; undefined for one that can't be.
function cleanQuantity(quantity: number | null): number | null | undefined {
  if (quantity === null) return null
  if (!Number.isFinite(quantity) || quantity < 0 || quantity > MAX_QUANTITY) return undefined
  return listAmount(quantity)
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

// Only what's missing of a recipe, seeing what there is at home. `added` is how
// much of it wasn't on the list yet.
export async function addMissingAction(recipeId: string, foods: string[]): Promise<Answer<{ added: number }>> {
  if (!Array.isArray(foods) || foods.length === 0) throw new Error('Nothing missing')
  const added = await addMissingToList(recipeId, foods)
  if (!added) return { error: (await getT())('plan.recipeGone') }
  revalidatePath('/', 'layout')
  if (added.added > 0) notifyRoom({ roomId: added.roomId, change: { kind: 'listRecipe', recipe: added.title } })
  return { added: added.added }
}

// `at` is when, for a copy of the list kept on the phone to be told older by.
export async function toggleItemAction(id: string, checked: boolean): Promise<Answer<{ at: number }>> {
  const answer = await stillThere(await setItemChecked(id, checked === true))
  return answer.error ? answer : { at: Date.now() }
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

// − and + beside an amount.
export async function stepItemQuantityAction(id: string, by: 1 | -1): Promise<Answer> {
  return stillThere(await stepItemQuantity(id, by === -1 ? -1 : 1))
}

export async function updateItemNameAction(id: string, name: string): Promise<Answer> {
  const clean = name.trim()
  if (!clean) return { error: (await getT())('shop.enterName') }
  if (clean.length > MAX_NAME) return { error: (await getT())('shop.nameTooLong') }
  return stillThere(await setItemName(id, clean))
}

// `id` is what the page calls the item already, and changes it by from then on;
// one left open since before it did that has none to give.
export async function addShoppingItemAction(
  roomId: string | null,
  input: { id?: string; name: string; isFood: boolean; quantity: number | null; unit: Unit },
): Promise<Answer> {
  const name = input.name.trim()
  if (!name) return { error: (await getT())('shop.enterName') }
  if (name.length > MAX_NAME) return { error: (await getT())('shop.nameTooLong') }
  const quantity = cleanQuantity(input.quantity)
  if (quantity === undefined) return { error: (await getT())('shop.badQty') }
  // Only accept a known unit; anything else (or none) stores no unit.
  const unit: Unit = input.unit && VALID_UNITS.includes(input.unit) ? input.unit : null
  const id = input.id && isUuid(input.id) ? input.id : undefined
  await addShoppingItem({ id, name, isFood: input.isFood === true, quantity, unit, roomId })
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
