'use client'
import { useEffect, useEffectEvent, useMemo, useOptimistic, useRef, useState, type ComponentProps, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { Check, House, Minus, Plus, Share, Trash2, WifiOff, X } from 'lucide-react'
import { AddItemForm, MAX_ITEM_NAME, type NewItem } from '@/components/add-item-form'
import { useAtHomeText } from '@/components/at-home'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'
import type { ShoppingListRow } from '@/lib/data/shopping'
import { findStackTarget, stackedTotal, stepped } from '@/lib/stack'
import { AISLE_ORDER, categorizeIngredient } from '@/lib/aisles'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { catchUp } from '@/lib/catch-up'
import { isComposing } from '@/lib/ime'
import { listPath } from '@/lib/nav-pages'
import { countedIn, withMeasure } from '@/lib/recipe/ingredient-text'
import { MAX_QUANTITY } from '@/lib/recipe/limits'
import { listAmount } from '@/lib/units'
import { useSunk } from '@/lib/use-sunk'
import { fmtQty, shoppingListText } from '@/lib/shopping-text'
import type { HomeThing } from '@/lib/cook/match'
import { keepForOffline, keepNow, keepOnceSettled, sendTick, sendUnsentTicks, ticksSettled, unsentTicks, useOnline, useSentTicks, useUnsentTicks } from '@/lib/offline-list'
import { toggleItemAction, removeItemAction, completeShoppingAction, clearShoppingListAction, addShoppingItemAction, stepItemQuantityAction, updateItemQuantityAction, updateItemNameAction } from '@/app/shopping-list/actions'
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
// down the list, whichever aisle a row is in, and among what's bought too. The
// amount's and the unit's are as wide as the widest there is on the list, and the
// name has the rest. On a phone a unit in two words, to taste, is on two lines.
const COLUMNS = 'grid grid-cols-(--columns) gap-x-2 [--columns:auto_minmax(0,1fr)_auto_auto_auto] @max-[24rem]:gap-x-1.5 @max-[24rem]:[--columns:auto_minmax(0,1fr)_auto_fit-content(2.25rem)_auto]'
// A part of the list, down to a row, that keeps to the list's columns.
const IN_COLUMNS = 'col-span-full grid grid-cols-subgrid'
// In a browser too old for that, each row has columns of its own.
const ROW = `${IN_COLUMNS} gap-x-2 @max-[24rem]:gap-x-1.5 not-supports-[grid-template-columns:subgrid]:grid-cols-(--columns)`
// Those that belong together, on a card.
const ROWS = `${IN_COLUMNS} rounded-xl bg-card px-3.5 py-1 @max-[21rem]:px-3`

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
  const list = useRef<HTMLDivElement>(null)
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

  async function addItem({ id, name, quantity, unit, isFood }: NewItem) {
    const item: ShoppingListRow = {
      // The one it's saved under too: ticked, changed or taken off before it has
      // been, which takes a moment on a weak signal, it's the same item.
      id,
      name,
      total_quantity: quantity,
      unit,
      category: isFood ? categorizeIngredient(name) : 'Other',
      checked: false,
      source_recipe_ids: [],
      is_food: isFood,
      room_id: rid,
    }
    return new Promise<boolean>((done) => start(async () => {
      setOptimistic((prev) => stackInto(prev, item)) // shows instantly, stacking duplicates
      done(!!(await attempt(() => addShoppingItemAction(rid, { id, name, isFood, quantity, unit }), t('shop.addFailed'), t('shop.addUnsure'))))
    }))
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

  function stepQuantity(id: string, by: 1 | -1) {
    start(async () => {
      setOptimistic((prev) => prev.map((i) => (i.id === id ? { ...i, total_quantity: stepped(i.total_quantity, by) } : i)))
      await attempt(() => stepItemQuantityAction(id, by), t('shop.qtyUpdateFailed'))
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

  const ticked = optimistic.filter((i) => i.checked).map((i) => i.id)
  const left = optimistic.length - ticked.length
  // What's bought stands at the bottom, for what's left to be seen at a glance.
  // One just ticked stays where it is for a moment yet (see useSunk).
  const sunk = useSunk(ticked, list)
  const bought = sunk.flatMap((id) => optimistic.find((i) => i.id === id) ?? [])
  const toBuy = optimistic.filter((i) => !sunk.includes(i.id))
  const food = toBuy.filter((i) => i.is_food)
  const daily = toBuy.filter((i) => !i.is_food)
  const byAisle = AISLE_ORDER
    .map((aisle) => ({ aisle, rows: food.filter((i) => i.category === aisle) }))
    .filter((g) => g.rows.length > 0)
  const digits = Math.max(...optimistic.map((i) => fmtQty(i.total_quantity).length))

  function renderRow(row: ShoppingListRow) {
    const down = sunk.includes(row.id)
    // Bought, it's no longer a question what there is of it at home.
    const things = row.is_food && !down ? stocked.get(row.name) ?? [] : []
    // 牛奶（盒） is 牛奶, in 盒.
    const counted = countedIn({ name: row.name, quantity: row.total_quantity, unit: row.unit })
    return (
      <li key={row.id} data-place={row.id} className={cn(ROW, 'min-h-13 items-center border-b py-0.5 last:border-0 mouse:min-h-0 mouse:py-2')}>
        {/* Easily hit: as tall as its row, and as wide as the page's edge. */}
        <Checkbox
          checked={row.checked}
          onCheckedChange={() => toggle(row)}
          aria-label={row.name}
          className="after:-inset-y-3.5 after:-right-2 after:-left-7 mouse:after:-inset-2"
        />
        {/* Where the letters are big and the screen isn't, on a line of its own. */}
        <div className="@max-[18rem]:col-[2/-1]">
          <NameEditor
            name={counted?.name ?? row.name}
            done={row.checked}
            // Unless it's typed with what it's counted in now: 牛奶（瓶）.
            onCommit={(name) => renameRow(row.id, counted && !countedIn({ name, quantity: 1, unit: null }) ? withMeasure(name, counted.measure) : name)}
          />
          {row.source_recipe_ids.length > 1 && !down && (
            <p className="px-1 text-xs text-muted-foreground">{t('shop.merged', { n: row.source_recipe_ids.length })}</p>
          )}
        </div>
        {down ? <span className="text-center text-sm text-muted-foreground @max-[18rem]:col-start-3">{fmtQty(row.total_quantity)}</span> : <QtyEditor row={row} onCommit={setQuantity} onStep={stepQuantity} />}
        <span className="text-sm text-muted-foreground">{row.unit ? t('unit.' + row.unit) : counted?.measure}</span>
        <button
          type="button"
          onClick={() => removeRow(row.id)}
          aria-label={t('shop.removeItem', { item: row.name })}
          className="relative z-1 -mr-1.5 grid size-7 place-items-center rounded-full text-muted-foreground/75 outline-none after:absolute after:-inset-2 hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50 mouse:size-5 mouse:after:-inset-1.5"
        >
          <X className="size-4.5 mouse:size-4" />
        </button>
        {/* On a line of its own, right under the name: on a phone there's little
            room beside the amount. Where it's long it can be pressed a little way up
            into the amount and ✕, which are above it there. */}
        {things.length > 0 && (
          <div className="col-[2/-1] -mt-2 pb-2.5 pl-1 mouse:mt-0 mouse:pb-0">
            <AtHomeMark row={row} things={things} onSkip={() => removeRow(row.id)} onUsedUp={takeFromHome} />
          </div>
        )}
      </li>
    )
  }

  return (
    // data-shopping-list: how the service worker knows a page with the list in
    // it, to keep for offline, from one that failed.
    <div className="@container space-y-3 lg:space-y-5" data-shopping-list>
      {(!online || unsent > 0) && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-secondary px-3.5 py-2.5 text-sm text-muted-foreground">
          <WifiOff className="mt-0.5 size-4 shrink-0" />
          {online ? t('shop.unsentTicks', { n: unsent }) : t('shop.offline')}
        </p>
      )}

      <AddItemForm onAdd={addItem} isListed={(id) => items.some((i) => i.id === id)} />

      {optimistic.length === 0 ? (
        <div className="rounded-2xl bg-card p-10 text-center">
          <p className="text-lg font-semibold">{t('shop.empty')}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('shop.emptyHint')}
          </p>
        </div>
      ) : (
        <>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <p className="text-sm text-muted-foreground">{left > 0 ? t('shop.left', { n: left }) : t('shop.allBought')}</p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" variant="secondary" size="xs" onClick={share} disabled={left === 0}>
                  <Share /> {t('shop.share')}
                </Button>
                <ClearAllButton count={optimistic.length} inRoom={!!rid} onConfirm={clearAll} />
              </div>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.round((ticked.length / optimistic.length) * 100)}%` }}
              />
            </div>
          </div>

          <div ref={list} className={cn(COLUMNS, 'gap-y-6 pt-1 [overflow-anchor:none]')} style={{ '--digits': digits } as CSSProperties}>
            {food.length > 0 && (
              <div className={cn(IN_COLUMNS, 'gap-y-3')}>
                <h2 data-place="food" className="col-span-full text-xl">{t('shop.foodHeading')}</h2>
                {byAisle.map((group) => (
                  <section key={group.aisle} className={cn(IN_COLUMNS, 'gap-y-1.5')}>
                    <h3 data-place={group.aisle} className="col-span-full text-[0.8125rem] font-semibold tracking-normal text-muted-foreground">{t('aisle.' + group.aisle)}</h3>
                    <ul className={ROWS}>{group.rows.map(renderRow)}</ul>
                  </section>
                ))}
              </div>
            )}

            {daily.length > 0 && (
              <div className={cn(IN_COLUMNS, 'gap-y-2.5')}>
                <h2 data-place="daily" className="col-span-full text-xl">{t('shop.dailyHeading')}</h2>
                <ul className={ROWS}>{daily.map(renderRow)}</ul>
              </div>
            )}

            {(ticked.length > 0 || bought.length > 0) && (
              <section className={cn(IN_COLUMNS, 'gap-y-2.5')}>
                <div data-place="bought" className="col-span-full flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="mr-auto text-xl">{t('shop.bought', { n: ticked.length })}</h2>
                  <Button type="button" onClick={complete} disabled={ticked.length === 0}><Check /> {t('shop.done')}</Button>
                  <p className="w-full text-sm text-muted-foreground">{t('shop.doneHint')}</p>
                </div>
                <ul className={cn(ROWS, 'empty:hidden')}>{bought.map(renderRow)}</ul>
              </section>
            )}
          </div>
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
      <Button type="button" variant="secondary" size="xs" onClick={() => setAsking(true)}>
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
        className="relative flex max-w-full items-center gap-1 rounded-md text-left text-[0.8125rem]/normal wrap-anywhere text-muted-foreground outline-none after:absolute after:-inset-x-1 after:-top-2 after:-bottom-4 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 mouse:text-xs mouse:after:-inset-y-1"
      >
        <House className="size-3.5 shrink-0 mouse:size-3" /> {says}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto max-w-(--available-width)">
        <DropdownMenuItem onClick={onSkip}>{t('shop.dontBuy')}</DropdownMenuItem>
        {things.map((thing) => (
          <DropdownMenuItem key={thing.names[0]} onClick={() => onUsedUp(thing)}>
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
function NameEditor({ name, done, onCommit }: { name: string; done: boolean; onCommit: (name: string) => void }) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  // What's typed over it stays as it is, whatever someone else makes of the name
  // meanwhile.
  const [typed, setTyped] = useState<string | null>(null)
  // Escape has to beat the blur it triggers: the reverted value is still a
  // pending state update by the time commit() reads it, so flag it in a ref.
  const escaped = useRef(false)

  function commit() {
    setEditing(false)
    setTyped(null)
    const clean = escaped.current || typed === null ? name : typed.trim()
    escaped.current = false
    const failure = !clean ? 'shop.enterName' : clean.length > MAX_ITEM_NAME ? 'shop.nameTooLong' : null
    if (clean === name) return // the same, but for spaces around it
    if (failure) toast.error(t(failure))
    else onCommit(clean)
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        title={t('shop.editName')}
        className={cn(
          'min-h-11 min-w-11 max-w-full cursor-text rounded-sm px-1 py-1 text-left leading-snug wrap-anywhere hover:bg-muted mouse:min-h-0 mouse:py-0.5 mouse:text-sm',
          done && 'text-muted-foreground line-through',
        )}
      >
        {name}
      </button>
    )
  }

  return (
    <Input
      autoFocus
      value={typed ?? name}
      onChange={(e) => setTyped(e.target.value)}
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
      enterKeyHint="done"
      className="px-2 mouse:h-7 mouse:px-2 mouse:py-0"
    />
  )
}

// What's typed as an amount: null for none of it, undefined for what isn't one.
function amountIn(typed: string): number | null | undefined {
  if (!typed.trim()) return null
  const q = Number(typed)
  return Number.isFinite(q) && q >= 0 && q <= MAX_QUANTITY ? listAmount(q) : undefined
}

// Inline, editable quantity for a row. Commits on blur or Enter; Escape reverts.
// An empty field clears the quantity (unspecified). − and + either side step it
// by one and save straight away; they stand in for the browser's own spin
// arrows, which are hidden. The field is as wide as the longest amount on the
// list needs (--digits, set there), and the one being typed, or that would show
// with its end cut off. On a narrow screen, or with big letters, the name needs
// the room they'd take.
function QtyEditor({
  row,
  onCommit,
  onStep,
}: {
  row: ShoppingListRow
  onCommit: (id: string, quantity: number | null) => void
  onStep: (id: string, by: 1 | -1) => void
}) {
  const t = useT()
  const box = useRef<HTMLInputElement>(null)
  const stored = row.total_quantity
  // What's typed over it stays as it is, whatever someone else makes of the
  // amount meanwhile.
  const [typed, setTyped] = useState<string | null>(null)
  const escaped = useRef(false) // as in NameEditor
  const read = typed === null ? stored : amountIn(typed)
  const shown = read === undefined ? stored : read
  // What the box can't read as a number at all, 2e or 1..5, it gives as ''.
  const isUnread = () => !!box.current?.validity.badInput

  function commit() {
    const bad = read === undefined || isUnread()
    const wanted = bad || escaped.current ? stored : read
    if (bad && !escaped.current) toast.error(t('shop.badQty'))
    escaped.current = false
    setTyped(null)
    // By hand too, as React hears nothing of what the box couldn't read.
    if (box.current) box.current.value = fmtQty(wanted)
    if (wanted !== stored) onCommit(row.id, wanted)
  }

  // Step from what the field shows, so a tap straight after typing counts from
  // the typed number.
  function step(by: 1 | -1) {
    setTyped(null)
    if (typed === null || isUnread()) onStep(row.id, by)
    else onCommit(row.id, stepped(shown, by))
  }

  return (
    <span className="relative z-1 flex h-10 rounded-full bg-secondary text-muted-foreground focus-within:ring-2 focus-within:ring-ring @max-[18rem]:col-start-3 mouse:h-7">
      <StepButton onClick={() => step(-1)} disabled={shown === null || shown <= 1} label={t('shop.decQtyAria')}><Minus /></StepButton>
      <input
        ref={box}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={typed ?? fmtQty(stored)}
        onChange={(e) => setTyped(e.target.value)}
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
        aria-label={t('shop.editQtyAria')}
        enterKeyHint="done"
        // No longer than the longest there can be: 99999.99.
        style={{ '--typed': Math.min(typed?.length ?? 0, 8) } as CSSProperties}
        className="-my-0.75 h-11 w-[max(--spacing(11),calc(max(var(--digits),var(--typed))*1ch+--spacing(2)))] mouse:w-[max(--spacing(9),calc(max(var(--digits),var(--typed))*1ch+--spacing(2)))] [appearance:textfield] mouse:my-0 mouse:h-auto bg-transparent text-center text-base text-foreground outline-none @max-[21rem]:min-w-12 mouse:text-sm [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <StepButton onClick={() => step(1)} disabled={shown !== null && shown >= MAX_QUANTITY} label={t('shop.incQtyAria')}><Plus /></StepButton>
    </span>
  )
}

// The box around the two is 40px high, and so wide is each of them; a little
// over its edges, they're 44.
function StepButton({ label, ...button }: { label: string } & Pick<ComponentProps<'button'>, 'onClick' | 'disabled' | 'children'>) {
  return (
    <button
      type="button"
      aria-label={label}
      className="relative grid w-10 place-items-center rounded-full outline-none after:absolute after:inset-x-0 after:-inset-y-1 first:after:-left-1 last:after:-right-1 hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground disabled:opacity-40 @max-[21rem]:hidden mouse:w-7 [&_svg]:size-4.5 mouse:[&_svg]:size-3.5"
      {...button}
    />
  )
}
