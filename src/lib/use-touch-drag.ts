'use client'
import { useEffect, useEffectEvent, type RefObject } from 'react'
import { pinnedHeight } from '@/lib/pinned-height'

// Moving something about with a finger, as on a phone, where the browser's own
// drag and drop doesn't start from a touch. A press held still for HOLD_MS
// picks it up (with a buzz, where the phone can); from then the finger carries
// a copy of it about, the page scrolling when the finger nears the top or the
// bottom, and letting go drops it on whatever is under the finger. A finger
// that moves first is scrolling the page, and a quick tap is a tap: both are
// left to the browser.
//
// The page can only be kept from scrolling under the finger while nothing has
// started scrolling it (once iOS has, it ignores being asked to stop), so the
// press has to be held still: SLOP_PX of give, less than iOS's own before it
// starts to scroll.
export const HOLD_MS = 350
export const SLOP_PX = 8
// Near the top of the screen (below what's pinned there) or its bottom, the
// page scrolls under the finger, toward that edge. Near is within EDGE_SHARE of
// what's on screen, kept between EDGE_MIN_PX and EDGE_MAX_PX: easy to get a
// finger into, yet leaving the slots just inside it to be dropped on. The
// speed it heads for goes from SLOWEST_SHARE of FASTEST where the edge begins
// up to FASTEST at it and past it (over the header), in px a millisecond, so
// it's as fast on a 120Hz screen as on a 60Hz one.
const EDGE_SHARE = 0.15
const EDGE_MIN_PX = 56
const EDGE_MAX_PX = 96
const FASTEST = 1.2
const SLOWEST_SHARE = 0.2
// It waits a moment first: DWELL_OVER_TARGET_MS with the finger over something
// it can be dropped on, as the finger may have gone there to drop it (and takes
// a moment to see it light up), and finds the page still where it was; and
// DWELL_MS over anything else (the header, or off the bottom of the screen),
// where it can only be wanting the page to scroll. Then it gets going from
// standing, gently, over RAMP_MS; then goes on speeding up the longer the
// finger stays, to BOOST times as fast BOOST_MS later, for a day at the other
// end of the week.
export const DWELL_MS = 150
export const DWELL_OVER_TARGET_MS = 450
const RAMP_MS = 500
const BOOST = 2
const BOOST_MS = 1500
// It only scrolls toward an edge the finger is heading for, so a meal picked
// up near the top and carried down doesn't set the page off upward; heading
// back by TURN_PX, more than a finger's wobble, has turned it round, and stops
// the page at once.
const TURN_PX = 16
// The most time one frame moves it on by, after the phone stalls.
const LONGEST_FRAME_MS = 48

// The speed to head for, in px a millisecond (negative: up), with the finger
// at y and the page showing between top and bottom.
export function edgeSpeed(y: number, top: number, bottom: number): number {
  const zone = Math.min(EDGE_MAX_PX, Math.max(EDGE_MIN_PX, (bottom - top) * EDGE_SHARE))
  const at = (depth: number) => FASTEST * (SLOWEST_SHARE + (1 - SLOWEST_SHARE) * Math.min(1, depth / zone))
  if (y < top + zone) return -at(top + zone - y)
  if (y > bottom - zone) return at(y - (bottom - zone))
  return 0
}

// How much of that speed to scroll at, `going` ms after the page got going:
// none at first, all of it after RAMP_MS, and up to BOOST times it.
export function edgeRamp(going: number): number {
  const t = Math.max(0, going)
  if (t < RAMP_MS) return (t / RAMP_MS) ** 2
  return 1 + (BOOST - 1) * Math.min(1, (t - RAMP_MS) / BOOST_MS)
}

export interface TouchDragHandlers {
  // Picked up.
  onLift(): void
  // What's under the finger now: the `attribute` value of the nearest element
  // carrying it, or null over nothing that takes a drop.
  onOver(target: string | null): void
  // Let go, over that.
  onDrop(target: string | null): void
  // Dropped or not (another app took the touch, say): the drag is over.
  onEnd(): void
}

type TouchPoint = { identifier: number; clientX: number; clientY: number }
const ours = (list: TouchList | ArrayLike<TouchPoint>, id: number): TouchPoint | null => {
  for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]
  return null
}

// Lets the element `ref` holds be dragged by a finger while `enabled`, onto the
// elements carrying `attribute`.
export function useTouchDrag(
  ref: RefObject<HTMLElement | null>,
  attribute: string,
  enabled: boolean,
  handlers: TouchDragHandlers,
): void {
  const lift = useEffectEvent(() => handlers.onLift())
  const over = useEffectEvent((target: string | null) => handlers.onOver(target))
  const drop = useEffectEvent((target: string | null) => handlers.onDrop(target))
  const end = useEffectEvent(() => handlers.onEnd())

  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    let pressing = false
    let lifted = false
    let id = 0
    let startX = 0
    let startY = 0
    let x = 0
    let y = 0
    let grabX = 0
    let grabY = 0
    let top = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let frame = 0
    let copy: HTMLElement | null = null
    let target: string | null = null
    // Which way the finger is heading since it picked the thing up (-1 up, 1
    // down, 0 not moved yet: the page stays put, even near an edge), and the
    // furthest it has gone that way.
    let heading = 0
    let furthest = 0
    // The time of the frame before (null: none yet); which way the finger was
    // asking the page to scroll then (-1 up, 1 down, 0 not), since when, and
    // when the page got going after its wait (null: it hasn't yet). Once going,
    // it keeps going, over slots or not.
    let last: number | null = null
    let edge = 0
    let since = 0
    let going: number | null = null

    const under = () => {
      const found = document.elementFromPoint(x, y)?.closest(`[${attribute}]`)?.getAttribute(attribute) ?? null
      if (found !== target) {
        target = found
        over(found)
      }
    }
    const place = () => {
      if (copy) copy.style.transform = `translate(${x - grabX}px, ${y - grabY}px) scale(1.03)`
    }
    const steer = () => {
      if (!heading) {
        if (Math.abs(y - furthest) > SLOP_PX) {
          heading = Math.sign(y - furthest)
          furthest = y
        }
      } else if ((y - furthest) * heading > 0) {
        furthest = y
      } else if (Math.abs(y - furthest) > TURN_PX) {
        heading = -heading
        furthest = y
      }
    }
    const scroll = (now: number) => {
      const near = edgeSpeed(y, top, window.innerHeight)
      const speed = Math.sign(near) === heading ? near : 0
      // Reaching an edge, leaving it or turning back starts it over: a wait,
      // then from standing.
      if (Math.sign(speed) !== edge) {
        edge = Math.sign(speed)
        since = now
        going = null
      }
      if (speed && going === null && now - since >= (target ? DWELL_OVER_TARGET_MS : DWELL_MS)) going = now
      const ms = last === null ? 16 : Math.min(LONGEST_FRAME_MS, Math.max(0, now - last))
      last = now
      const by = going === null ? 0 : speed * edgeRamp(now - going) * ms
      if (by) {
        window.scrollBy(0, by)
        under()
      }
      frame = requestAnimationFrame(scroll)
    }
    const pickUp = () => {
      lifted = true
      try {
        navigator.vibrate?.(10)
      } catch {
        // No buzz to be had.
      }
      // A copy under the finger, held where it was taken hold of; the thing
      // itself stays put, for the handlers to show as picked up.
      const box = el.getBoundingClientRect()
      grabX = x - box.left
      grabY = y - box.top
      copy = el.cloneNode(true) as HTMLElement
      copy.setAttribute('aria-hidden', 'true')
      copy.inert = true
      copy.removeAttribute('id')
      Object.assign(copy.style, {
        position: 'fixed', left: '0', top: '0', margin: '0', width: `${box.width}px`,
        zIndex: '1000', pointerEvents: 'none', opacity: '0.95',
        boxShadow: '0 10px 24px rgb(0 0 0 / 0.25)', willChange: 'transform',
      })
      place()
      document.body.append(copy)
      top = pinnedHeight()
      heading = 0
      furthest = y
      last = null
      edge = 0 // so reaching an edge starts with a wait
      lift()
      under()
      frame = requestAnimationFrame(scroll)
    }
    const finish = () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      copy?.remove()
      copy = null
      target = null
      const was = lifted
      pressing = lifted = false
      if (was) end()
    }

    const onStart = (e: TouchEvent) => {
      if (lifted) return // another finger, while one already carries it
      if (e.touches.length !== 1) return finish() // two fingers: a pinch
      const t = e.touches[0]
      pressing = true
      id = t.identifier
      startX = x = t.clientX
      startY = y = t.clientY
      clearTimeout(timer)
      timer = setTimeout(pickUp, HOLD_MS)
    }
    const onMove = (e: TouchEvent) => {
      const t = pressing ? ours(e.touches, id) : null
      if (!t) return
      x = t.clientX
      y = t.clientY
      if (!lifted) {
        // Moving before it was picked up: scrolling, so not a drag.
        if (Math.hypot(x - startX, y - startY) > SLOP_PX) {
          clearTimeout(timer)
          pressing = false
        }
        return
      }
      if (e.cancelable) e.preventDefault() // the page stays put under it
      steer()
      place()
      under()
    }
    const onEnd = (e: TouchEvent) => {
      const t = pressing ? ours(e.changedTouches, id) : null
      if (!t) return
      if (lifted) {
        // And no tap on what the finger first pressed.
        if (e.cancelable) e.preventDefault()
        x = t.clientX
        y = t.clientY
        under()
        drop(target)
      }
      finish()
    }
    // A long press would open the phone's own menu on Android.
    const onMenu = (e: Event) => {
      if (pressing) e.preventDefault()
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd, { passive: false })
    el.addEventListener('touchcancel', finish)
    el.addEventListener('contextmenu', onMenu)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', finish)
      el.removeEventListener('contextmenu', onMenu)
      finish()
    }
  }, [ref, attribute, enabled])
}
