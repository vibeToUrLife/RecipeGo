'use client'
import { useId, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight } from 'lucide-react'
import { AddMealDialog, type MealSpot } from '@/components/add-meal-dialog'
import { CookButton } from '@/components/cook-button'
import { useT } from '@/components/i18n-provider'
import { NoteIcon } from '@/components/icons'
import { RecipeThumb } from '@/components/recipe-photo'
import type { Today } from '@/lib/data/meal-plan'
import type { LibraryRecipe } from '@/lib/db-types'
import { planPath } from '@/lib/nav-pages'
import { MEAL_SLOTS } from '@/lib/plan/week'
import { cn } from '@/lib/utils'

// More dishes than this would push the recipes off a phone's screen.
const MOST = 3

// Words to press that aren't what the card is for.
const QUIET = 'flex min-h-11 items-center px-2 text-[0.9375rem] text-primary hover:underline mouse:min-h-8'

// What there is to eat today, above your own recipes or a room's: each dish with
// a button to start cooking it, and a place to add one for each meal still to
// come that has none. Of many, those to be cooked next show, and the rest on
// asking.
export function TodayCard({ date, now, meals, recipes, roomId = null }: Today & {
  recipes: LibraryRecipe[]
  roomId?: string | null
}) {
  const t = useT()
  const titleId = useId()
  const [all, setAll] = useState(false)
  const [adding, setAdding] = useState<MealSpot | null>(null)
  if (meals.length === 0 && recipes.length === 0) return null

  const ahead = MEAL_SLOTS.slice(MEAL_SLOTS.indexOf(now))
  const toEat = meals.filter((meal) => !meal.eaten)
  const next = toEat.filter((meal) => ahead.includes(meal.slot))
  const first = [next, toEat, meals].find((some) => some.length > 0) ?? []
  const shown = all || meals.length <= MOST ? meals : first.slice(0, MOST)
  const without = recipes.length === 0 ? [] : ahead.filter((slot) => !meals.some((meal) => meal.slot === slot))

  return (
    <section aria-labelledby={titleId} className="@container mb-5 rounded-2xl border bg-card px-4 pt-1 pb-1.5">
      <div className="flex min-h-11 items-center gap-3">
        <h2 id={titleId} className="min-w-0 flex-1 font-sans text-lg leading-tight font-bold">{t('today.title')}</h2>
        {/* This week, whichever the plan was last left on. */}
        <Link href={`${planPath(roomId)}?week=${date}`} className={cn(QUIET, '-mr-2')}>
          {t('today.week')}
        </Link>
      </div>

      {shown.length > 0 && (
        <ul className={cn('max-sm:divide-y sm:grid sm:grid-cols-2 sm:gap-x-8', shown.length > 2 && 'lg:grid-cols-3')}>
          {shown.map((meal) => (
            <li key={meal.id} className="flex items-center gap-3 py-2.5">
              <Link
                href={`/recipes/${meal.recipe.id}`}
                className={cn('flex min-w-0 flex-1 items-center gap-3', meal.eaten && 'text-muted-foreground')}
              >
                <RecipeThumb recipe={meal.recipe} sizes="52px" art="size-8" className={cn('size-13 shrink-0 rounded-xl @max-[17rem]:hidden', meal.eaten && 'opacity-50')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.8125rem] text-muted-foreground">{t(`plan.${meal.slot}`)}</span>
                  <span className="line-clamp-2 text-[1.0625rem] leading-snug font-semibold wrap-anywhere">{meal.recipe.title}</span>
                  {meal.note && <span className="block truncate text-[0.8125rem] text-muted-foreground"><NoteIcon /> {meal.note}</span>}
                </span>
                {!meal.hasSteps && !meal.eaten && <ChevronRight className="size-5 shrink-0 text-muted-foreground" />}
              </Link>
              {meal.eaten ? (
                <span className="flex shrink-0 items-center gap-1 text-[0.9375rem] text-muted-foreground"><Check className="size-5" /> {t('plan.eaten')}</span>
              ) : meal.hasSteps && (
                <CookButton
                  recipeId={meal.recipe.id}
                  mealId={meal.id}
                  servings={meal.servings}
                  label={t('today.cook')}
                  dish={meal.recipe.title}
                  variant={meal === next[0] ? 'default' : 'outline'}
                  className={cn('shrink-0', meal === next[0] && 'font-semibold')}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {meals.length > MOST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={cn(QUIET, '-ml-2')}>
          {all ? t('today.fewer') : t('today.all', { n: meals.length })}
        </button>
      )}

      {without.length > 0 && (
        <div className="flex gap-2 pt-1 pb-2">
          {without.map((slot) => (
            <button
              key={slot}
              type="button"
              aria-label={t('plan.addTo', { day: t('plan.today'), meal: t(`plan.${slot}`) })}
              onClick={() => setAdding({ planDate: date, slot })}
              className="min-h-11 min-w-0 flex-1 rounded-[0.625rem] border border-dashed border-input px-1 text-[0.9375rem] text-muted-foreground transition-colors hover:bg-muted sm:max-w-44 mouse:min-h-9"
            >
              ＋ {t(`plan.${slot}`)}
            </button>
          ))}
        </div>
      )}
      <AddMealDialog to={adding} onClose={() => setAdding(null)} recipes={recipes} roomId={roomId} />
    </section>
  )
}
