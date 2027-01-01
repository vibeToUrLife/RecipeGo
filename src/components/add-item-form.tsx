'use client'
import { useRef, useState, type KeyboardEvent } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useLocale, useT } from '@/components/i18n-provider'
import { isComposing } from '@/lib/ime'
import { MAX_QUANTITY } from '@/lib/recipe/limits'
import { splitLine } from '@/lib/recipe/ingredient-text'
import type { Unit } from '@/lib/types'
import { UNIT_GROUPS } from '@/lib/unit-options'
import { cn } from '@/lib/utils'
import { uuid } from '@/lib/uuid'

export const MAX_ITEM_NAME = 200

export interface NewItem { id: string; name: string; quantity: number | null; unit: Unit; isFood: boolean }

interface Typed {
  name: string
  qty: string
  unit: string
  // What it was sent as, just as it stands here. It may have been saved.
  sent?: string
}
const NOTHING: Typed = { name: '', qty: '', unit: '' }

// Puts something on the shopping list. All of it can be typed in the one box,
// 鸡蛋 6个. On a phone that's all there is to see till it's tapped, for the list
// to start right below; the boxes for how much, and what kind of thing it is,
// come with the first tap. onAdd says whether it worked out. If not, what was
// typed is put back, to be sent again; till it's found on the list after all
// (isListed), where only the answer got lost.
export function AddItemForm({ onAdd, isListed }: { onAdd: (item: NewItem) => Promise<boolean>; isListed: (id: string) => boolean }) {
  const t = useT()
  const locale = useLocale()
  const [typed, setTyped] = useState(NOTHING)
  const [kind, setKind] = useState<'food' | 'other'>('food')
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const addingRef = useRef(false) // synchronous guard against double-submit
  const nameBox = useRef<HTMLInputElement>(null)
  const amountBox = useRef<HTMLInputElement>(null)
  if (typed.sent && isListed(typed.sent)) setTyped(NOTHING)
  // Changed, it's something else than what was sent.
  const change = (part: Partial<Typed>) => setTyped({ ...typed, ...part, sent: undefined })

  async function add() {
    if (!typed.name.trim()) {
      // Nothing to add yet: on to where it's typed, with the keyboard up.
      nameBox.current?.focus()
      return
    }
    if (addingRef.current) {
      // re-entrant (e.g. Enter mashed while the previous add is in flight)
      toast.info(t('shop.stillAdding'))
      return
    }
    // How much was typed along with the name, unless it's told in its own boxes.
    const { name, qty, unit } = (!typed.qty.trim() && !typed.unit && splitLine(typed.name)) || { ...typed, name: typed.name.trim() }
    if (name.length > MAX_ITEM_NAME) {
      toast.error(t('shop.nameTooLong'))
      return
    }
    const quantity = qty.trim() === '' ? null : Number(qty)
    // The box gives no more than "nothing" for what isn't a number: 2e.
    const unread = amountBox.current?.validity.badInput
    if (unread || (quantity !== null && (!Number.isFinite(quantity) || quantity < 0 || quantity > MAX_QUANTITY))) {
      toast.error(t('shop.badQty'))
      return
    }
    addingRef.current = true
    setAdding(true)
    // Cleared right away, for the next item to be typed.
    setTyped(NOTHING)
    const id = typed.sent ?? uuid()
    const added = await onAdd({ id, name, quantity, unit: (unit || null) as Unit, isFood: kind === 'food' })
    addingRef.current = false
    setAdding(false)
    // Put back what was typed, unless the next item is being typed already.
    if (!added) setTyped((now) => (now.name || now.qty ? now : { ...typed, sent: id }))
  }

  // Not the one that takes what an input method suggests.
  function onEnter(e: KeyboardEvent) {
    if (e.key !== 'Enter' || isComposing(e)) return
    e.preventDefault()
    void add()
  }

  return (
    <div onFocus={() => setOpen(true)} className="flex flex-wrap gap-2">
      <Input
        ref={nameBox}
        value={typed.name}
        onChange={(e) => change({ name: e.target.value })}
        placeholder={t('shop.addPlaceholder')}
        aria-label={t('shop.itemName')}
        onKeyDown={onEnter}
        enterKeyHint="done"
        autoComplete="off"
        className="w-0 flex-1"
      />
      {/* On two lines where one hasn't the room for what's picked. */}
      <div className={cn('order-last flex w-full flex-wrap gap-2 sm:order-none sm:w-auto', !open && 'max-sm:hidden')}>
        <Input
          ref={amountBox}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={typed.qty}
          onChange={(e) => change({ qty: e.target.value })}
          placeholder={t('form.qty')}
          aria-label={t('shop.quantityAria')}
          onKeyDown={onEnter}
          enterKeyHint="done"
          className="w-0 flex-1 max-sm:min-w-[4.5rem] sm:w-20 sm:flex-none"
        />
        <Select value={typed.unit} onChange={(e) => change({ unit: e.target.value })} aria-label={t('shop.unitAria')} className={cn('w-0 flex-1 sm:w-auto sm:flex-none', locale === 'zh' ? 'max-sm:min-w-[4.875rem]' : 'max-sm:min-w-[6.375rem]')}>
          <option value="">{t('form.unit')}</option>
          {UNIT_GROUPS.map((g) => (
            <optgroup key={g.label} label={t('unitGroup.' + g.label)}>
              {g.units.map((u) => (
                <option key={u} value={u}>{t('unit.' + u)}</option>
              ))}
            </optgroup>
          ))}
        </Select>
        <Select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as 'food' | 'other')
            change({})
          }}
          aria-label={t('shop.itemTypeAria')}
          className="max-w-full flex-none"
        >
          <option value="food">{t('shop.food')}</option>
          <option value="other">{t('shop.daily')}</option>
        </Select>
      </div>
      <Button type="button" onClick={add} disabled={adding}>
        <Plus /> <span className="@max-[20rem]:sr-only">{adding ? t('shop.adding') : t('common.add')}</span>
      </Button>
    </div>
  )
}
