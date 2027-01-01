'use client'
import { useState } from 'react'
import type { RecipeWithChildren } from '@/lib/db-types'
import type { HomeThing } from '@/lib/cook/match'
import { AddToListButton } from '@/components/add-to-list-button'
import { CookButton } from '@/components/cook-button'
import { FavouriteButton } from '@/components/favourite-button'
import { PlanRecipeButton } from '@/components/plan-recipe-button'
import { RecipeMenu } from '@/components/recipe-menu'
import { IngredientList, PartHeading, StepList } from '@/components/recipe-parts'
import { scaleIngredients } from '@/lib/scaling'
import { publicImageUrl } from '@/lib/image-url'
import { ServingsStepper } from '@/components/servings-stepper'
import { useT } from '@/components/i18n-provider'
import { GROWS } from '@/components/ui/button'
import { RecipePhoto } from '@/components/recipe-photo'
import { DIFFICULTY } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function RecipeDetail({ recipe, atHome }: {
  recipe: RecipeWithChildren
  // What there is at home of its ingredients, by their names.
  atHome?: Map<string, HomeThing[]>
}) {
  const t = useT()
  const [servings, setServings] = useState(recipe.servings)
  const img = publicImageUrl(recipe.image_path)
  const canCook = recipe.steps.length > 0
  const scaled = scaleIngredients(
    recipe.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, category: i.category })), recipe.servings, servings,
  )
  const total = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  const facts = [
    ...(total > 0 ? [t('detail.min', { n: total })] : []),
    ...(recipe.difficulty ? [t(DIFFICULTY[recipe.difficulty])] : []),
    ...(recipe.kind === 'other' ? [] : [t('kind.' + recipe.kind)]),
  ]
  const beside = canCook ? 'px-3.5' : 'flex-1'

  return (
    <article>
      {/* The photo shows whole, and low enough for the ingredients to be there
          without scrolling. Without one this is half a printed page of nothing,
          so it's kept off the sheet. */}
      <RecipePhoto
        src={img}
        alt={recipe.title}
        kind={recipe.kind}
        sizes="(max-width: 768px) 100vw, 768px"
        className={cn('mb-3.5 w-full rounded-2xl', img ? 'h-56 sm:h-80 print:h-40' : 'h-32 print:hidden')}
      />

      <div className="flex items-start gap-2">
        <h1 className="min-w-0 flex-1 self-center font-sans text-[1.625rem]/[2rem] font-bold wrap-anywhere">{recipe.title}</h1>
        <FavouriteButton recipe={recipe} className="border border-input hover:bg-muted print:hidden" />
        <RecipeMenu recipeId={recipe.id} />
      </div>
      {facts.length > 0 && <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">{facts.join(' · ')}</p>}
      {recipe.description && <p className="mt-1.5 text-base whitespace-pre-line text-muted-foreground">{recipe.description}</p>}

      {/* What a recipe is opened for. On a phone it stays at the foot of the
          screen, over the main pages (--action-bar, app/globals.css), unless the
          phone is on its side, with no height to spare. */}
      <div
        data-action-bar
        className="my-4 pinned:fixed pinned:inset-x-0 pinned:bottom-[calc(var(--foot)+var(--bottom-nav))] pinned:z-14 pinned:my-0 pinned:border-t pinned:bg-card pinned:px-4 pinned:py-2.5 print:hidden"
      >
        <div className="@container mx-auto max-w-3xl">
          <div className="flex gap-2.5">
            <PlanRecipeButton recipe={recipe} servings={servings} className={cn(GROWS, beside)} />
            {scaled.length > 0 && <AddToListButton recipeId={recipe.id} servings={servings} recipeRoomId={recipe.room_id} variant="outline" className={beside} label={t('detail.list')} />}
            {canCook && <CookButton recipeId={recipe.id} servings={servings} className={cn(GROWS, 'min-w-0 flex-1 px-2 text-center leading-tight font-semibold lg:max-w-56 @max-[10rem]:[&_svg]:hidden')} />}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-[40%_minmax(0,1fr)]">
        <section>
          <PartHeading aside={<div className="print:hidden"><ServingsStepper value={servings} onChange={setServings} /></div>}>
            {t('detail.ingredients')}
          </PartHeading>
          {/* The stepper is useless on paper, but the quantities below are scaled
              to it — so print the number it settled on instead. */}
          <p className="hidden text-sm print:block">
            {t('detail.servings')}: <span className="font-semibold">{servings}</span>
          </p>
          <IngredientList ingredients={scaled} atHome={atHome} />
        </section>
        {canCook && (
          <section>
            <PartHeading>{t('detail.method')}</PartHeading>
            <StepList steps={recipe.steps} />
          </section>
        )}
      </div>
    </article>
  )
}
