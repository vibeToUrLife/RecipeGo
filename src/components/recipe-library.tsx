'use client'
import { useRef, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Plus, X } from 'lucide-react'
import type { LibraryRecipe } from '@/lib/db-types'
import { AddSamplesButton } from '@/components/add-samples-button'
import { RecipeCard } from '@/components/recipe-card'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useT } from '@/components/i18n-provider'
import { DiceIcon, SearchIcon } from '@/components/icons'
import { useKeepDishes } from '@/lib/dishes'
import { matches, NO_FILTER, searched } from '@/lib/recipe/filter'
import { useKeptLook } from '@/lib/kept-look'
import { looks } from '@/lib/recipe/last-look'
import { pinnedHeight } from '@/lib/pinned-height'
import { useScrollKept } from '@/lib/use-scroll-kept'
import { cn } from '@/lib/utils'

// The header above changes height only when the window does: from lg up it holds
// other things. On the server, a phone's: 60px.
const onResize = (changed: () => void) => {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}

// Your own recipes, or a room's.
export function RecipeLibrary({ recipes, roomId = null }: { recipes: LibraryRecipe[]; roomId?: string | null }) {
  const t = useT()
  const [look, setLook] = useKeptLook(looks, roomId)
  useScrollKept()
  const list = useRef<HTMLDivElement>(null)
  useKeepDishes(list, recipes)
  const { q, filter } = look
  const found = recipes.flatMap((recipe) => {
    const hit = matches(recipe, filter) && searched(recipe, q)
    return hit ? [{ recipe, via: hit.via }] : []
  })
  // Whether the search finds any at all: then it's what's chosen that hides them.
  const any = found.length > 0 || recipes.some((recipe) => searched(recipe, q))
  const top = useSyncExternalStore(onResize, pinnedHeight, () => 60)
  const addHref = roomId ? `/recipes/new?room=${roomId}` : '/recipes/new'

  if (recipes.length === 0) {
    return (
      <div className="rounded-2xl bg-card px-5 py-10 text-center">
        <p className="text-lg font-semibold">{t('home.noRecipes')}</p>
        <p className="mt-1 mb-5 text-[0.9375rem] text-muted-foreground">{t('home.noRecipesHint')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild><Link href={addHref}><Plus /> {t('home.addRecipe')}</Link></Button>
          {!roomId && <AddSamplesButton />}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* The search and its two buttons, kept to one line, stay pinned under the
          header while you scroll down the recipes, on the page's colour so cards
          slide beneath unseen. -mt-2 cancels the padding it needs once pinned,
          so at rest nothing moves. */}
      <div
        style={{ top }}
        className="@container sticky z-10 -mx-4 -mt-2 mb-2 bg-background/88 px-4 py-2 backdrop-blur-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground mouse:left-3 mouse:size-4" />
            <Input
              placeholder={t('home.searchPlaceholder')}
              value={q}
              onChange={(e) => setLook({ ...look, q: e.target.value })}
              className={cn('pl-10 mouse:pl-9', q && 'pr-11 mouse:pr-8')}
            />
            {q && (
              <button
                type="button"
                aria-label={t('common.clear')}
                onClick={() => setLook({ ...look, q: '' })}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground mouse:w-8"
              >
                <X className="size-5 mouse:size-4" />
              </button>
            )}
          </div>
          {/* On a phone just the die, and with least room just a ＋, so the
              search beside them has some. The words are still there for a screen
              reader. */}
          <div className="flex shrink-0 gap-2">
            <Button asChild variant="secondary" className="max-sm:w-11 max-sm:px-0">
              <Link href={roomId ? `/rooms/${roomId}/spin` : '/spin'}><DiceIcon /><span className="max-sm:sr-only">{t('draw.button')}</span></Link>
            </Button>
            <Button asChild className="@max-[20rem]:w-11 @max-[20rem]:px-0">
              <Link href={addHref}><Plus /><span className="@max-[20rem]:sr-only">{t('lib.addRecipe')}</span></Link>
            </Button>
          </div>
        </div>
      </div>
      <RecipeFilterChips recipes={recipes} filter={filter} onChange={(filter) => setLook({ ...look, filter })} heart className="mb-4" />
      {found.length === 0 ? (
        <div className="space-y-3 py-6 text-center text-sm text-muted-foreground">
          <p>
            {!any ? t('home.noMatch', { q }) : filter.favourite && !recipes.some((recipe) => recipe.favourite) ? t('fav.none') : t('filter.none')}
          </p>
          <Button variant="secondary" size="sm" onClick={() => setLook({ q: any ? q : '', filter: NO_FILTER })}>{t('filter.all')}</Button>
        </div>
      ) : (
        <div ref={list} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
          {found.map(({ recipe, via }) => (
            <RecipeCard key={recipe.id} recipe={recipe} hint={via && t('home.usesIngredient', { name: via })} onlyFavourites={filter.favourite} />
          ))}
        </div>
      )}
    </>
  )
}
