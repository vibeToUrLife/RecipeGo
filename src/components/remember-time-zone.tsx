'use client'
import { useEffect } from 'react'

// Tells the server which time zone this phone is on, for it to know what day it
// is there (lib/today.ts).
export function RememberTimeZone() {
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (zone) document.cookie = `time_zone=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`
  }, [])
  return null
}
