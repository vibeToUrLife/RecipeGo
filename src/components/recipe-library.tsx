'use client'
import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import type { LibraryRecipe } from '@/lib/db-types'
import { RecipeCard } from '@/components/recipe-card'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useT } from '@/components/i18n-provider'
import { DiceIcon, SearchIcon } from '@/components/icons'
import { matches, NO_FILTER, searched } from '@/lib/recipe/filter'
import { keepLook, lastLook } from '@/lib/recipe/last-look'
import { pinnedHeight } from '@/lib/pinned-height'
import { useScrollKept } from '@/lib/use-scroll-kept'

// What's pinned above changes height only when the window does (the pill row
// goes into the header from lg up). On the server, a phone's header: 61px.
const onResize = (changed: () => void) => {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}

// Your own recipes, or a room's.
export function RecipeLibrary({ recipes, roomId = null }: { recipes: LibraryRecipe[]; roomId?: string | null }) {
  const t = useT()
  const [look, setLook] = useState(() => lastLook(roomId))
  // Kept as it changes, and once more on leaving, so the time it's kept for
  // runs from then.
  useEffect(() => {
    keepLook(roomId, look)
    return () => keepLook(roomId, look)
  }, [roomId, look])
  useScrollKept()
  const { q, filter } = look
  const found = recipes.flatMap((recipe) => {
    const hit = matches(recipe, filter) && searched(recipe, q)
    return hit ? [{ recipe, via: hit.via }] : []
  })
  // Whether the search finds any at all: then it's what's chosen that hides them.
  const any = found.length > 0 || recipes.some((recipe) => searched(recipe, q))
  const top = useSyncExternalStore(onResize, pinnedHeight, () => 61)
  const addHref = roomId ? `/recipes/new?room=${roomId}` : '/recipes/new'

  if (recipes.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center">
        <p className="text-lg">{t('home.noRecipes')}</p>
        <p className="mb-4 text-sm text-muted-foreground">{t('home.noRecipesHint')}</p>
        <Button asChild><Link href={addHref}>＋ {t('home.addRecipe')}</Link></Button>
      </div>
    )
  }

  return (
    <>
      {/* The search and its two buttons, kept to one line, stay pinned under the
          header (and a room's pill row) while you scroll down the recipes, on
          the page's colour so cards slide beneath unseen. -mt-2 cancels the
          padding it needs once pinned, so at rest nothing moves. */}
      <div
        style={{ top }}
        className="sticky z-10 -mx-4 -mt-2 mb-2 flex items-center justify-between gap-2 bg-background/80 px-4 py-2 backdrop-blur"
      >
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder={t('home.searchPlaceholder')} value={q} onChange={(e) => setLook({ ...look, q: e.target.value })} className={q ? 'px-8' : 'pl-8'} />
          {q && (
            <button
              type="button"
              aria-label={t('common.clear')}
              onClick={() => setLook({ ...look, q: '' })}
              className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          {/* On a phone just the die, so the search beside it has room; the
              words are still there for a screen reader. */}
          <Button asChild variant="outline"><Link href={roomId ? `/rooms/${roomId}/spin` : '/spin'}><DiceIcon /><span className="max-sm:sr-only">{t('spin.button')}</span></Link></Button>
          <Button asChild><Link href={addHref}>{t('lib.addRecipe')}</Link></Button>
        </div>
      </div>
      <RecipeFilterChips recipes={recipes} filter={filter} onChange={(filter) => setLook({ ...look, filter })} heart className="mb-4" />
      {found.length === 0 ? (
        <div className="space-y-3 py-6 text-center text-sm text-muted-foreground">
          <p>
            {!any ? t('home.noMatch', { q }) : filter.favourite && !recipes.some((recipe) => recipe.favourite) ? t('fav.none') : t('filter.none')}
          </p>
          <Button variant="outline" size="sm" onClick={() => setLook({ q: any ? q : '', filter: NO_FILTER })}>{t('filter.all')}</Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {found.map(({ recipe, via }) => (
            <RecipeCard key={recipe.id} recipe={recipe} hint={via && t('home.usesIngredient', { name: via })} onlyFavourites={filter.favourite} />
          ))}
        </div>
      )}
    </>
  )
}
