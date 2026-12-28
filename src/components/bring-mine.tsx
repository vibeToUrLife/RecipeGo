'use client'
import { useState, useSyncExternalStore } from 'react'
import { copyMyPantryAction } from '@/app/cook/actions'
import { Button } from '@/components/ui/button'
import { useLocale, useT } from '@/components/i18n-provider'
import type { Answer } from '@/lib/attempt'
import { normalizeIng, type AtHome } from '@/lib/cook/match'

// Once answered, a room doesn't ask again on this phone.
const KEY = 'recipego:brought-mine:'

function remember(roomId: string, answered: boolean) {
  try {
    if (answered) localStorage.setItem(KEY + roomId, '1')
    else localStorage.removeItem(KEY + roomId)
  } catch {
    // Storage blocked: it asks again next time.
  }
}

function remembered(roomId: string): boolean {
  try {
    return localStorage.getItem(KEY + roomId) !== null
  } catch {
    return false
  }
}

// Offers to put what's on your own list in with what the room shares. Everyone in
// the room sees it then, so that's for each of them to say.
export function BringMine({ roomId, mine, displayOf, save }: {
  roomId: string
  // What's on it that the room doesn't have.
  mine: AtHome[]
  displayOf: (key: string) => string
  save: (changes: [key: string, amount: string][], run: () => Promise<Answer>, failed: () => void) => void
}) {
  const t = useT()
  const locale = useLocale()
  const [answered, setAnswered] = useState(false)
  const before = useSyncExternalStore(() => () => {}, () => remembered(roomId), () => true)
  if (answered || before || mine.length === 0) return null

  function settle(done: boolean) {
    setAnswered(done)
    remember(roomId, done)
  }

  const names = mine.map((i) => displayOf(normalizeIng(i.name))).sort((a, b) => a.localeCompare(b, locale))
  return (
    <div className="space-y-2 rounded-lg bg-muted px-3 py-2.5 text-sm">
      <p className="wrap-anywhere">
        {t('cook.bringMine', { n: mine.length, names: names.slice(0, 8).join(t('common.comma')) + (names.length > 8 ? '…' : '') })}
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => {
            settle(true)
            save(mine.map((i) => [normalizeIng(i.name), i.amount ?? '']), () => copyMyPantryAction(roomId), () => settle(false))
          }}
        >
          {t('cook.bringMineYes')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => settle(true)}>{t('cook.bringMineNo')}</Button>
      </div>
    </div>
  )
}
