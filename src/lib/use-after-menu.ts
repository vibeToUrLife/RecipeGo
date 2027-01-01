'use client'
import { useRef } from 'react'

// What a menu's choice sets off once the menu has gone, and given the focus back
// to its button: printing the page, which it isn't to be on, or opening a pop-up,
// which it would take the focus from. For the menu's onOpenChangeComplete, and
// what to call with what's to be done.
export function useAfterMenu(): [onOpenChangeComplete: (open: boolean) => void, afterMenu: (run: () => void) => void] {
  const next = useRef<(() => void) | null>(null)
  return [
    (open) => {
      if (open || !next.current) return
      setTimeout(next.current)
      next.current = null
    },
    (run) => { next.current = run },
  ]
}
