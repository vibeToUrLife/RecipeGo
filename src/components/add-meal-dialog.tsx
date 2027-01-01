'use client'
import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ServingsStepper } from '@/components/servings-stepper'
import { addPlanEntryAction } from '@/app/plan/actions'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { NOTE_MAX } from '@/lib/plan/note'
import { matches, NO_FILTER, searched } from '@/lib/recipe/filter'
import type { LibraryRecipe } from '@/lib/db-types'
import { dayName, fromISODate, type MealSlot } from '@/lib/plan/week'
import { useLocale, useT } from '@/components/i18n-provider'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'
import { RecipeThumb } from '@/components/recipe-photo'

interface ToAddFrom { recipes: LibraryRecipe[]; roomId: string | null }
// The meal of the week it goes to.
export interface MealSpot { planDate: string; slot: MealSlot }

// A recipe onto the plan. to: the meal it's for, null while this is closed.
export function AddMealDialog({ to, onClose, ...from }: { to: MealSpot | null; onClose: () => void } & ToAddFrom) {
  const t = useT()
  const locale = useLocale()
  // The one last opened for, still on show while it slides away.
  const [shown, setShown] = useState({ to, times: 0 })
  if (to && to !== shown.to) setShown({ to, times: shown.times + 1 })
  return (
    <Dialog open={to !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{t('plan.pickRecipe')}</DialogTitle>
          {shown.to && <DialogDescription>{dayName(fromISODate(shown.to.planDate), locale)} · {t(`plan.${shown.to.slot}`)}</DialogDescription>}
        </DialogHeader>
        {shown.to && <AddMeal key={shown.times} {...shown.to} {...from} onAdded={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

// What's in the dialog. It's there from the time that opens until it has slid
// away, so it starts afresh each time, and nothing jumps back while it closes.
function AddMeal({ planDate, slot, recipes, roomId, onAdded }: MealSpot & ToAddFrom & { onAdded: () => void }) {
  const t = useT()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState(NO_FILTER)
  const [selected, setSelected] = useState<LibraryRecipe | null>(null)
  const [servings, setServings] = useState(1)
  const [note, setNote] = useState('')
  const [pending, start] = useRequest()

  function add(recipe: LibraryRecipe) {
    start(async (stillHere) => {
      const meal = { recipeId: recipe.id, planDate, slot, servings, roomId, note: note.trim() || null }
      // Closed meanwhile, it may be open again, for another dish.
      if (await attempt(() => addPlanEntryAction(meal), t('common.errorRetry')) && stillHere()) onAdded()
    })
  }

  if (selected) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-base font-semibold">{selected.title}</p>
        <ServingsStepper value={servings} onChange={setServings} label={t('plan.forPeople')} />
        {/* Optional — most meals don't need one, so it stays out of the way
            rather than blocking the add. */}
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">{t('plan.note')}</span>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={NOTE_MAX}
            rows={2}
            placeholder={t('plan.notePlaceholder')}
            className="min-h-14"
          />
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setSelected(null)}>{t('common.back')}</Button>
          <Button disabled={pending} onClick={() => add(selected)}>
            {t('common.add')}
          </Button>
        </div>
      </div>
    )
  }

  const found = recipes.flatMap((recipe) => {
    const hit = matches(recipe, filter) && searched(recipe, q)
    return hit ? [{ recipe, via: hit.via }] : []
  })
  return (
    <div className="flex flex-col gap-2">
      <Input autoFocus placeholder={t('home.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
      <RecipeFilterChips recipes={recipes} filter={filter} onChange={setFilter} />
      {/* On a phone the list keeps one height however many recipes it holds, so
          the sheet's top, and the search box, stay clear of the keyboard. */}
      <div className="max-h-80 overflow-y-auto max-sm:h-[65dvh] max-sm:max-h-none">
        {found.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {recipes.length === 0 ? t('home.noRecipes') : recipes.some((recipe) => searched(recipe, q)) ? t('filter.none') : t('home.noMatch', { q })}
          </p>
        ) : (
          found.map(({ recipe, via }) => (
            <button
              key={recipe.id}
              type="button"
              onClick={() => { setSelected(recipe); setServings(recipe.servings) }}
              className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-base hover:bg-muted mouse:text-sm"
            >
              <RecipeThumb recipe={recipe} sizes="48px" art="size-7" className="size-12 shrink-0 rounded-md mouse:size-10" />
              <span className="min-w-0">
                <span className="line-clamp-2 leading-snug font-medium">{recipe.title}</span>
                {via && <span className="block truncate text-[0.8125rem] text-muted-foreground">{t('home.usesIngredient', { name: via })}</span>}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  )
}
