'use client'
import { useEffect } from 'react'
import { reloadToRecover } from '@/lib/recover'

const BLANK_MS = 2000
const AGAIN_MS = 10_000

// Every page has a <main>, and so does what stands in for one while it loads,
// or when it fails. With none, there's nothing on the screen, and in an app
// opened from a phone's home screen nothing to press either. That's how Next.js
// leaves a page when a part of it, fetched ahead, doesn't come after all
// (lib/fetched-ahead.ts keeps that from happening to a tapped link). So one
// that stays blank is loaded again. A moment without is how one page passes
// them on to another.
export function NeverBlank() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = () => {
      if (!reloadToRecover()) timer = setTimeout(load, AGAIN_MS)
    }
    const look = () => {
      if (!document.querySelector('main')) timer ??= setTimeout(load, BLANK_MS)
      else if (timer) timer = void clearTimeout(timer)
    }
    const watch = new MutationObserver(look)
    watch.observe(document.body, { childList: true, subtree: true })
    return () => {
      watch.disconnect()
      clearTimeout(timer)
    }
  }, [])
  return null
}
