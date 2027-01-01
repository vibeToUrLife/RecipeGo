'use client'
import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { addToHomeAction, usedUpAction } from '@/app/cook/actions'
import { PILL } from '@/components/chip'
import { useT } from '@/components/i18n-provider'
import { attempt } from '@/lib/attempt'
import type { UsedThing } from '@/lib/cook/match'
import { useRequest } from '@/lib/use-request'
import { cn } from '@/lib/utils'

// Once a meal has been eaten: which of what it took is used up? A tap on one takes
// it off the ingredients at home, and another puts it back. It's asked in a toast,
// that goes by itself when it's let be. Several meals ticked in a row share one.
//
// It comes up over the plan, and may well cover the next meal's ✓. So it waits for
// the last of them to be ticked, and as it comes up, or grows, it takes no taps
// for a moment: those were meant for what's beneath.

const ASKED_FOR_MS = 15_000, PAUSE_MS = 1_500, SETTLES_MS = 700

interface Asked { toastId: string; meals: Map<string, UsedThing[]>; soon?: ReturnType<typeof setTimeout> }
// What's being asked, or is about to be, for each room (null: your own ingredients).
const asked = new Map<string | null, Asked>()
// From when on it may come up.
let count = 0, notBefore = 0

// A meal's ✓ was tapped, on or off. One that wasn't eaten after all isn't asked
// about. `pause`: how long it waits, where there's something else to read first.
export function mealTicked(roomId: string | null, mealId: string, eaten: boolean, pause = PAUSE_MS) {
  notBefore = Date.now() + pause
  const now = asked.get(roomId)
  if (!now) return
  const wasAsked = !eaten && now.meals.delete(mealId)
  if (now.meals.size === 0) end(roomId, now)
  else if (wasAsked || now.soon) showSoon(roomId, now)
}

export function askUsedUp(roomId: string | null, mealId: string, used: UsedThing[]) {
  if (used.length === 0) return
  const now = asked.get(roomId) ?? { toastId: `used-up-${++count}`, meals: new Map() }
  asked.set(roomId, now)
  now.meals.set(mealId, used)
  showSoon(roomId, now)
}

const keyOf = (thing: UsedThing) => thing.rows[0].name

function showSoon(roomId: string | null, now: Asked) {
  clearTimeout(now.soon)
  now.soon = setTimeout(() => {
    now.soon = undefined
    show(roomId, now)
  }, Math.max(0, notBefore - Date.now()))
}

function show(roomId: string | null, now: Asked) {
  const things = [...new Map([...now.meals.values()].flat().map((thing) => [keyOf(thing), thing])).values()]
  toast(<UsedUp roomId={roomId} things={things} since={Date.now()} onDone={() => end(roomId, now)} />, {
    id: now.toastId,
    duration: Infinity, // it sees to that itself
    className: 'under-dialogs as-card',
    classNames: { content: 'w-full min-w-0' },
    onDismiss: () => end(roomId, now), // swiped away
  })
}

function end(roomId: string | null, now: Asked) {
  if (asked.get(roomId) !== now) return
  clearTimeout(now.soon)
  asked.delete(roomId)
  toast.dismiss(now.toastId)
}

// `since` is when it came up, or last grew.
function UsedUp({ roomId, things, since, onDone }: { roomId: string | null; things: UsedThing[]; since: number; onDone: () => void }) {
  const t = useT()
  const [gone, setGone] = useState<string[]>([])
  // As far as the server has said, and the last tap on each: one that couldn't be
  // saved goes back to the former, unless it's been tapped again.
  const saved = useRef(new Map<string, boolean>()), lastTap = useRef(new Map<string, object>())
  const [held, setHeld] = useState(false)
  const [, start] = useRequest()

  // From the last tap on, or from another meal's being ticked.
  useEffect(() => {
    if (held) return
    const timer = setTimeout(onDone, ASKED_FOR_MS)
    return () => clearTimeout(timer)
  }, [held, gone, onDone])

  const isSettled = () => Date.now() - since >= SETTLES_MS

  function tap(thing: UsedThing) {
    if (!isSettled()) return
    const key = keyOf(thing), used = !gone.includes(key), tap = {}
    const mark = (used: boolean) => setGone((now) => [...now.filter((name) => name !== key), ...(used ? [key] : [])])
    mark(used)
    lastTap.current.set(key, tap)
    start(async () => {
      const done = await attempt(
        () => (used ? usedUpAction(roomId, thing.rows.map((row) => row.name)) : addToHomeAction(roomId, thing.rows)),
        t('cook.saveFailed'),
      )
      if (done) saved.current.set(key, used)
      else if (lastTap.current.get(key) === tap) mark(saved.current.get(key) ?? false)
    })
  }

  return (
    <div
      onPointerEnter={(e) => setHeld(e.pointerType === 'mouse')}
      onPointerLeave={() => setHeld(false)}
      onFocus={(e) => setHeld(e.target.matches(':focus-visible'))}
      onBlur={() => setHeld(false)}
      className="space-y-2"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-base leading-snug font-semibold mouse:text-sm">{t('cook.usedUpAsk')}</p>
        <button type="button" onClick={() => isSettled() && onDone()} aria-label={t('common.close')} className="relative shrink-0 text-muted-foreground after:absolute after:-inset-3.5 hover:text-foreground">
          <X className="pointer-events-none size-4" />
        </button>
      </div>
      <div role="group" aria-label={t('cook.usedUpAsk')} className="-my-0.75 flex max-h-[40dvh] touch-pan-y flex-wrap gap-2 overflow-y-auto py-0.75">
        {things.map((thing) => {
          const used = gone.includes(keyOf(thing))
          return (
            <button
              key={keyOf(thing)}
              type="button"
              aria-pressed={used}
              onClick={() => tap(thing)}
              className={cn(
                PILL, '*:pointer-events-none',
                used ? 'bg-primary text-primary-foreground line-through' : 'bg-secondary hover:bg-accent',
              )}
            >
              {thing.name}{thing.amount && <span className={cn('ml-1.5 text-sm mouse:text-xs', !used && 'text-muted-foreground')}>{thing.amount}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
