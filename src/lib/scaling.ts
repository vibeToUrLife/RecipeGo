import type { IngredientInput } from '@/lib/types'

export function scaleIngredients(
  items: IngredientInput[],
  fromServings: number,
  toServings: number,
): IngredientInput[] {
  if (fromServings <= 0) throw new Error('fromServings must be > 0')
  // Exact, and rounded only where it's shown, or once it's all added up for the
  // list (lib/merge.ts): a third on each of three days makes a whole one.
  return items.map((item) => ({ ...item, quantity: item.quantity === null ? null : (item.quantity * toServings) / fromServings }))
}
