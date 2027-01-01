'use client'
import { useOptimistic } from 'react'
import { toast } from 'sonner'
import { setFavouriteAction } from '@/app/recipes/actions'
import { HeartIcon } from '@/components/icons'
import { useT } from '@/components/i18n-provider'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import type { LibraryRecipe } from '@/lib/db-types'
import { cn } from '@/lib/utils'

// A recipe's heart, on its photo: tapped, it's one of your favourites, and tapped
// again it isn't. `className` has what it's made of there: glass, or glass-light.
// `undo`: where only favourites are shown, one that's no longer any goes from the
// list, so there it can be put back.
export function FavouriteButton({ recipe, undo = false, className }: {
  recipe: Pick<LibraryRecipe, 'id' | 'title' | 'favourite'>
  undo?: boolean
  className?: string
}) {
  const t = useT()
  const [on, setOn] = useOptimistic(recipe.favourite)
  const [, start] = useRequest()

  const mark = (next: boolean) => start(async () => {
    setOn(next)
    const done = await attempt(() => setFavouriteAction(recipe.id, next), t('common.errorRetry'))
    if (done && !next && undo) {
      toast(t('fav.removed', { name: recipe.title }), { action: { label: t('common.undo'), onClick: () => mark(true) } })
    }
  })

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t('fav.mark', { name: recipe.title })}
      onClick={() => mark(!on)}
      className={cn('relative flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition after:absolute after:-inset-0.75 focus-visible:ring-3 focus-visible:ring-white active:scale-90 mouse:size-9', className)}
    >
      <HeartIcon className={cn('size-5', on && 'fill-heart')} />
    </button>
  )
}
