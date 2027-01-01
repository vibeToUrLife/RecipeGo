'use client'
import { useEffect, useSyncExternalStore } from 'react'

// More of the screen than a browser's own bars take as they come and go, and
// less than any phone's keyboard does.
const KEYBOARD_PX = 120

// The most of the page that has shown at this width, in px, zoomed in or not.
let width = 0
let most = 0

// Whether a phone's keyboard is up: a box that's typed in has the focus, and a
// good deal less of the page shows than has done. It takes both, as the
// keyboard can be put away on Android with the box still in focus. What shows is
// compared with what did, not with the window: in an app on an iPhone's home
// screen that can shrink along with it.
function keyboardUp(): boolean {
  const seen = window.visualViewport
  if (!seen) return false
  const wide = Math.round(seen.width * seen.scale)
  const high = seen.height * seen.scale
  most = wide === width ? Math.max(most, high) : high
  width = wide
  const box = document.activeElement
  const typing = !!box?.matches('textarea, input:not([type=checkbox], [type=radio], [type=file], [type=button], [type=submit])')
  return typing && most - high > KEYBOARD_PX
}

function onChange(changed: () => void) {
  const seen = window.visualViewport
  // A tap on a button takes the focus from the box before it presses the button:
  // what comes back to the foot of the screen can't come under the finger first.
  const afterTap = () => { setTimeout(changed) }
  seen?.addEventListener('resize', changed)
  document.addEventListener('focusin', changed)
  document.addEventListener('focusout', afterTap)
  return () => {
    seen?.removeEventListener('resize', changed)
    document.removeEventListener('focusin', changed)
    document.removeEventListener('focusout', afterTap)
  }
}

// Once the keyboard has gone, iOS 26 can leave what's pinned to the foot of the
// screen up where that was, taking the page to be shown further down than it is
// (https://bugs.webkit.org/show_bug.cgi?id=297779). Scrolling makes it look
// again: a pixel, and back, from wherever the page is by then, as another may
// have been opened. Where nothing is wrong, nothing is done; nor when it's up
// again, for another box, which the browser is bringing into view itself.
const LOOK_AGAIN_MS = [50, 400] // as it goes, and once it has gone
function settle() {
  const seen = window.visualViewport
  if (!seen || seen.scale > 1.01 || (seen.offsetTop < 1 && seen.height > window.innerHeight - 1) || keyboardUp()) return
  const by = window.scrollY > 0 ? -1 : 1
  window.scrollBy(0, by)
  requestAnimationFrame(() => window.scrollBy(0, -by))
}

export function useKeyboardUp(): boolean {
  const up = useSyncExternalStore(onChange, keyboardUp, () => false)
  useEffect(() => {
    if (!up) return
    return () => LOOK_AGAIN_MS.forEach((ms) => setTimeout(settle, ms))
  }, [up])
  return up
}
