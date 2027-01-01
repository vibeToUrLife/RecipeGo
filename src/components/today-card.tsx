'use client'
import { useId, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { AddMealDialog, type MealSpot } from '@/components/add-meal-dialog'
import { CookButton } from '@/components/cook-button'
import { useT } from '@/components/i18n-provider'
import { NoteIcon } from '@/components/icons'
import { RecipeThumb } from '@/components/recipe-photo'
import type { Today, TodaysMeal } from '@/lib/data/meal-plan'
import type { LibraryRecipe } from '@/lib/db-types'
import { planPath } from '@/lib/nav-pages'
import { MEAL_SLOTS } from '@/lib/plan/week'
import { cn } from '@/lib/utils'

// More dishes than this would push the recipes off a phone's screen.
const MOST = 3

// Words to press that aren't what it's here for.
const QUIET = 'flex min-h-11 items-center gap-0.5 rounded-lg px-1.5 text-[0.9375rem] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 mouse:min-h-8 mouse:text-sm'

// What there is to eat today, above your own recipes or a room's: each dish with
// a button to start cooking it, what's to be cooked next first of all and large,
// and a place to add one for each meal still to come that has none. Of many, those
// to be cooked next show, and the rest on asking.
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
  const some = all || meals.length <= MOST ? meals : first.slice(0, MOST)
  const shown = next.length > 0 ? [next[0], ...some.filter((meal) => meal !== next[0])] : some
  const without = recipes.length === 0 ? [] : ahead.filter((slot) => !meals.some((meal) => meal.slot === slot))

  return (
    <section aria-labelledby={titleId} className="@container mb-6">
      <div className="flex min-h-11 items-center gap-3">
        <h2 id={titleId} className="min-w-0 flex-1 text-xl leading-tight">{t('today.title')}</h2>
        <Link href={planPath(roomId)} className={cn(QUIET, '-mr-1.5')}>
          {t('today.week')} <ChevronRight className="size-4" />
        </Link>
      </div>

      {shown.length > 0 && (
        <ul className={cn('grid grid-cols-1 gap-2.5 pt-0.5 sm:gap-4', shown.length > 1 && 'sm:grid-cols-2', shown.length > 2 && 'lg:grid-cols-3')}>
          {shown.map((meal) => <Dish key={meal.id} meal={meal} large={meal === next[0]} />)}
        </ul>
      )}

      {meals.length > MOST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={cn(QUIET, '-ml-1.5')}>
          {all ? t('today.fewer') : t('today.all', { n: meals.length })} <ChevronDown className={cn('size-4 transition-transform', all && 'rotate-180')} />
        </button>
      )}

      {without.length > 0 && (
        <div className={cn('flex gap-2', meals.length > MOST ? 'pt-1' : 'pt-2.5')}>
          {without.map((slot) => (
            <button
              key={slot}
              type="button"
              aria-label={t('plan.addTo', { day: t('plan.today'), meal: t(`plan.${slot}`) })}
              onClick={() => setAdding({ planDate: date, slot })}
              className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-3xl bg-secondary px-1 text-[0.9375rem] font-medium text-muted-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 sm:max-w-44 mouse:min-h-9 mouse:text-sm"
            >
              <Plus className="size-4 shrink-0" /> <span className="min-w-0">{t(`plan.${slot}`)}</span>
            </button>
          ))}
        </div>
      )}
      <AddMealDialog to={adding} onClose={() => setAdding(null)} recipes={recipes} roomId={roomId} />
    </section>
  )
}

// One of them. What's to be cooked next is a photo with its name on it, and on a
// wide screen they all are; on a phone each of the others is a line. Its name's
// link reaches over all of it, and the button lies on that.
function Dish({ meal, large }: { meal: TodaysMeal; large: boolean }) {
  const t = useT()
  const { recipe, slot, note, eaten, hasSteps } = meal
  const quiet = large ? 'text-white/90' : 'text-muted-foreground sm:text-white/90'
  return (
    <li className={cn('rounded-2xl', large ? 'photo-card' : 'relative flex items-center gap-3 sm:photo-card')}>
      <RecipeThumb
        recipe={recipe}
        sizes={large ? '(max-width: 640px) 100vw, 50vw' : '(max-width: 640px) 56px, 50vw'}
        art={large ? 'size-16 -translate-y-8' : 'size-8 sm:size-16 sm:-translate-y-8'}
        className={cn(large ? 'min-h-54' : 'size-14 shrink-0 rounded-xl @max-[17rem]:hidden sm:size-auto sm:min-h-54 sm:rounded-none', eaten && 'opacity-50')}
      />
      <div className={cn('flex flex-wrap gap-x-3 gap-y-2', large ? 'on-photo items-end px-4 pb-4 [--fade:5rem]' : 'min-w-0 flex-1 items-center sm:on-photo sm:items-end sm:px-4 sm:pb-4')}>
        <Link
          href={`/recipes/${recipe.id}`}
          className={cn(
            'min-w-0 flex-1 basis-24 outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset',
            eaten && 'text-muted-foreground sm:text-white',
          )}
        >
          <span className={cn('block text-[0.8125rem]', quiet)}>{t(`plan.${slot}`)}</span>
          <span className={cn('line-clamp-2 font-bold wrap-anywhere sm:text-xl', large ? 'text-[1.625rem]/[1.23] tracking-[-0.01em]' : 'text-[1.0625rem]/snug')}>{recipe.title}</span>
          {note && <span className={cn('block truncate text-[0.8125rem]', quiet)}><NoteIcon /> {note}</span>}
        </Link>
        {eaten ? (
          <span className={cn('flex shrink-0 items-center gap-1 text-[0.9375rem]', quiet)}><Check className="size-5" /> {t('plan.eaten')}</span>
        ) : hasSteps ? (
          <CookButton
            recipeId={recipe.id}
            mealId={meal.id}
            servings={meal.servings}
            label={t('today.cook')}
            dish={recipe.title}
            variant={large ? 'default' : 'secondary'}
            className={cn('relative shrink-0', large ? 'bg-white text-black hover:bg-white/85' : 'sm:glass-light')}
          />
        ) : (
          <ChevronRight className={cn('size-5 shrink-0', quiet)} />
        )}
      </div>
    </li>
  )
}
