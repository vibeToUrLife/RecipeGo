import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from 'react'

// How long nothing must have been touched, typed or scrolled for.
const REST_MS = 1200

// Which of a list's items stand at its bottom, out of the way of the rest: the
// ticked ones, the last ticked first. Not straight away: a ticked one that left
// its place at once would put the next one under the finger. So they go down,
// and back up once unticked, when nobody has done anything for a moment; but
// never while something's being typed in the list, or the keyboard is in it, or a
// menu of one of them is open, which would go along with it.
//
// Each thing in `list` that has a data-place says by it which one it is: those
// still there afterwards glide to where they come to stand, and one at the
// bottom that's new there fades in.
export function useSunk(ticked: string[], list: RefObject<HTMLElement | null>): string[] {
  const [sunk, setSunk] = useState(ticked)
  const settled = ticked.length === sunk.length && ticked.every((id) => sunk.includes(id))
  const touched = useRef(-REST_MS)
  // Where each stood on the screen, and which were at the bottom, just before.
  const before = useRef<{ tops: Map<string, number>; sunk: string[] } | null>(null)

  useEffect(() => {
    const touch = () => { touched.current = performance.now() }
    const events = ['pointerdown', 'pointerup', 'keydown', 'scroll']
    for (const event of events) window.addEventListener(event, touch, { capture: true, passive: true })
    return () => {
      for (const event of events) window.removeEventListener(event, touch, { capture: true })
    }
  }, [])

  const move = useEffectEvent(() => {
    before.current = { tops: new Map(placesIn(list.current).map(([place, el]) => [place, el.getBoundingClientRect().top])), sunk }
    setSunk([...ticked.filter((id) => !sunk.includes(id)), ...sunk.filter((id) => ticked.includes(id))])
  })
  useEffect(() => {
    if (settled) return
    let timer: ReturnType<typeof setTimeout>
    const look = () => {
      const busy = list.current?.querySelector(':focus-visible, [aria-expanded="true"]')
      const wait = busy ? REST_MS : touched.current + REST_MS - performance.now()
      if (wait > 0) timer = setTimeout(look, wait)
      else move()
    }
    timer = setTimeout(look)
    return () => clearTimeout(timer)
  }, [settled, list])

  useLayoutEffect(() => {
    const was = before.current
    before.current = null
    if (!was) return
    const moved = (place: string) => was.sunk.includes(place) !== sunk.includes(place)
    const places = placesIn(list.current)
    // What's read stays where it is on the screen, though what's above it has
    // gone: not every browser sees to that, and the list tells them all not to.
    const read = places.find(([place]) => !moved(place) && (was.tops.get(place) ?? -1) >= 0)
    const shifted = read ? read[1].getBoundingClientRect().top - was.tops.get(read[0])! : 0
    if (shifted) window.scrollBy(0, shifted)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    for (const [place, el] of places) {
      const top = was.tops.get(place)
      const by = top === undefined ? 0 : top - el.getBoundingClientRect().top
      if (moved(place)) el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' })
      else if (Math.abs(by) > 1) el.animate?.([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' })
    }
  }, [sunk, list])

  return sunk
}

function placesIn(list: HTMLElement | null): [place: string, el: HTMLElement][] {
  return [...(list?.querySelectorAll<HTMLElement>('[data-place]') ?? [])].map((el) => [el.dataset.place!, el])
}
