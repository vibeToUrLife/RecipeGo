'use client'
import { useEffect, useEffectEvent, useMemo, useOptimistic, useRef, useState, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { House, Minus, Plus, Share, Trash2, WifiOff } from 'lucide-react'
import { useAtHomeText } from '@/components/at-home'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'
import { AppleIcon, BasketIcon } from '@/components/icons'
import type { ShoppingListRow } from '@/lib/data/shopping'
import type { Unit } from '@/lib/types'
import { findStackTarget, stackedTotal } from '@/lib/stack'
import { AISLE_ORDER, categorizeIngredient } from '@/lib/aisles'
import { UNIT_GROUPS } from '@/lib/unit-options'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { catchUp } from '@/lib/catch-up'
import { isComposing } from '@/lib/ime'
import { listPath } from '@/lib/nav-pages'
import { MAX_QUANTITY } from '@/lib/recipe/limits'
import { listAmount } from '@/lib/units'
import { uuid } from '@/lib/uuid'
import { fmtQty, shoppingListText } from '@/lib/shopping-text'
import type { HomeThing } from '@/lib/cook/match'
import { keepForOffline, keepNow, keepOnceSettled, sendTick, sendUnsentTicks, ticksSettled, unsentTicks, useOnline, useSentTicks, useUnsentTicks } from '@/lib/offline-list'
import { toggleItemAction, removeItemAction, completeShoppingAction, clearShoppingListAction, addShoppingItemAction, updateItemQuantityAction, updateItemNameAction } from '@/app/shopping-list/actions'
import { usedUpAction } from '@/app/cook/actions'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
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

// What the service worker marks the copies with that it keeps for offline
// (public/sw.js), on the page's <html>. A list rendered longer ago than STALE_MS
// isn't fresh from the server either: Next.js brought it back from earlier.
const KEPT = 'data-kept'
const STALE_MS = 60_000

const NOTHING = new Map<string, HomeThing[]>()

// The tick, the name, the amount, its unit and ✕ stand in the same columns all
// down the list, whichever aisle a row is in. The amount's and the unit's are as
// wide as the widest there is on the list, and the name has the rest.
const COLUMNS = 'grid grid-cols-(--columns) gap-x-2 [--columns:auto_minmax(0,1fr)_auto_auto_auto]'
// A part of the list, down to a row, that keeps to the list's columns.
const IN_COLUMNS = 'col-span-full grid grid-cols-subgrid'
// In a browser too old for that, each row has columns of its own.
const ROW = `${IN_COLUMNS} gap-x-2 not-supports-[grid-template-columns:subgrid]:grid-cols-(--columns)`

export function ShoppingListView({ items, atHome = NOTHING, roomId, userId, renderedAt }: {
  items: ShoppingListRow[]
  // What there is at home already of each thing on it, by its name: from the
  // room's ingredients for a room's list.
  atHome?: Map<string, HomeThing[]>
  roomId?: string | null
  // Whose phone it is: ticks made with no signal are kept for them.
  userId?: string
  // When the server read it; from Date.now() there.
  renderedAt?: number
}) {
  const t = useT()
  const online = useOnline()
  // Ticks made with no signal wait on this phone to be sent; till then the list
  // shows them over what the server last said.
  const waiting = useUnsentTicks(userId)
  // So it does with ticks the server has had since this list was read: it's a
  // copy from before them, kept for offline.
  const sent = useSentTicks(userId)
  const shown = useMemo(
    () => items.map((i) => {
      if (i.id in waiting) return { ...i, checked: waiting[i.id] }
      const since = renderedAt !== undefined && i.id in sent && sent[i.id].at > renderedAt
      return since ? { ...i, checked: sent[i.id].checked } : i
    }),
    [items, waiting, sent, renderedAt],
  )
  const unsent = items.filter((i) => i.id in waiting).length
  const anyWaiting = Object.keys(waiting).length > 0
  const [optimistic, setOptimistic] = useOptimistic(shown)
  const [stocked, usedUp] = useOptimistic(atHome, (now, gone: HomeThing) =>
    new Map([...now].map(([name, things]) => [name, things.filter((thing) => thing.names[0] !== gone.names[0])])))
  const rid = roomId ?? null
  const path = listPath(rid)
  const [, request] = useRequest()
  // Answered only once they've gone on to another page, what's done here isn't
  // in the copy kept of the list for offline.
  const start = (run: () => Promise<void>) => request(async (stillHere) => {
    await run()
    if (!stillHere()) keepForOffline(path)
  })

  // Waiting ticks go when there's a signal: on opening the list, when the phone
  // comes back online, and every 20 seconds while any are left (a weak signal
  // can fail them without the phone ever going offline).
  const sendWaiting = useEffectEvent(() => {
    start(async () => {
      // Shown as they are until the list comes back from the server with them
      // in it, rather than unticking for a moment as each is sent.
      const ticks = unsentTicks(userId)
      setOptimistic((prev) => prev.map((i) => (i.id in ticks ? { ...i, checked: ticks[i.id] } : i)))
      await sendUnsentTicks(userId, toggleItemAction)
    })
  })
  useEffect(() => {
    if (!online || !anyWaiting) return
    sendWaiting()
    const timer = setInterval(() => sendWaiting(), 20_000)
    return () => clearInterval(timer)
  }, [online, anyWaiting])

  // The service worker keeps a copy of this list to open with no signal, fetched
  // afresh once it has settled after each change, or they leave it: for another
  // page, or with the phone put away.
  useEffect(() => keepOnceSettled(path), [items, path])
  useEffect(() => {
    const putAway = () => {
      if (document.visibilityState === 'hidden') keepNow()
    }
    document.addEventListener('visibilitychange', putAway)
    return () => {
      document.removeEventListener('visibilitychange', putAway)
      keepNow()
    }
  }, [])

  // Opened from a copy kept for offline (with no signal, or one too weak to
  // bring the list in time), or back online after a while without, it may be
  // behind. How old it is, by this phone's clock, is asked once, as it opens: the
  // clock may be wrong, and a minute fast, it makes even the answer that has just
  // come look old, and asking again after each would never end.
  const opened = useEffectEvent(() => {
    const age = renderedAt === undefined ? 0 : Math.abs(Date.now() - renderedAt)
    if (age > STALE_MS || document.documentElement.hasAttribute(KEPT)) catchUp()
    // Only the list the page opened with: the next comes from the server.
    document.documentElement.removeAttribute(KEPT)
  })
  useEffect(() => opened(), [])
  const wasOnline = useRef(true)
  useEffect(() => {
    if (online && !wasOnline.current) catchUp()
    wasOnline.current = online
  }, [online])

  // Add-item form state
  const [typed, setTyped] = useState({ name: '', qty: '' })
  const [unit, setUnit] = useState('')
  const [kind, setKind] = useState<'food' | 'other'>('food')
  const [adding, setAdding] = useState(false)
  const addingRef = useRef(false) // synchronous guard against double-submit

  function submitAdd() {
    const v = typed.name.trim()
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
    const q = typed.qty.trim() === '' ? null : Number(typed.qty)
    if (q !== null && (!Number.isFinite(q) || q < 0 || q > MAX_QUANTITY)) {
      toast.error(t('shop.badQty'))
      return
    }
    addingRef.current = true
    setAdding(true)
    const u = (unit === '' ? null : unit) as Unit
    const isFood = kind === 'food'
    // clear the text fields right away so the next item can be typed immediately
    setTyped({ name: '', qty: '' })
    const optimisticRow: ShoppingListRow = {
      // The one it's saved under too: ticked, changed or taken off before it has
      // been, which takes a moment on a weak signal, it's the same item.
      id: uuid(),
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
      const added = await attempt(() => addShoppingItemAction(rid, { id: optimisticRow.id, name: v, isFood, quantity: q, unit: u }), t('shop.addFailed'))
      addingRef.current = false
      setAdding(false)
      // Put back what was typed, unless the next item is being typed already.
      if (!added) setTyped((now) => (now.name || now.qty ? now : typed))
    })
  }

  // A tick is sent straight away; with no signal it waits on this phone.
  function toggle(row: ShoppingListRow) {
    const checked = !row.checked
    start(async () => {
      setOptimistic((prev) => prev.map((i) => (i.id === row.id ? { ...i, checked } : i)))
      const answer = await sendTick(userId, row.id, checked, toggleItemAction)
      if (answer?.error) toast.error(answer.error)
    })
  }

  function complete() {
    start(async () => {
      setOptimistic((prev) => prev.filter((i) => !i.checked))
      const done = await attempt(async () => {
        // The server finishes the items it knows are ticked, so ticks on their
        // way there go first, and those still waiting on this phone.
        await ticksSettled()
        await sendUnsentTicks(userId, toggleItemAction)
        if (items.some((i) => i.id in unsentTicks(userId))) throw new Error('Ticks not sent yet')
        return completeShoppingAction(rid)
      }, t('shop.completeFailed'))
      if (!done) return
      const { saved = 0, cleared = 0 } = done
      toast.success(saved > 0 ? t(rid ? 'shop.doneSavedRoom' : 'shop.doneSavedFood', { n: saved }) : t('shop.doneCleared', { n: cleared }))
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

  function takeFromHome(thing: HomeThing) {
    start(async () => {
      usedUp(thing)
      await attempt(() => usedUpAction(rid, thing.names), t('cook.saveFailed'))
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
    const things = row.is_food ? stocked.get(row.name) ?? [] : []
    return (
      <li key={row.id} className={cn(ROW, 'items-center border-b py-2 text-sm')}>
        <Checkbox checked={row.checked} onCheckedChange={() => toggle(row)} aria-label={row.name} />
        <div>
          <NameEditor row={row} onCommit={renameRow} />
          {row.source_recipe_ids.length > 1 && (
            <p className="px-1 text-xs text-muted-foreground">{t('shop.merged', { n: row.source_recipe_ids.length })}</p>
          )}
        </div>
        <QtyEditor row={row} onCommit={setQuantity} />
        <span className="text-muted-foreground">{row.unit && t('unit.' + row.unit)}</span>
        <button type="button" onClick={() => removeRow(row.id)} aria-label={t('shop.removeItem', { item: row.name })} className="relative pl-1 text-muted-foreground after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-destructive">✕</button>
        {/* On a line of its own: on a phone there's little room beside the amount. */}
        {things.length > 0 && (
          <div className="col-[2/-1] pt-1 pl-1">
            <AtHomeMark row={row} things={things} onSkip={() => removeRow(row.id)} onUsedUp={takeFromHome} />
          </div>
        )}
      </li>
    )
  }

  const checkedCount = optimistic.filter((i) => i.checked).length
  const foodItems = optimistic.filter((i) => i.is_food)
  const dailyItems = optimistic.filter((i) => !i.is_food)
  const byAisle = AISLE_ORDER
    .map((aisle) => ({ aisle, rows: foodItems.filter((i) => i.category === aisle) }))
    .filter((g) => g.rows.length > 0)
  const digits = Math.max(...optimistic.map((i) => fmtQty(i.total_quantity).length))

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
            value={typed.name}
            onChange={(e) => setTyped({ ...typed, name: e.target.value })}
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
            value={typed.qty}
            onChange={(e) => setTyped({ ...typed, qty: e.target.value })}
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
                <ClearAllButton count={optimistic.length} inRoom={!!rid} onConfirm={clearAll} />
              </div>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-secondary transition-all"
                style={{ width: `${Math.round((checkedCount / optimistic.length) * 100)}%` }}
              />
            </div>
          </div>

          <div className={cn(COLUMNS, 'gap-y-5')} style={{ '--digits': digits } as CSSProperties}>
            {foodItems.length > 0 && (
              <div className={cn(IN_COLUMNS, 'gap-y-4')}>
                <h2 className="col-span-full flex items-center gap-2 font-serif text-lg text-primary"><AppleIcon className="size-5" />{t('shop.foodHeading')}</h2>
                {byAisle.map((group) => (
                  <section key={group.aisle} className={IN_COLUMNS}>
                    <h3 className="col-span-full mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('aisle.' + group.aisle)}</h3>
                    <ul className={IN_COLUMNS}>{group.rows.map(renderRow)}</ul>
                  </section>
                ))}
              </div>
            )}

            {dailyItems.length > 0 && (
              <div className={cn(IN_COLUMNS, 'gap-y-1')}>
                <h2 className="col-span-full flex items-center gap-2 font-serif text-lg text-primary"><BasketIcon className="size-5" />{t('shop.dailyHeading')}</h2>
                <ul className={IN_COLUMNS}>{dailyItems.map(renderRow)}</ul>
              </div>
            )}
          </div>

          {checkedCount > 0 && (
            // Too long for one line on a narrow phone.
            <Button type="button" onClick={complete} className="h-auto min-h-8 max-w-full py-1 whitespace-normal">
              {t('shop.done', { n: checkedCount })}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

// "Clear all". It asks first, in a dialog of its own: unticked items go too,
// and on a room's list, everyone's.
function ClearAllButton({ count, inRoom, onConfirm }: { count: number; inRoom: boolean; onConfirm: () => void }) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="xs" onClick={() => setAsking(true)}>
        <Trash2 /> {t('shop.clearAll')}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('shop.clearTitle')}
        body={<>
          {t('shop.clearBody', { n: count })}
          {inRoom && <> {t('shop.clearRoom')}</>}
        </>}
        confirm={<><Trash2 className="size-4" /> {t('shop.clearConfirm')}</>}
        onConfirm={onConfirm}
      />
    </>
  )
}

// Says there's some of an item at home already, and how much if that's noted; and
// what it is, where that goes by another name than the item. A tap offers what
// follows from it: not to buy it, or that it's used up after all.
function AtHomeMark({ row, things, onSkip, onUsedUp }: {
  row: ShoppingListRow
  things: HomeThing[]
  onSkip: () => void
  onUsedUp: (thing: HomeThing) => void
}) {
  const t = useT()
  const says = useAtHomeText()(things)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${row.name}: ${says}`}
        className={cn(
          'flex max-w-full items-center gap-1 rounded-2xl bg-accent/25 px-2 py-1 text-left text-xs font-medium wrap-anywhere text-foreground hover:bg-accent/40',
          row.checked && 'bg-muted text-muted-foreground',
        )}
      >
        <House className="size-3 shrink-0" /> {says}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto max-w-(--available-width)">
        <DropdownMenuItem className="py-2" onClick={onSkip}>{t('shop.dontBuy')}</DropdownMenuItem>
        {things.map((thing) => (
          <DropdownMenuItem key={thing.names[0]} className="py-2" onClick={() => onUsedUp(thing)}>
            {things.length === 1 ? t('shop.usedUp') : t('shop.usedUpOne', { name: thing.name })}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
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
          'cursor-text rounded px-1 py-0.5 text-left wrap-anywhere hover:bg-muted',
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
      className="h-7 px-2 py-0"
    />
  )
}

// Inline, editable quantity for a row. Commits on blur or Enter; Escape reverts.
// An empty field clears the quantity (unspecified). − and + either side step it
// by one and save straight away; they stand in for the browser's own spin
// arrows, which are hidden. The field is as wide as the longest amount on the
// list needs (--digits, set there), or that would show with its end cut off. On
// a screen under 320 px wide the name needs the room that − and + take.
function QtyEditor({
  row,
  onCommit,
}: {
  row: ShoppingListRow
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
    const next = q === null ? null : listAmount(q)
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
    const next = listAmount(Math.min(MAX_QUANTITY, Math.max(1, (shown ?? 0) + delta)))
    setVal(fmtQty(next))
    onCommit(row.id, next)
  }

  return (
    <span className="flex items-center gap-1 text-muted-foreground">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        className="max-[319px]:hidden"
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
        className="h-7 w-[max(3rem,calc(var(--digits)*1ch+0.75rem))] [appearance:textfield] px-1 py-0 text-center [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        className="max-[319px]:hidden"
        onClick={() => step(1)}
        disabled={shown !== null && shown >= MAX_QUANTITY}
        aria-label={t('shop.incQtyAria')}
      >
        <Plus />
      </Button>
    </span>
  )
}
