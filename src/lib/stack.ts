import { MAX_QUANTITY } from '@/lib/recipe/limits'
import type { Unit } from '@/lib/types'
import { canConvert, convert, listAmount } from '@/lib/units'

const norm = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ')

export interface StackTarget {
  name: string
  unit: Unit
  totalQuantity: number | null
}

export interface StackAddition {
  name: string
  unit: Unit
  quantity: number | null
}

// Index of the existing row a newly-added item should stack onto, or -1 when it
// has no home and should become its own row. Rows stack when they share a
// (normalised) name and either the same unit, which comes first, or convertible
// units where both sides carry a numeric quantity (counts like "piece" never
// convert).
export function findStackTarget(rows: StackTarget[], added: StackAddition): number {
  const key = norm(added.name)
  const same = rows.findIndex((r) => norm(r.name) === key && r.unit === added.unit)
  if (same !== -1 || added.quantity === null) return same
  return rows.findIndex((r) => norm(r.name) === key && r.totalQuantity !== null && canConvert(r.unit, added.unit))
}

// The total after stacking `added` onto `target`. Quantities sum when both are
// numeric (converting into the target's unit as needed); a null means
// "unspecified", so the other side's is all that's known. add_to_shopping_list
// in the database adds up the same way.
export function stackedTotal(target: StackTarget, added: StackAddition): number | null {
  if (added.quantity === null) return target.totalQuantity
  if (target.totalQuantity === null) return added.quantity
  const add = target.unit === added.unit
    ? added.quantity
    : convert(added.quantity, added.unit, target.unit)
  return listAmount(target.totalQuantity + add)
}

// An amount with one more of it, or one less: − stops at 1, as ✕ is what takes an
// item off the list, and what had no amount begins at 1.
export function stepped(amount: number | null, by: 1 | -1): number | null {
  if (by < 0 && (amount === null || amount <= 1)) return amount
  return listAmount(Math.min(MAX_QUANTITY, Math.max(1, (amount ?? 0) + by)))
}
