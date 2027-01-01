'use client'
import { useEffect, useEffectEvent, type RefObject } from 'react'
import { pinnedFoot, pinnedHeight } from '@/lib/pinned-height'

// Carrying something about the page to drop it somewhere, with the mouse or a
// finger: a copy of it goes along under the pointer, the thing itself staying
// put, for whoever uses this to show as picked up. Our own, rather than the
// browser's drag and drop, which doesn't start from a touch on a phone, and on
// a computer holds the page still under it: Chrome on Windows won't scroll it
// for the mouse's wheel meanwhile, and only creeps along at the window's edge.
//
// With the mouse, pressing on it and moving MOUSE_SLOP_PX picks it up; less is
// a click. The wheel scrolls the page meanwhile, as ever, and Esc puts it back.
//
// With a finger, a press held still for HOLD_MS picks it up (with a buzz,
// where the phone can). A finger that moves first is scrolling the page, and a
// quick tap is a tap: both are left to the browser. The page can only be kept
// from scrolling under the finger while nothing has started scrolling it (once
// iOS has, it ignores being asked to stop), so the press has to be held still:
// SLOP_PX of give, less than iOS's own before it starts to scroll. While one
// finger carries it, another can swipe the page along, as with an app held on
// a phone's home screen.
//
// A finger put on a page still gliding from a swipe, to stop it, is one the
// browser goes on to scroll the page with, whatever it's asked: the page went
// along with the finger, and what the finger carried stayed over the slot it
// came from. So the page is held (globals.css: data-carrying="held") while
// such a finger carries something, which leaves the browser nothing to scroll;
// and if the page goes along all the same, the finger isn't carrying, after
// all.
//
// Either way, near the top or the bottom of the screen the page scrolls by
// itself, and letting go drops it on whatever is under the pointer.
export const HOLD_MS = 350
export const SLOP_PX = 8
export const MOUSE_SLOP_PX = 4
// Near the top of the screen or its bottom (clear of what's pinned there), the
// page scrolls under the pointer, toward that edge. Near is within EDGE_SHARE
// of what's on screen, kept between EDGE_MIN_PX and EDGE_MAX_PX: easy to get a
// finger into, yet leaving the slots just inside it to be dropped on. The
// speed it heads for goes from SLOWEST_SHARE of FASTEST where the edge begins
// up to FASTEST at it and past it (over the header or a phone's bar of pages,
// or off the window), in px a millisecond, so it's as fast on a 120Hz screen as
// on a 60Hz one.
const EDGE_SHARE = 0.15
const EDGE_MIN_PX = 56
const EDGE_MAX_PX = 96
const FASTEST = 1.2
const SLOWEST_SHARE = 0.2
// It waits a moment first: DWELL_OVER_TARGET_MS over something it can be
// dropped on, as the pointer may have gone there to drop it (and takes a
// moment to see it light up), and finds the page still where it was; and
// DWELL_MS over anything else (the header, or off the screen), where it can
// only be wanting the page to scroll. Then it gets going from standing,
// gently, over RAMP_MS; then goes on speeding up the longer the pointer stays,
// to BOOST times as fast BOOST_MS later, for a day at the other end of the week.
export const DWELL_MS = 150
export const DWELL_OVER_TARGET_MS = 450
const RAMP_MS = 500
const BOOST = 2
const BOOST_MS = 1500
// It only scrolls toward an edge the pointer is heading for, so a meal picked
// up near the top and carried down doesn't set the page off upward; heading
// back by TURN_PX, more than a finger's wobble, has turned it round, and stops
// the page at once.
const TURN_PX = 16
// A page that scrolled less than this long before a finger came down on it was
// gliding: it tells of that every frame, or every few on a busy phone.
export const GLIDING_MS = 150
// The most time one frame moves it on by, after the phone stalls.
const LONGEST_FRAME_MS = 48
// A second finger's swipe let go of while still moving sends the page gliding
// on, at the speed the finger went over the last FLING_SAMPLE_MS of it (but no
// faster than FLING_MAX px a millisecond), slowing by FLING_DECAY a
// millisecond, till it's slower than FLING_STOP and stops.
export const FLING_SAMPLE_MS = 100
export const FLING_MAX = 2.5
export const FLING_DECAY = 0.997
export const FLING_STOP = 0.02

// The speed to head for, in px a millisecond (negative: up), with the pointer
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

// Where a finger was, and when.
export type Mark = { t: number; y: number }

// The speed a page swiped by a finger glides on at once it's let go, in px a
// millisecond (negative: up): the finger came down at `from`, has been at
// `trail` lately (oldest first), and let go at y, at time `at`.
export function flingSpeed(from: number, trail: readonly Mark[], y: number, at: number): number {
  if (Math.abs(y - from) <= SLOP_PX) return 0 // a tap, not a swipe
  // Where it was FLING_SAMPLE_MS ago, or since it came down; just where it is,
  // when it's been still longer than that.
  const then = trail.find((m) => at - m.t <= FLING_SAMPLE_MS) ?? { t: at, y }
  // A finger goes up to scroll the page down. And over a frame at least, so
  // that two moves close together don't make out a fling from nothing.
  const speed = (then.y - y) / Math.max(16, at - then.t)
  if (Math.abs(speed) < FLING_STOP) return 0
  return Math.max(-FLING_MAX, Math.min(FLING_MAX, speed))
}

export interface CarryHandlers {
  // Picked up.
  onLift(): void
  // What's under the pointer now: the `attribute` value of the nearest element
  // carrying it, or null over nothing that takes a drop.
  onOver(target: string | null): void
  // Let go, over that.
  onDrop(target: string | null): void
  // Dropped or not (put back with Esc, or the phone took the touch away, say):
  // the carry is over.
  onEnd(): void
}

// When the page last scrolled.
let scrolledAt = Number.NEGATIVE_INFINITY
const noteScroll = () => {
  scrolledAt = performance.now()
}

type TouchPoint = { identifier: number; clientX: number; clientY: number }
const ours = (list: TouchList | ArrayLike<TouchPoint>, id: number): TouchPoint | null => {
  for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]
  return null
}
const prevent = (e: Event) => e.preventDefault()

// The click the mouse's button makes, letting go of what it carried, isn't
// one, on the thing itself or on what it was let go over. It comes straight
// after, if at all.
function swallowClick() {
  const swallow = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
  }
  window.addEventListener('click', swallow, true)
  setTimeout(() => window.removeEventListener('click', swallow, true))
}

// Lets the element `ref` holds be carried about while `enabled`, onto the
// elements carrying `attribute`.
export function useCarry(
  ref: RefObject<HTMLElement | null>,
  attribute: string,
  enabled: boolean,
  handlers: CarryHandlers,
): void {
  const lift = useEffectEvent(() => handlers.onLift())
  const over = useEffectEvent((target: string | null) => handlers.onOver(target))
  const drop = useEffectEvent((target: string | null) => handlers.onDrop(target))
  const end = useEffectEvent(() => handlers.onEnd())

  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    // What's pressing on it, if anything: a finger, or the mouse's button.
    let pressing: 'touch' | 'mouse' | null = null
    let lifted = false
    // Put back with Esc while the mouse's button is still down: that press is
    // spent, picking nothing up again, and its letting go is no click.
    let spent = false
    // The finger (or mouse) pressing; where it pressed, where it is, and where
    // on the thing it took hold of it.
    let id = 0
    let startX = 0
    let startY = 0
    let x = 0
    let y = 0
    let grabX = 0
    let grabY = 0
    let top = 0
    let foot = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let frame = 0
    let copy: HTMLElement | null = null
    let target: string | null = null
    // Which way the pointer is heading since it picked the thing up (-1 up, 1
    // down, 0 not moved yet: the page stays put, even near an edge), and the
    // furthest it has gone that way.
    let heading = 0
    let furthest = 0
    // The time of the frame before (null: none yet); which way the pointer was
    // asking the page to scroll then (-1 up, 1 down, 0 not), since when, and
    // when the page got going after its wait (null: it hasn't yet). Once going,
    // it keeps going, over slots or not.
    let last: number | null = null
    let edge = 0
    let since = 0
    let going: number | null = null
    // When the finger pressed, and whether the browser would listen to being
    // asked not to scroll the page with it, which it tells at once. And where
    // the page was as the thing was picked up, until we scroll it ourselves.
    let pressedAt = 0
    let stoppable = true
    let pageAt: number | null = null
    // A second finger on the page, while one carries the thing: which, where it
    // came down, and where it's been lately (the last of which is where it is).
    // Once it's let go, the speed the page glides on at, in px a millisecond.
    let other: { id: number; from: number; trail: Mark[] } | null = null
    let fling = 0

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
    const scrollPage = (by: number) => {
      window.scrollBy(0, by)
      pageAt = null
      under()
    }
    const scroll = (now: number) => {
      // A second finger on the page holds it: it goes where that takes it, and
      // nowhere by itself.
      const near = other ? 0 : edgeSpeed(y, top, window.innerHeight - foot)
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
      const by = (going === null ? 0 : speed * edgeRamp(now - going) * ms) + fling * ms
      fling *= FLING_DECAY ** ms
      if (Math.abs(fling) < FLING_STOP) fling = 0
      if (by) scrollPage(by)
      frame = requestAnimationFrame(scroll)
    }

    // Esc puts it back.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (pressing === 'mouse') {
        spent = true
        putDown()
      } else {
        finish()
      }
    }
    // Another finger, while one carries the thing, swipes the page along;
    // nothing else of the page's own (zooming it, or tapping what's touched)
    // happens meanwhile.
    const onOtherDown = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
      if (other) return
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i]
        if (t.identifier === id) continue
        other = { id: t.identifier, from: t.clientY, trail: [{ t: e.timeStamp, y: t.clientY }] }
        fling = 0 // a finger put on the gliding page stops it
        return
      }
    }
    const onOtherMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
      const t = other && ours(e.changedTouches, other.id)
      if (!other || !t) return
      const by = other.trail[other.trail.length - 1].y - t.clientY
      other.trail.push({ t: e.timeStamp, y: t.clientY })
      while (e.timeStamp - other.trail[0].t > FLING_SAMPLE_MS) other.trail.shift()
      if (by) scrollPage(by)
    }
    const onOtherUp = (e: TouchEvent) => {
      const t = other && ours(e.changedTouches, other.id)
      if (!other || !t) return
      if (e.type === 'touchend') fling = flingSpeed(other.from, other.trail, t.clientY, e.timeStamp)
      other = null
    }

    const pickUp = () => {
      lifted = true
      if (pressing === 'touch') {
        try {
          navigator.vibrate?.(10)
        } catch {
          // No buzz to be had.
        }
      }
      // A copy under the pointer, held where it was taken hold of; the thing
      // itself stays put, for the handlers to show as picked up.
      const box = el.getBoundingClientRect()
      grabX = startX - box.left
      grabY = startY - box.top
      copy = el.cloneNode(true) as HTMLElement
      copy.setAttribute('aria-hidden', 'true')
      copy.inert = true
      copy.removeAttribute('id')
      Object.assign(copy.style, {
        position: 'fixed', left: '0', top: '0', margin: '0', width: `${box.width}px`, height: `${box.height}px`,
        zIndex: '1000', pointerEvents: 'none', opacity: '0.95',
        boxShadow: '0 10px 24px rgb(0 0 0 / 0.25)', willChange: 'transform',
      })
      place()
      document.body.append(copy)
      // A closed hand wherever the mouse takes it, and no text selected on the
      // way; and the page held, if it was gliding (globals.css).
      const gliding = pressing === 'touch' && (!stoppable || pressedAt - scrolledAt < GLIDING_MS)
      document.documentElement.setAttribute('data-carrying', gliding ? 'held' : '')
      pageAt = window.scrollY
      top = pinnedHeight()
      foot = pinnedFoot()
      heading = 0
      furthest = y
      last = null
      edge = 0 // so reaching an edge starts with a wait
      // The page scrolled under it some other way (by the mouse's wheel, say):
      // there may be something else under the pointer now.
      window.addEventListener('scroll', under, { passive: true })
      window.addEventListener('keydown', onKey)
      if (pressing === 'touch') {
        document.addEventListener('touchstart', onOtherDown, { passive: false })
        document.addEventListener('touchmove', onOtherMove, { passive: false })
        document.addEventListener('touchend', onOtherUp)
        document.addEventListener('touchcancel', onOtherUp)
        document.addEventListener('gesturestart', prevent) // Safari's pinch to zoom
      }
      lift()
      under()
      frame = requestAnimationFrame(scroll)
    }
    // The carry is over, dropped or not.
    const putDown = () => {
      if (!lifted) return
      lifted = false
      cancelAnimationFrame(frame)
      copy?.remove()
      copy = null
      target = null
      other = null
      fling = 0
      document.documentElement.removeAttribute('data-carrying')
      window.removeEventListener('scroll', under)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('touchstart', onOtherDown)
      document.removeEventListener('touchmove', onOtherMove)
      document.removeEventListener('touchend', onOtherUp)
      document.removeEventListener('touchcancel', onOtherUp)
      document.removeEventListener('gesturestart', prevent)
      end()
    }
    // And the press too.
    const finish = () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('blur', finish)
      pressing = null
      spent = false
      putDown()
    }

    const onPointerDown = (e: PointerEvent) => {
      // Fingers have their touches (below).
      if (e.pointerType !== 'mouse' || e.button !== 0 || pressing) return
      pressing = 'mouse'
      id = e.pointerId
      startX = x = e.clientX
      startY = y = e.clientY
      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
      window.addEventListener('pointercancel', onPointerCancel)
      window.addEventListener('blur', finish)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      // Let go of where we didn't hear of it (outside the window, say), over
      // nothing to drop it on.
      if (!(e.buttons & 1)) return finish()
      if (spent) return
      x = e.clientX
      y = e.clientY
      if (lifted) {
        steer()
        place()
        under()
      } else if (Math.hypot(x - startX, y - startY) > MOUSE_SLOP_PX) {
        pickUp()
      }
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const carried = lifted || spent
      if (lifted) {
        x = e.clientX
        y = e.clientY
        under()
        drop(target)
      }
      finish()
      if (carried) swallowClick()
    }
    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerId === id) finish()
    }

    const onStart = (e: TouchEvent) => {
      // Another finger, while one carries it; or the mouse has it.
      if (lifted || pressing === 'mouse') return
      if (e.touches.length !== 1) return finish() // two fingers: a pinch
      const t = e.touches[0]
      pressing = 'touch'
      id = t.identifier
      startX = x = t.clientX
      startY = y = t.clientY
      pressedAt = performance.now()
      stoppable = e.cancelable
      clearTimeout(timer)
      timer = setTimeout(pickUp, HOLD_MS)
    }
    const onMove = (e: TouchEvent) => {
      const t = pressing === 'touch' ? ours(e.touches, id) : null
      if (!t) return
      x = t.clientX
      y = t.clientY
      if (!lifted) {
        // Moving before it was picked up: scrolling, so not a drag.
        if (Math.hypot(x - startX, y - startY) > SLOP_PX) {
          clearTimeout(timer)
          pressing = null
        }
        return
      }
      if (e.cancelable) e.preventDefault() // the page stays put under it
      else if (pageAt !== null && Math.abs(window.scrollY - pageAt) > SLOP_PX) return finish() // or doesn't, held or not
      steer()
      place()
      under()
    }
    const onEnd = (e: TouchEvent) => {
      const t = pressing === 'touch' ? ours(e.changedTouches, id) : null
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
    const onCancel = () => {
      if (pressing === 'touch') finish()
    }
    // A long press would open the phone's own menu on Android; and a right
    // click mid-carry, the computer's.
    const onMenu = (e: Event) => {
      if (pressing) e.preventDefault()
    }

    // The same one for everything that can be carried, so added just once, and
    // left there: it's next to nothing.
    window.addEventListener('scroll', noteScroll, { passive: true })
    el.addEventListener('pointerdown', onPointerDown)
    // A link or a picture in it would start the browser's own drag instead.
    el.addEventListener('dragstart', prevent)
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd, { passive: false })
    el.addEventListener('touchcancel', onCancel)
    el.addEventListener('contextmenu', onMenu)
    return () => {
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('dragstart', prevent)
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onCancel)
      el.removeEventListener('contextmenu', onMenu)
      finish()
    }
  }, [ref, attribute, enabled])
}
