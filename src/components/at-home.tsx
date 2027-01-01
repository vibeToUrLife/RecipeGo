'use client'
import { House } from 'lucide-react'
import { useT } from '@/components/i18n-provider'
import type { HomeThing } from '@/lib/cook/match'

// What there is at home of something on a list or in a recipe, in a few words:
// how much, where that's noted, and what it is, where that isn't said already.
export function useAtHomeText(): (things: HomeThing[]) => string {
  const t = useT()
  return (things) => {
    const what = things.length === 1 && things[0].said
      ? things[0].amount
      : things.map(({ name, amount }) => `${name} ${amount}`.trim()).join(t('common.comma'))
    return what ? t('shop.atHomeAmount', { amount: what }) : t('shop.atHome')
  }
}

// Beside an ingredient of a recipe, when it's at home.
export function AtHome({ name, atHome }: { name: string; atHome?: Map<string, HomeThing[]> }) {
  const says = useAtHomeText()
  const things = atHome?.get(name)
  if (!things) return null
  return (
    <span className="flex max-w-full items-center gap-1 rounded-3xl bg-secondary px-2 py-0.5 text-xs font-medium wrap-anywhere text-muted-foreground print:hidden">
      <House className="size-3 shrink-0" /> {says(things)}
    </span>
  )
}
