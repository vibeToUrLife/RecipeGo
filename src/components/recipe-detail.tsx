'use client'
import { useState } from 'react'
import { Gauge } from 'lucide-react'
import type { RecipeWithChildren } from '@/lib/db-types'
import type { HomeThing } from '@/lib/cook/match'
import { ActionBar } from '@/components/action-bar'
import { AddToListButton } from '@/components/add-to-list-button'
import { CookButton } from '@/components/cook-button'
import { FavouriteButton } from '@/components/favourite-button'
import { TimerIcon } from '@/components/icons'
import { PlanRecipeButton } from '@/components/plan-recipe-button'
import { RecipeMenu } from '@/components/recipe-menu'
import { IngredientList, PartHeading, StepList } from '@/components/recipe-parts'
import { scaleIngredients } from '@/lib/scaling'
import { publicImageUrl } from '@/lib/image-url'
import { ServingsStepper } from '@/components/servings-stepper'
import { useT } from '@/components/i18n-provider'
import { GROWS } from '@/components/ui/button'
import { KindIcon, RecipePhoto } from '@/components/recipe-photo'
import { DIFFICULTY } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const FACT = 'flex items-center gap-1.5'

// A recipe's own page. Its photo is right across a phone's screen from the very
// top, under the header (overPhoto, components/header-bar.tsx), with its name on it.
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
  const beside = canCook ? 'px-3.5' : 'flex-1'

  return (
    <article className="lg:mx-auto lg:max-w-3xl lg:px-4 lg:pt-6">
      <div className="photo-card bleed max-lg:-mt-15 lg:rounded-2xl print:mt-0">
        {/* Low enough for the ingredients to be there without scrolling. Without a
            photo it would be half a printed page of nothing, so it's not on paper. */}
        <RecipePhoto
          src={img}
          alt={recipe.title}
          kind={recipe.kind}
          fills
          art="size-20 -translate-y-6"
          sizes="(max-width: 1023px) 100vw, 736px"
          className={img ? 'min-h-80 supports-[height:1svh]:min-h-[min(25rem,50svh)] print:h-40 print:min-h-0' : 'min-h-64 print:hidden'}
        />
        <div className="on-photo px-clear [--fade:6rem]">
          <div className="mx-auto max-w-3xl px-4 pb-4 lg:px-5 print:px-0 print:pt-3">
            <div className="flex items-end gap-2.5">
              <h1 className="min-w-0 flex-1 self-center text-[1.75rem]/[2.125rem] tracking-[-0.02em] wrap-anywhere">{recipe.title}</h1>
              <FavouriteButton recipe={recipe} className="glass-light print:hidden" />
              <RecipeMenu recipeId={recipe.id} />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[0.9375rem] font-medium text-white/90 empty:hidden print:text-inherit">
              {total > 0 && <span className={FACT}><TimerIcon className="size-4.5" /> {t('detail.min', { n: total })}</span>}
              {recipe.difficulty && <span className={FACT}><Gauge aria-hidden className="size-4.5" /> {t(DIFFICULTY[recipe.difficulty])}</span>}
              {recipe.kind !== 'other' && <span className={FACT}><KindIcon kind={recipe.kind} className="size-4.5" /> {t('kind.' + recipe.kind)}</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 pt-3 pb-6 lg:px-0 print:px-0">
        {recipe.description && <p className="mt-1 text-base whitespace-pre-line text-muted-foreground">{recipe.description}</p>}

        <ActionBar>
          <PlanRecipeButton recipe={recipe} servings={servings} className={cn(GROWS, beside)} />
          {scaled.length > 0 && <AddToListButton recipeId={recipe.id} servings={servings} recipeRoomId={recipe.room_id} variant="secondary" className={beside} label={t('detail.list')} />}
          {canCook && <CookButton recipeId={recipe.id} servings={servings} className={cn(GROWS, 'min-w-0 flex-1 px-2 text-center leading-tight lg:max-w-56 @max-[10rem]:[&_svg]:hidden')} />}
        </ActionBar>

        {/* Side by side where the letters leave room for it. */}
        <div className="@container mt-2">
          <div className="grid grid-cols-1 gap-x-8 gap-y-6 @min-[38rem]:grid-cols-[40%_minmax(0,1fr)]">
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
        </div>
      </div>
    </article>
  )
}
