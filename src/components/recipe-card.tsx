'use client'
import Link from 'next/link'
import Image from 'next/image'
import type { LibraryRecipe } from '@/lib/db-types'
import { publicImageUrl } from '@/lib/image-url'
import { Card } from '@/components/ui/card'
import { FavouriteButton } from '@/components/favourite-button'
import { useT } from '@/components/i18n-provider'
import { PlateArt } from '@/components/icons'

// hint: a line under the details, e.g. which ingredient a search found it by.
// onlyFavourites: the list it's in shows nothing else. The heart is over the
// link, not in it, so a tap on it stays here.
export function RecipeCard({ recipe, hint, onlyFavourites }: { recipe: LibraryRecipe; hint?: string; onlyFavourites?: boolean }) {
  const t = useT()
  const img = publicImageUrl(recipe.image_path)
  const total = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  return (
    <div className="group relative transition hover:-translate-y-1">
      <Link href={`/recipes/${recipe.id}`} className="block">
        <Card className="overflow-hidden p-0 transition group-hover:shadow-lg">
          <div className="relative flex h-40 items-center justify-center bg-gradient-to-br from-accent/40 to-primary/30">
            {img ? (
              <Image src={img} alt={recipe.title} fill className="object-cover" sizes="(max-width:768px) 100vw, 33vw" />
            ) : (
              <PlateArt className="size-16" />
            )}
          </div>
          <div className="p-3">
            <h2 className="font-serif text-lg leading-tight text-primary">{recipe.title}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {total > 0 ? t('detail.min', { n: total }) : t('card.noTimeSet')} · {t('card.servingsCount', { n: recipe.servings })}
            </p>
            {hint && <p className="mt-1 truncate text-xs text-primary">{hint}</p>}
          </div>
        </Card>
      </Link>
      <FavouriteButton recipe={recipe} undo={onlyFavourites} className="absolute top-2 right-2 bg-background/85 shadow-sm hover:bg-background" />
    </div>
  )
}
