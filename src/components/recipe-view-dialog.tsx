'use client'
import { useEffect, useState } from 'react'
import { CalendarCog, Check, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button, GROWS } from '@/components/ui/button'
import { ServingsStepper } from '@/components/servings-stepper'
import { AddToListButton } from '@/components/add-to-list-button'
import { CookButton } from '@/components/cook-button'
import { IngredientList, PartHeading, StepList } from '@/components/recipe-parts'
import { scaleIngredients } from '@/lib/scaling'
import { publicImageUrl } from '@/lib/image-url'
import { getPlannedRecipe, type PlannedRecipe } from '@/lib/plan/planned-recipe'
import { dayName, fromISODate } from '@/lib/plan/week'
import type { MealPlanEntryView } from '@/lib/db-types'
import { useLocale, useT } from '@/components/i18n-provider'
import { NoteIcon } from '@/components/icons'
import { RecipePhoto } from '@/components/recipe-photo'
import { DIFFICULTY } from '@/lib/i18n'
import { cn } from '@/lib/utils'

// A planned meal, opened from the plan: its recipe to read without leaving that,
// for as many people as it's planned for, and all that's done with the meal. It
// gets its ✓ here, is cooked from here, changed (onEdit) or taken off. Those are
// there at once; the recipe is fetched as it opens, as the plan only has its
// title. With its recipe gone there's the rest. The parent mounts this only while
// it's open, so that each time starts fresh.
export function RecipeViewDialog({ meal, onToggleEaten, onEdit, onAddAnother, onRemove, onClose }: {
  // As it is on the plan now, whoever changes it.
  meal: MealPlanEntryView
  onToggleEaten: () => void
  onEdit: () => void
  // Another dish for the same meal.
  onAddAnother: () => void
  onRemove: () => void
  onClose: () => void
}) {
  const t = useT()
  const locale = useLocale()
  const [recipe, setRecipe] = useState<PlannedRecipe | null>(null)
  const [there] = useState(meal.recipe_title !== null)
  const [loading, setLoading] = useState(there)
  const [servings, setServings] = useState(meal.servings)
  const recipeId = meal.recipe_id
  const eaten = !!meal.eaten_at

  useEffect(() => {
    if (!there) return
    let active = true
    getPlannedRecipe(recipeId)
      .then((r) => { if (active) setRecipe(r) })
      .catch(() => { if (active) toast.error(t('plan.recipeLoadFailed')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [there, recipeId, t])

  const scaled = recipe
    ? scaleIngredients(recipe.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, category: i.category })), recipe.servings, servings)
    : []
  const total = recipe ? (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0) : 0
  const facts = recipe ? [...(total > 0 ? [t('detail.min', { n: total })] : []), ...(recipe.difficulty ? [t(DIFFICULTY[recipe.difficulty])] : [])] : []
  const img = recipe ? publicImageUrl(recipe.image_path) : null

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      {/* On a phone it takes its height from the start, rather than grow under
          the thumb as the recipe comes. */}
      <DialogContent sheet className={cn('flex max-h-[85vh] flex-col gap-3 overflow-y-auto pb-0 max-sm:max-h-none max-sm:pb-0 sm:max-w-lg', there && 'max-sm:h-[88dvh]')}>
        <DialogHeader className="gap-1">
          <DialogTitle className="text-xl leading-tight wrap-anywhere">{recipe?.title ?? meal.recipe_title ?? t('plan.recipeMissing')}</DialogTitle>
          <DialogDescription className="text-[0.9375rem]">
            {dayName(fromISODate(meal.plan_date), locale)} · {t(`plan.${meal.meal_slot}`)} · {meal.servings} {t('form.people', { n: meal.servings })}
          </DialogDescription>
          {meal.note && <p className="text-[0.9375rem] whitespace-pre-line"><NoteIcon className="mr-1 text-muted-foreground" />{meal.note}</p>}
          {/* Away from the rest at the foot, where a thumb might slip. */}
          <div className="-mx-2 -my-1 flex flex-wrap justify-between gap-x-1">
            <Button type="button" variant="ghost" size="sm" onClick={onAddAnother} className={cn(GROWS, 'px-2 text-left')}>
              <Plus /> {t('plan.addAnother')}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onRemove} className={cn(GROWS, 'px-2 text-left text-destructive')}>
              <Trash2 /> {t('plan.remove')}
            </Button>
          </div>
        </DialogHeader>

        {there && !recipe && (
          <p className="grow py-8 text-center text-base text-muted-foreground">{t(loading ? 'common.loading' : 'plan.recipeLoadFailed')}</p>
        )}
        {recipe && (
          <div className="flex min-w-0 grow flex-col gap-3">
            {img && <RecipePhoto src={img} alt={recipe.title} fills sizes="(max-width: 640px) 100vw, 32rem" className="h-48 w-full shrink-0 rounded-2xl sm:h-56" />}
            {recipe.description && <p className="text-base whitespace-pre-line text-muted-foreground">{recipe.description}</p>}
            {facts.length > 0 && <p className="text-[0.9375rem] text-muted-foreground">{facts.join(' · ')}</p>}

            <section>
              <PartHeading aside={<ServingsStepper value={servings} onChange={setServings} />}>{t('detail.ingredients')}</PartHeading>
              <IngredientList ingredients={scaled} atHome={recipe.atHome} />
            </section>
            {/* Shops for this one planned meal, scaled to the stepper above — the
                plan's "add this week" button is all-or-nothing. Sends you to the
                list afterwards, same as the recipe page's copy. */}
            {scaled.length > 0 && <AddToListButton variant="secondary" recipeId={recipe.id} servings={servings} recipeRoomId={recipe.room_id} onAdded={onClose} />}

            {recipe.steps.length > 0 && (
              <section className="pb-3">
                <PartHeading>{t('detail.method')}</PartHeading>
                <StepList steps={recipe.steps} sizes="(max-width: 640px) 100vw, 30rem" />
              </section>
            )}
          </div>
        )}

        <div className="@container sticky bottom-0 z-10 -mx-4 mt-auto border-t bg-popover px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              aria-pressed={eaten}
              aria-label={eaten ? t('plan.markNotEaten') : t('plan.markEaten')}
              onClick={onToggleEaten}
              className={cn(GROWS, 'px-3')}
            >
              {/* As on the shopping list: a ring, and filled with a tick in it. */}
              <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border-2 mouse:size-4', eaten ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/45')}>
                {eaten && <Check strokeWidth={3.5} className="size-3.5 mouse:size-3" />}
              </span>
              <span className="@max-[18.5rem]:sr-only">{t('plan.eaten')}</span>
            </Button>
            <Button type="button" variant="secondary" aria-label={t('plan.editMeal')} onClick={onEdit} className={cn(GROWS, 'px-3')}>
              <CalendarCog /> <span className="@max-[18.5rem]:sr-only">{t('plan.change')}</span>
            </Button>
            {/* Till the recipe has come, it isn't known to have no steps. */}
            {(recipe ? recipe.steps.length > 0 : loading) && (
              <CookButton
                recipeId={recipeId}
                mealId={meal.id}
                servings={servings}
                className={cn(GROWS, 'min-w-0 flex-1 px-2 text-center leading-tight font-semibold @max-[23rem]:[&_svg]:hidden')}
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
