import 'server-only'
import { createClient } from '@/utils/supabase/server'
import { getRecipe } from '@/lib/data/recipes'
import { scaleIngredients } from '@/lib/scaling'
import { mergeIngredients } from '@/lib/merge'
import { findStackTarget } from '@/lib/stack'
import { convert } from '@/lib/units'
import { normalizeIng } from '@/lib/cook/match'
import { AISLE_ORDER, categorizeIngredient } from '@/lib/aisles'
import type { IngredientInput, Aisle, Unit } from '@/lib/types'

export interface ShoppingListRow {
  id: string
  name: string
  total_quantity: number | null
  unit: Unit
  category: Aisle
  checked: boolean
  source_recipe_ids: string[]
  is_food: boolean
  room_id: string | null
}

export async function getShoppingList(roomId: string | null = null): Promise<ShoppingListRow[]> {
  const supabase = await createClient()
  let q = supabase.from('shopping_list_items').select('*')
  q = roomId ? q.eq('room_id', roomId) : q.is('room_id', null)
  const { data, error } = await q
  if (error) throw error
  // The aisle kept with an item is from the day it was added. It goes by the
  // name alone, so it's worked out again, for old items to follow today's rules.
  const rows = ((data ?? []) as ShoppingListRow[])
    .map((r): ShoppingListRow => ({ ...r, category: r.is_food ? categorizeIngredient(r.name) : 'Other' }))
  return rows.sort((a, b) => {
    const ai = AISLE_ORDER.indexOf(a.category), bi = AISLE_ORDER.indexOf(b.category)
    return ai !== bi ? ai - bi : a.name.localeCompare(b.name)
  })
}

// Something to go on a list, under the id given, if it's to be a row of its own.
export interface ListAddition {
  id?: string
  name: string
  quantity: number | null
  unit: Unit
  isFood: boolean
  category: Aisle
  recipeIds: string[]
}

// Puts items on a list: a room's, or your own (null). One that's there already,
// unticked, has the amount added to it, in the unit it's in; the database does
// that in one go, so the rest of the list is never touched, and either all of
// it is added or nothing is.
export async function addToList(roomId: string | null, additions: ListAddition[]): Promise<void> {
  if (additions.length === 0) return
  const supabase = await createClient()
  const q = supabase.from('shopping_list_items').select('name, unit, total_quantity, is_food').eq('checked', false)
  const { data, error } = await (roomId ? q.eq('room_id', roomId) : q.is('room_id', null))
  if (error) throw error
  const rows = (data ?? []) as Pick<ShoppingListRow, 'name' | 'unit' | 'total_quantity' | 'is_food'>[]

  const items = additions.map((a) => {
    const kind = rows.filter((r) => r.is_food === a.isFood).map((r) => ({ name: r.name, unit: r.unit, totalQuantity: r.total_quantity }))
    const onto = kind[findStackTarget(kind, a)]
    const converted = onto && onto.unit !== a.unit && a.quantity !== null
    return {
      id: a.id,
      name: a.name.trim(),
      quantity: converted ? convert(a.quantity!, a.unit, onto.unit) : a.quantity,
      unit: converted ? onto.unit : a.unit,
      category: a.category,
      is_food: a.isFood,
      source_recipe_ids: a.recipeIds,
    }
  })
  const { error: addError } = await supabase.rpc('add_to_shopping_list', { p_room: roomId, p_items: items })
  if (addError) throw addError
}

// A recipe to be cooked for so many.
export interface MealToShopFor {
  recipe: { id: string; servings: number; ingredients: { name: string; quantity: number | null; unit: Unit }[] }
  servings: number
}

// What some meals take, each scaled to how many it's for, the same ingredient of
// several added up. The aisle goes by the name as it's sorted now, rather than
// when the recipe was saved.
export function additionsFor(meals: MealToShopFor[]): ListAddition[] {
  const all = meals.flatMap(({ recipe, servings }) =>
    scaleIngredients(
      recipe.ingredients.map((i): IngredientInput => ({ name: i.name, quantity: i.quantity, unit: i.unit, category: categorizeIngredient(i.name) })),
      recipe.servings,
      servings,
    ).map((i) => ({ ...i, recipeId: recipe.id })))
  return mergeIngredients(all).map((m) => ({
    name: m.name, quantity: m.totalQuantity, unit: m.unit, isFood: true, category: m.category, recipeIds: m.sourceRecipeIds,
  }))
}

// Says which list the recipe's ingredients went on (its room's, or null for
// your own) and the recipe's name, for telling the room. Null if the recipe
// isn't there any more.
export async function addRecipeToList(
  recipeId: string,
  servings: number,
): Promise<{ roomId: string | null; title: string } | null> {
  const recipe = await getRecipe(recipeId)
  if (!recipe) return null
  await addToList(recipe.room_id, additionsFor([{ recipe, servings }]))
  return { roomId: recipe.room_id, title: recipe.title }
}

// Manually add an extra item (food or non-food "daily") to the list, with an
// optional quantity + unit.
export async function addShoppingItem(input: {
  id?: string
  name: string
  isFood: boolean
  quantity: number | null
  unit: Unit
  roomId: string | null
}): Promise<void> {
  const { id, name, isFood, quantity, unit, roomId } = input
  await addToList(roomId, [{ id, name, quantity, unit, isFood, category: isFood ? categorizeIngredient(name) : 'Other', recipeIds: [] }])
}

// Finish a shopping trip: save the ticked FOOD items to the pantry (Ingredients),
// the room's for a room's list, then remove the ticked items, both or neither.
// Returns how many were saved/cleared.
export async function completeShopping(
  roomId: string | null = null,
): Promise<{ saved: number; cleared: number }> {
  const supabase = await createClient()
  const q = supabase.from('shopping_list_items').select('id, name, is_food').eq('checked', true)
  const { data, error } = await (roomId ? q.eq('room_id', roomId) : q.is('room_id', null))
  if (error) throw error
  const rows = (data ?? []) as { id: string; name: string; is_food: boolean }[]

  // Dedupe food names (case-insensitively) so the saved count is accurate.
  const foods = [...new Set(rows.filter((r) => r.is_food).map((r) => normalizeIng(r.name)))]
  const { data: cleared, error: doneError } = await supabase.rpc('complete_shopping', { p_items: rows.map((r) => r.id), p_foods: foods, p_room: roomId })
  if (doneError) throw doneError
  return { saved: foods.length, cleared: cleared as number }
}

// Empty the whole list: ticked and unticked, food and daily alike. Unlike
// completeShopping, nothing is saved to the pantry.
export async function clearShoppingList(roomId: string | null = null): Promise<void> {
  const supabase = await createClient()
  const delQ = supabase.from('shopping_list_items').delete()
  const { error } = await (roomId ? delQ.eq('room_id', roomId) : delQ.is('room_id', null))
  if (error) throw error
}

// Changes to an item on the list. Each says whether the item was still there to
// change: someone else may have taken it off meanwhile.
async function changeItem(id: string, change: Partial<Pick<ShoppingListRow, 'checked' | 'total_quantity' | 'name' | 'category'>>): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('shopping_list_items').update(change).eq('id', id).select('id')
  if (error) throw error
  return (data ?? []).length > 0
}

export async function setItemChecked(id: string, checked: boolean): Promise<boolean> {
  return changeItem(id, { checked })
}

// Adjust the quantity of an item already on the list. A null quantity means
// "unspecified" (the amount is hidden); the unit is left unchanged.
export async function setItemQuantity(id: string, quantity: number | null): Promise<boolean> {
  return changeItem(id, { total_quantity: quantity })
}

// Rename an item already on the list. A food row is re-filed into whichever
// aisle its new name belongs to, exactly as it would have been on the way in;
// "daily" rows are always Other, so their category is left alone. A rename that
// collides with another row stays a separate row rather than being folded in —
// the two may carry different units, and merging would swallow a quantity the
// user typed.
export async function setItemName(id: string, name: string): Promise<boolean> {
  const supabase = await createClient()
  const clean = name.trim()
  const { data, error } = await supabase
    .from('shopping_list_items')
    .select('is_food')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) return false
  return changeItem(id, { name: clean, ...((data as { is_food: boolean }).is_food && { category: categorizeIngredient(clean) }) })
}

export async function removeItem(id: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('shopping_list_items').delete().eq('id', id)
  if (error) throw error
}
