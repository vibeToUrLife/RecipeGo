'use client'
import Link from 'next/link'
import type { LibraryRecipe } from '@/lib/db-types'
import { FavouriteButton } from '@/components/favourite-button'
import { useT } from '@/components/i18n-provider'
import { RecipeThumb } from '@/components/recipe-photo'

// A recipe in a list of them: its photo, with its name on it.
// hint: a line under the details, e.g. which ingredient a search found it by.
// onlyFavourites: the list it's in shows nothing else. The name's link reaches over
// all of the card, and the heart lies on that, so a tap on it stays here.
export function RecipeCard({ recipe, hint, onlyFavourites }: { recipe: LibraryRecipe; hint?: string; onlyFavourites?: boolean }) {
  const t = useT()
  const total = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  return (
    <div className="photo-card rounded-xl transition duration-200 hover:-translate-y-1 hover:shadow-lg has-[a:active]:scale-98 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:has-[a:active]:scale-100">
      <RecipeThumb recipe={recipe} sizes="(max-width: 640px) 50vw, 33vw" art="size-14 -translate-y-7" className="min-h-54" />
      <div className="on-photo px-3 pb-3">
        <h2 className="line-clamp-3 text-[1.0625rem]/[1.375rem] wrap-anywhere">
          <Link href={`/recipes/${recipe.id}`} className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{recipe.title}</Link>
        </h2>
        <p className="mt-0.5 text-[0.8125rem] text-white/90">
          {total > 0 ? t('detail.min', { n: total }) : t('card.noTimeSet')} · {t('card.servingsCount', { n: recipe.servings })}
        </p>
        {hint && <p className="mt-0.5 truncate text-[0.8125rem] font-medium">{hint}</p>}
      </div>
      <FavouriteButton recipe={recipe} undo={onlyFavourites} className="glass absolute top-2 right-2 z-2" />
    </div>
  )
}
