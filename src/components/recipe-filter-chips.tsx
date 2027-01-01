'use client'
import { useEffect, useRef } from 'react'
import { Chip } from '@/components/chip'
import { HeartIcon, TimerIcon } from '@/components/icons'
import { useT } from '@/components/i18n-provider'
import { CATEGORIES } from '@/lib/recipe/category'
import { isQuick, kindsAmong, QUICK_MINUTES, type RecipeFilter } from '@/lib/recipe/filter'
import type { LibraryRecipe } from '@/lib/db-types'

// What narrows a list of recipes down: your favourites, the quick ones, and one
// kind of dish at a time (tapped again, all of them). Only what these recipes
// have is offered, and what's chosen already, so it can be taken off again.
//
// On a phone they keep to one line that scrolls sideways, right up to the edge
// of the screen or the dialog, and opens with what's chosen in view.
export function RecipeFilterChips({ recipes, filter, onChange, labelledBy, heart = false, disabled, className }: {
  recipes: LibraryRecipe[]
  filter: RecipeFilter
  onChange: (filter: RecipeFilter) => void
  // What names them, where something on the page does.
  labelledBy?: string
  // Offer the favourites before there are any.
  heart?: boolean
  disabled?: boolean
  className?: string
}) {
  const t = useT()
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const chosen = row.current?.querySelector<HTMLElement>('[data-kind] > [aria-pressed="true"]')
    if (chosen) row.current!.scrollLeft = chosen.offsetLeft - (row.current!.clientWidth - chosen.offsetWidth) / 2
  }, [])

  const { favourite, quick, category } = filter
  const among = kindsAmong(recipes)
  const kinds = CATEGORIES.filter((kind) => among.includes(kind) || kind === category)
  const favourites = heart || favourite || recipes.some((recipe) => recipe.favourite)
  const quicks = quick || recipes.some(isQuick)
  if (!favourites && !quicks && !kinds.length) return null

  return (
    <div className={className}>
      <div
        ref={row}
        role="group"
        aria-label={labelledBy ? undefined : t('filter.label')}
        aria-labelledby={labelledBy}
        className="relative -mx-4 -my-0.5 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {favourites && (
          <Chip on={favourite} disabled={disabled} onClick={() => onChange({ ...filter, favourite: !favourite })}>
            <HeartIcon fill={favourite ? 'currentColor' : 'none'} /> {t('filter.favourites')}
          </Chip>
        )}
        {quicks && (
          <Chip on={quick} disabled={disabled} onClick={() => onChange({ ...filter, quick: !quick })}>
            <TimerIcon /> {t('filter.quick')}
          </Chip>
        )}
        <div data-kind className="contents">
          {kinds.map((kind) => (
            <Chip key={kind} on={kind === category} disabled={disabled} onClick={() => onChange({ ...filter, category: kind === category ? null : kind })}>
              {t('kind.' + kind)}
            </Chip>
          ))}
        </div>
      </div>
      {quick && <p className="mt-2 text-xs text-muted-foreground">{t('filter.quickHint', { n: QUICK_MINUTES })}</p>}
    </div>
  )
}
