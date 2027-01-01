'use client'
import { useEffect } from 'react'

const SOON_MS = 400, NEAR_PX = 30, HELD_MS = 1000
const CONTROL = 'a, button, input, select, textarea, label, [role]'

interface Tap { at: number; x: number; y: number; on: EventTarget | null; astray?: boolean }

// Of a double tap, the second was meant for what the first was. By then something
// else may well be there: the pop-up has closed, the next page has come, or the
// next row has moved up. A button that's somewhere else's isn't pressed by it,
// then, nor by a third.
export function DoubleTaps() {
  useEffect(() => {
    let tap: Tap | undefined, last: Tap | undefined
    const onDown = (e: PointerEvent) => {
      const at = e.target instanceof Element ? e.target : null
      tap = { at: e.timeStamp, x: e.clientX, y: e.clientY, on: at?.closest(CONTROL) ?? at }
    }
    const onClick = (e: MouseEvent) => {
      if (!tap || e.detail === 0) return // a key's, or a script's
      if (tap !== last) { // or it's a label's, passed on to its box
        const again = last && tap.at - last.at < SOON_MS && Math.hypot(tap.x - last.x, tap.y - last.y) < NEAR_PX
        if (again && tap.on !== last!.on) Object.assign(tap, { on: last!.on, astray: true })
        last = tap
      }
      if (!tap.astray || e.timeStamp - tap.at > HELD_MS) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('click', onClick, true)
    }
  }, [])
  return null
}
