'use client'
import { useEffect } from 'react'
import { forgetDishes } from '@/lib/dishes'
import { forgetOfflineLists } from '@/lib/offline-list'
import { dropPush } from '@/lib/push-client'

// What this phone held for the account that was signed in goes: the shopping
// lists it kept for opening offline, the photos on the welcome animation's table,
// and its notifications.
export function forgetLastAccount(): Promise<void> {
  forgetOfflineLists()
  forgetDishes()
  return dropPush().catch(() => {})
}

// On the login page no one's signed in (signing out lands here too).
export function SignedOutCleanup() {
  useEffect(() => {
    forgetLastAccount()
  }, [])
  return null
}
