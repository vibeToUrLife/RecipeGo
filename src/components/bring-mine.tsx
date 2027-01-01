'use client'
import { useState, useSyncExternalStore } from 'react'
import { copyMyPantryAction } from '@/app/cook/actions'
import { Button, GROWS } from '@/components/ui/button'
import { useLocale, useT } from '@/components/i18n-provider'
import type { Answer } from '@/lib/attempt'
import { byName } from '@/lib/by-name'
import type { HomeRow } from '@/lib/cook/match'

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
export function BringMine({ roomId, mine, save }: {
  roomId: string
  // What's on it that the room doesn't have.
  mine: HomeRow[]
  save: (changes: [key: string, row: HomeRow][], run: () => Promise<Answer>, failed: () => void) => void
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

  const names = mine.map((row) => row.short).sort(byName(locale))
  return (
    <div className="space-y-2 rounded-lg bg-secondary px-3 py-2.5 text-sm">
      <p className="wrap-anywhere">
        {t('cook.bringMine', { n: mine.length, names: names.slice(0, 8).join(t('common.comma')) + (names.length > 8 ? '…' : '') })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          className={GROWS}
          onClick={() => {
            settle(true)
            save(mine.map((row) => [row.name, row]), () => copyMyPantryAction(roomId), () => settle(false))
          }}
        >
          {t('cook.bringMineYes')}
        </Button>
        <Button type="button" size="sm" variant="secondary" className={GROWS} onClick={() => settle(true)}>{t('cook.bringMineNo')}</Button>
      </div>
    </div>
  )
}
