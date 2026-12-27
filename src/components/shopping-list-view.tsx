'use client'
import { useEffect, useEffectEvent, useMemo, useOptimistic, useRef, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Minus, Plus, Share, Trash2, WifiOff } from 'lucide-react'
import { useT } from '@/components/i18n-provider'
import { AppleIcon, BasketIcon } from '@/components/icons'
import type { ShoppingListRow } from '@/lib/data/shopping'
import type { Unit } from '@/lib/types'
import { findStackTarget, stackedTotal } from '@/lib/stack'
import { AISLE_ORDER, categorizeIngredient } from '@/lib/aisles'
import { UNIT_GROUPS } from '@/lib/unit-options'
import { attempt } from '@/lib/attempt'
import { isComposing } from '@/lib/ime'
import { MAX_QUANTITY } from '@/lib/recipe/limits'
import { fmtQty, shoppingListText } from '@/lib/shopping-text'
import { forgetTick, keepForOffline, rememberTick, sendUnsentTicks, unsentTicks, useOnline, useUnsentTicks } from '@/lib/offline-list'
import { toggleItemAction, removeItemAction, completeShoppingAction, clearShoppingListAction, addShoppingItemAction, updateItemQuantityAction, updateItemNameAction, refreshListAction } from '@/app/shopping-list/actions'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

// Mirror the server's stacking rule so the optimistic list matches what will
// come back after revalidation (no duplicate row flicker on re-add). Only
// unchecked rows of the same kind (food/daily) are eligible to stack onto.
function stackInto(rows: ShoppingListRow[], added: ShoppingListRow): ShoppingListRow[] {
  const eligible = rows.filter((r) => !r.checked && r.is_food === added.is_food)
  const addition = { name: added.name, unit: added.unit, quantity: added.total_quantity }
  const hit = findStackTarget(
    eligible.map((r) => ({ name: r.name, unit: r.unit, totalQuantity: r.total_quantity })),
    addition,
  )
  if (hit === -1) return [...rows, added]
  const match = eligible[hit]
  const total = stackedTotal({ name: match.name, unit: match.unit, totalQuantity: match.total_quantity }, addition)
  return rows.map((r) => (r.id === match.id ? { ...r, total_quantity: total } : r))
}

// A list rendered longer ago than this is a copy kept for offline (or one the
// browser brought back from earlier), not one fresh from the server.
const STALE_MS = 60_000

export function ShoppingListView({ items, roomId, renderedAt }: {
  items: ShoppingListRow[]
  roomId?: string | null
  // When the server rendered it; from Date.now() there.
  renderedAt?: number
}) {
  const t = useT()
  const online = useOnline()
  // Ticks made with no signal wait on this phone to be sent; till then the list
  // shows them over what the server last said.
  const waiting = useUnsentTicks()
  const shown = useMemo(
    () => items.map((i) => (i.id in waiting ? { ...i, checked: waiting[i.id] } : i)),
    [items, waiting],
  )
  const unsent = items.filter((i) => i.id in waiting).length
  const anyWaiting = Object.keys(waiting).length > 0
  const [optimistic, setOptimistic] = useOptimistic(shown)
  const [, start] = useTransition()
  const rid = roomId ?? null

  // Waiting ticks go when there's a signal: on opening the list, when the phone
  // comes back online, and every 20 seconds while any are left (a weak signal
  // can fail them without the phone ever going offline).
  const sendWaiting = useEffectEvent(() => {
    start(async () => {
      // Shown as they are until the list comes back from the server with them
      // in it, rather than unticking for a moment as each is sent.
      const ticks = unsentTicks()
      setOptimistic((prev) => prev.map((i) => (i.id in ticks ? { ...i, checked: ticks[i.id] } : i)))
      await sendUnsentTicks(toggleItemAction)
    })
  })
  useEffect(() => {
    if (!online || !anyWaiting) return
    sendWaiting()
    const timer = setInterval(() => sendWaiting(), 20_000)
    return () => clearInterval(timer)
  }, [online, anyWaiting])

  // The service worker keeps a copy of this list to open with no signal, fetched
  // afresh once it has settled after each change.
  useEffect(() => {
    const timer = setTimeout(() => keepForOffline(location.pathname), 2000)
    return () => clearTimeout(timer)
  }, [items])

  // A kept copy shows the list as it was when kept. Opened with a signal after
  // all (one too weak to bring the list in time), or once the phone is back
  // online, it catches up with what others changed meanwhile. Through a server
  // action, which, unlike a router refresh, gives up quietly if the signal
  // fails again instead of reloading the page.
  const catchUp = useEffectEvent(() => {
    start(async () => {
      try {
        await refreshListAction()
      } catch {
        // Still no signal: the next time it's back.
      }
    })
  })
  // How old the list is, by this phone's clock, is asked once, as it opens. The
  // clock may be wrong: a minute fast, it makes even the answer that has just
  // come look old, and asking again after each would never end.
  const opened = useEffectEvent(() => {
    const age = renderedAt === undefined ? 0 : Math.abs(Date.now() - renderedAt)
    if (navigator.onLine && age > STALE_MS) catchUp()
  })
  useEffect(() => opened(), [])
  const wasOnline = useRef(true)
  useEffect(() => {
    const backOnline = online && !wasOnline.current
    wasOnline.current = online
    if (backOnline) catchUp()
  }, [online])

  // Add-item form state
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState('')
  const [kind, setKind] = useState<'food' | 'other'>('food')
  const [adding, setAdding] = useState(false)
  const addingRef = useRef(false) // synchronous guard against double-submit

  function submitAdd() {
    const v = name.trim()
    if (!v) return // empty: nothing to add (silent)
    if (addingRef.current) {
      // re-entrant (e.g. Enter mashed while the previous add is in flight)
      toast.info(t('shop.stillAdding'))
      return
    }
    if (v.length > 200) {
      toast.error(t('shop.nameTooLong'))
      return
    }
    const q = qty.trim() === '' ? null : Number(qty)
    if (q !== null && (!Number.isFinite(q) || q < 0 || q > MAX_QUANTITY)) {
      toast.error(t('shop.badQty'))
      return
    }
    addingRef.current = true
    setAdding(true)
    const u = (unit === '' ? null : unit) as Unit
    const isFood = kind === 'food'
    // clear the text fields right away so the next item can be typed immediately
    setName('')
    setQty('')
    const optimisticRow: ShoppingListRow = {
      id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: v,
      total_quantity: q,
      unit: u,
      category: isFood ? categorizeIngredient(v) : 'Other',
      checked: false,
      source_recipe_ids: [],
      is_food: isFood,
      room_id: rid,
    }
    start(async () => {
      setOptimistic((prev) => stackInto(prev, optimisticRow)) // shows instantly, stacking duplicates
      const added = await attempt(() => addShoppingItemAction(rid, { name: v, isFood, quantity: q, unit: u }), t('shop.addFailed'))
      addingRef.current = false
      setAdding(false)
      // Put back what was typed, unless the next item is being typed already.
      if (!added) {
        setName((now) => now || v)
        setQty((now) => now || qty)
      }
    })
  }

  // A tick is sent straight away; with no signal it waits on this phone.
  function toggle(row: ShoppingListRow) {
    const checked = !row.checked
    start(async () => {
      setOptimistic((prev) => prev.map((i) => (i.id === row.id ? { ...i, checked } : i)))
      if (navigator.onLine) {
        try {
          const { error } = await toggleItemAction(row.id, checked)
          forgetTick(row.id) // one waiting from before is out of date now
          if (error) toast.error(error)
          return
        } catch {
          // No signal after all.
        }
      }
      // An item still being added has no id yet to send it with.
      if (!row.id.startsWith('tmp-')) rememberTick(row.id, checked)
    })
  }

  function complete() {
    start(async () => {
      setOptimistic((prev) => prev.filter((i) => !i.checked))
      try {
        // The server finishes the items it knows are ticked, so ticks still
        // waiting on this phone go first.
        await sendUnsentTicks(toggleItemAction)
        if (items.some((i) => i.id in unsentTicks())) throw new Error('Ticks not sent yet')
        const { saved = 0, cleared = 0 } = await completeShoppingAction(rid)
        toast.success(saved > 0 ? t('shop.doneSavedFood', { n: saved }) : t('shop.doneCleared', { n: cleared }))
      } catch {
        toast.error(t('shop.completeFailed'))
      }
    })
  }

  function clearAll() {
    start(async () => {
      setOptimistic([])
      await attempt(() => clearShoppingListAction(rid), t('shop.clearFailed'))
    })
  }

  function removeRow(id: string) {
    start(async () => {
      setOptimistic((prev) => prev.filter((i) => i.id !== id))
      await attempt(() => removeItemAction(id), t('shop.removeFailed'))
    })
  }

  function setQuantity(id: string, quantity: number | null) {
    start(async () => {
      setOptimistic((prev) => prev.map((i) => (i.id === id ? { ...i, total_quantity: quantity } : i)))
      await attempt(() => updateItemQuantityAction(id, quantity), t('shop.qtyUpdateFailed'))
    })
  }

  function renameRow(id: string, name: string) {
    start(async () => {
      // Mirror the server's re-filing so the row moves to its new aisle at once
      // instead of hopping there when the revalidated list arrives.
      setOptimistic((prev) => prev.map((i) => (i.id === id
        ? { ...i, name, category: i.is_food ? categorizeIngredient(name) : i.category }
        : i)))
      await attempt(() => updateItemNameAction(id, name), t('shop.nameUpdateFailed'))
    })
  }

  // What's left to buy, sent through the phone's share sheet (WeChat, Messages,
  // Notes…) so someone without the app can shop from it; where there's no
  // share sheet, copied to paste instead.
  async function share() {
    const text = shoppingListText(optimistic, t)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('shop.title'), text })
      } catch (err) {
        // Closing the share sheet without picking anything isn't a failure.
        if ((err as Error)?.name !== 'AbortError') toast.error(t('shop.shareFailed'))
      }
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('shop.listCopied'))
    } catch {
      toast.error(t('shop.shareFailed'))
    }
  }

  function renderRow(row: ShoppingListRow) {
    return (
      <li key={row.id} className="flex items-center gap-3 border-b py-2 text-sm">
        <Checkbox checked={row.checked} onCheckedChange={() => toggle(row)} aria-label={row.name} />
        <NameEditor row={row} onCommit={renameRow} />
        {row.source_recipe_ids.length > 1 && (
          <span className="rounded-full bg-secondary/20 px-2 py-0.5 text-[10px] text-secondary-foreground">
            {t('shop.merged', { n: row.source_recipe_ids.length })}
          </span>
        )}
        <QtyEditor row={row} unitLabel={row.unit ? t('unit.' + row.unit) : ''} onCommit={setQuantity} />
        <button type="button" onClick={() => removeRow(row.id)} aria-label={t('shop.removeItem', { item: row.name })} className="text-muted-foreground hover:text-destructive">✕</button>
      </li>
    )
  }

  const checkedCount = optimistic.filter((i) => i.checked).length
  const foodItems = optimistic.filter((i) => i.is_food)
  const dailyItems = optimistic.filter((i) => !i.is_food)
  const byAisle = AISLE_ORDER
    .map((aisle) => ({ aisle, rows: foodItems.filter((i) => i.category === aisle) }))
    .filter((g) => g.rows.length > 0)

  return (
    // data-shopping-list: how the service worker knows a page with the list in
    // it, to keep for offline, from one that failed.
    <div className="space-y-5" data-shopping-list>
      {(!online || unsent > 0) && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
          <WifiOff className="mt-0.5 size-4 shrink-0" />
          {online ? t('shop.unsentTicks', { n: unsent }) : t('shop.offline')}
        </p>
      )}

      {/* Add an extra item (name + optional quantity/unit + food/daily) */}
      <div className="rounded-xl border border-dashed p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isComposing(e)) {
                e.preventDefault()
                submitAdd()
              }
            }}
            placeholder={t('shop.addPlaceholder')}
            aria-label={t('shop.itemName')}
            className="min-w-[10rem] flex-1"
          />
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isComposing(e)) {
                e.preventDefault()
                submitAdd()
              }
            }}
            placeholder={t('form.qty')}
            aria-label={t('shop.quantityAria')}
            className="w-20"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            aria-label={t('shop.unitAria')}
            className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
          >
            <option value="">{t('form.unit')}</option>
            {UNIT_GROUPS.map((g) => (
              <optgroup key={g.label} label={t('unitGroup.' + g.label)}>
                {g.units.map((u) => (
                  <option key={u} value={u}>{t('unit.' + u)}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as 'food' | 'other')}
            aria-label={t('shop.itemTypeAria')}
            className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
          >
            <option value="food">{t('shop.food')}</option>
            <option value="other">{t('shop.daily')}</option>
          </select>
          <Button type="button" onClick={submitAdd} disabled={adding} className="shrink-0">
            <Plus className="size-4" /> {adding ? t('shop.adding') : t('common.add')}
          </Button>
        </div>
      </div>

      {optimistic.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="text-lg">{t('shop.empty')}</p>
          <p className="text-sm text-muted-foreground">
            {t('shop.emptyHint')}
          </p>
        </div>
      ) : (
        <>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{t('shop.checkedOf', { checked: checkedCount, total: optimistic.length })}</p>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="xs" onClick={share} disabled={checkedCount === optimistic.length}>
                  <Share /> {t('shop.share')}
                </Button>
                <ClearAllButton count={optimistic.length} onConfirm={clearAll} />
              </div>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-secondary transition-all"
                style={{ width: `${Math.round((checkedCount / optimistic.length) * 100)}%` }}
              />
            </div>
          </div>

          {foodItems.length > 0 && (
            <div className="space-y-4">
              <h2 className="flex items-center gap-2 font-serif text-lg text-primary"><AppleIcon className="size-5" />{t('shop.foodHeading')}</h2>
              {byAisle.map((group) => (
                <section key={group.aisle}>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('aisle.' + group.aisle)}</h3>
                  <ul>{group.rows.map(renderRow)}</ul>
                </section>
              ))}
            </div>
          )}

          {dailyItems.length > 0 && (
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 font-serif text-lg text-primary"><BasketIcon className="size-5" />{t('shop.dailyHeading')}</h2>
              <ul>{dailyItems.map(renderRow)}</ul>
            </div>
          )}

          {checkedCount > 0 && (
            <Button type="button" onClick={complete}>
              {t('shop.done', { n: checkedCount })}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

// Empties the whole list, so it asks first (the same two-step as deleting a
// recipe): unticked items go too, and on a room's list, everyone's.
function ClearAllButton({ count, onConfirm }: { count: number; onConfirm: () => void }) {
  const t = useT()
  const [confirming, setConfirming] = useState(false)

  if (!confirming) {
    return (
      <Button type="button" variant="outline" size="xs" onClick={() => setConfirming(true)}>
        <Trash2 /> {t('shop.clearAll')}
      </Button>
    )
  }
  return (
    <div className="flex gap-2">
      <Button
        type="button"
        variant="destructive"
        size="xs"
        onClick={() => {
          setConfirming(false)
          onConfirm()
        }}
      >
        {t('shop.confirmClearAll', { n: count })}
      </Button>
      {/* Focus lands on the safe choice, so a second Enter backs out. */}
      <Button type="button" variant="ghost" size="xs" autoFocus onClick={() => setConfirming(false)}>
        {t('common.cancel')}
      </Button>
    </div>
  )
}

// Click-to-edit name for a row: the name reads as text until you click it, then
// becomes a field. Commits on blur or Enter; Escape reverts. Same validation the
// add-item form applies, so a rename can't produce a row the form couldn't.
function NameEditor({
  row,
  onCommit,
}: {
  row: ShoppingListRow
  onCommit: (id: string, name: string) => void
}) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [val, setVal] = useState(row.name)
  // Re-sync the field when the stored name changes elsewhere (a revalidation, or
  // a rejected edit being reverted).
  const [synced, setSynced] = useState(row.name)
  // Escape has to beat the blur it triggers: the reverted value is still a
  // pending state update by the time commit() reads `val`, so flag it in a ref.
  const escaped = useRef(false)

  if (synced !== row.name) {
    setSynced(row.name)
    setVal(row.name)
  }

  function commit() {
    setEditing(false)
    if (escaped.current) {
      escaped.current = false
      setVal(row.name)
      return
    }
    const clean = val.trim()
    if (!clean) {
      setVal(row.name)
      toast.error(t('shop.enterName'))
      return
    }
    if (clean.length > 200) {
      setVal(row.name)
      toast.error(t('shop.nameTooLong'))
      return
    }
    if (clean === row.name) {
      setVal(row.name) // normalise display (trims stray whitespace)
      return
    }
    onCommit(row.id, clean)
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        title={t('shop.editName')}
        className={cn(
          'min-w-0 cursor-text truncate rounded px-1 py-0.5 text-left hover:bg-muted',
          row.checked && 'text-muted-foreground line-through',
        )}
      >
        {row.name}
      </button>
    )
  }

  return (
    <Input
      autoFocus
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !isComposing(e)) {
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === 'Escape' && !isComposing(e)) {
          escaped.current = true
          e.currentTarget.blur()
        }
      }}
      aria-label={t('shop.editName')}
      className="h-7 min-w-0 flex-1 px-2 py-0"
    />
  )
}

// Inline, editable quantity for a row. Commits on blur or Enter; Escape reverts.
// An empty field clears the quantity (unspecified). − and + either side step it
// by one and save straight away; they stand in for the browser's own spin
// arrows, which are hidden. The unit is shown but not editable here.
function QtyEditor({
  row,
  unitLabel,
  onCommit,
}: {
  row: ShoppingListRow
  unitLabel: string
  onCommit: (id: string, quantity: number | null) => void
}) {
  const t = useT()
  const [val, setVal] = useState(fmtQty(row.total_quantity))
  // Re-sync the field when the row's quantity changes elsewhere (stacking a
  // duplicate, a server revalidation, or reverting a rejected edit).
  const [synced, setSynced] = useState(row.total_quantity)
  if (synced !== row.total_quantity) {
    setSynced(row.total_quantity)
    setVal(fmtQty(row.total_quantity))
  }

  function commit() {
    const raw = val.trim()
    const q = raw === '' ? null : Number(raw)
    if (q !== null && (!Number.isFinite(q) || q < 0 || q > MAX_QUANTITY)) {
      setVal(fmtQty(row.total_quantity)) // reject invalid input, restore stored value
      toast.error(t('shop.badQty'))
      return
    }
    const next = q === null ? null : Math.round(q * 100) / 100
    if (next === row.total_quantity) {
      setVal(fmtQty(row.total_quantity)) // normalise display (e.g. "3.0" -> "3")
      return
    }
    onCommit(row.id, next)
  }

  // Step from what the field shows, so a tap straight after typing counts from
  // the typed number. − stops at 1 (✕ removes an item); an unspecified quantity
  // can only go up, to 1.
  const typed = val.trim() === '' ? null : Number(val)
  const shown = typed === null || (Number.isFinite(typed) && typed >= 0 && typed <= MAX_QUANTITY)
    ? typed
    : row.total_quantity

  function step(delta: 1 | -1) {
    const next = Math.round(Math.min(MAX_QUANTITY, Math.max(1, (shown ?? 0) + delta)) * 100) / 100
    setVal(fmtQty(next))
    onCommit(row.id, next)
  }

  return (
    <span className="ml-auto flex items-center gap-1 text-muted-foreground">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={() => step(-1)}
        disabled={shown === null || shown <= 1}
        aria-label={t('shop.decQtyAria')}
      >
        <Minus />
      </Button>
      <Input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !isComposing(e)) {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape' && !isComposing(e)) {
            setVal(fmtQty(row.total_quantity))
            e.currentTarget.blur()
          }
        }}
        aria-label={t('shop.editQtyAria')}
        className="h-7 w-14 [appearance:textfield] px-1 py-0 text-center [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={() => step(1)}
        disabled={shown !== null && shown >= MAX_QUANTITY}
        aria-label={t('shop.incQtyAria')}
      >
        <Plus />
      </Button>
      {unitLabel && <span className="min-w-8">{unitLabel}</span>}
    </span>
  )
}
