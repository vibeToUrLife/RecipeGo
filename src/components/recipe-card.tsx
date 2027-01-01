'use client'
import Link from 'next/link'
import type { LibraryRecipe } from '@/lib/db-types'
import { Card } from '@/components/ui/card'
import { FavouriteButton } from '@/components/favourite-button'
import { useT } from '@/components/i18n-provider'
import { RecipeThumb } from '@/components/recipe-photo'

// hint: a line under the details, e.g. which ingredient a search found it by.
// onlyFavourites: the list it's in shows nothing else. The heart is over the
// link, not in it, so a tap on it stays here.
export function RecipeCard({ recipe, hint, onlyFavourites }: { recipe: LibraryRecipe; hint?: string; onlyFavourites?: boolean }) {
  const t = useT()
  const total = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  return (
    <div className="group relative transition hover:-translate-y-1">
      <Link href={`/recipes/${recipe.id}`} className="block">
        <Card className="gap-0 p-0 transition group-hover:shadow-lg">
          <RecipeThumb recipe={recipe} sizes="(max-width: 640px) 50vw, 33vw" art="size-14" className="h-40" />
          <div className="p-3">
            <h2 className="font-serif text-lg leading-tight wrap-anywhere text-primary">{recipe.title}</h2>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">
              {total > 0 ? t('detail.min', { n: total }) : t('card.noTimeSet')} · {t('card.servingsCount', { n: recipe.servings })}
            </p>
            {hint && <p className="mt-1 truncate text-[0.8125rem] text-primary">{hint}</p>}
          </div>
        </Card>
      </Link>
      <FavouriteButton recipe={recipe} undo={onlyFavourites} className="absolute top-2 right-2 bg-background/85 shadow-sm hover:bg-background" />
    </div>
  )
}
