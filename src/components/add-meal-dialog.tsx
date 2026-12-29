'use client'
import { useState } from 'react'
import Image from 'next/image'
import { Plus } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ServingsStepper } from '@/components/servings-stepper'
import { addPlanEntryAction } from '@/app/plan/actions'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { NOTE_MAX } from '@/lib/plan/note'
import { publicImageUrl } from '@/lib/image-url'
import { matches, NO_FILTER, searched } from '@/lib/recipe/filter'
import type { LibraryRecipe } from '@/lib/db-types'
import type { MealSlot } from '@/lib/plan/week'
import { useT } from '@/components/i18n-provider'
import { PlateArt } from '@/components/icons'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'

// A recipe's photo at thumbnail size, or the plate its card shows without one.
function RecipeThumb({ recipe }: { recipe: LibraryRecipe }) {
  const img = publicImageUrl(recipe.image_path)
  return (
    <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-accent/40 to-primary/30">
      {img ? <Image src={img} alt="" fill sizes="40px" className="object-cover" /> : <PlateArt className="size-7" />}
    </span>
  )
}

interface MealToAdd {
  planDate: string
  slot: MealSlot
  recipes: LibraryRecipe[]
  roomId: string | null
}

export function AddMealDialog(meal: MealToAdd) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-full justify-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <Plus className="size-3.5" /> {t('plan.addMeal')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent sheet>
          <DialogHeader><DialogTitle>{t('plan.pickRecipe')}</DialogTitle></DialogHeader>
          <AddMeal {...meal} onAdded={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

// What's in the dialog. It's there from the time that opens until it has slid
// away, so it starts afresh each time, and nothing jumps back while it closes.
function AddMeal({ planDate, slot, recipes, roomId, onAdded }: MealToAdd & { onAdded: () => void }) {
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
        <p className="font-medium">{selected.title}</p>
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
          <Button variant="outline" onClick={() => setSelected(null)}>{t('common.back')}</Button>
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
              className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
            >
              <RecipeThumb recipe={recipe} />
              <span className="min-w-0">
                <span className="block truncate">{recipe.title}</span>
                {via && <span className="block truncate text-xs text-primary">{t('home.usesIngredient', { name: via })}</span>}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  )
}
