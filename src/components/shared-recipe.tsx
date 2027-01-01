import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { IngredientList, PartHeading, StepList } from '@/components/recipe-parts'
import { getT } from '@/lib/i18n-server'
import type { ImportedRecipe } from '@/lib/recipe/types'
import type { Unit } from '@/lib/types'

// What someone else's Share link opens: the recipe to read, and a copy to take.
// Everything on a recipe's own page (editing, cooking, planning) needs one that's
// yours.
export async function SharedRecipe({ id, recipe }: { id: string; recipe: ImportedRecipe }) {
  const t = await getT()
  const total = (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0)
  const serves = recipe.servings ?? 1
  return (
    <article className="mx-auto max-w-3xl px-4 pt-2 pb-6 lg:pt-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-4 text-sm">
        <p className="min-w-0 flex-1 basis-60">{t('shared.note')}</p>
        <Button asChild><Link href={`/recipes/new?shared=${id}`}>{t('shared.add')}</Link></Button>
      </div>
      <h1 className="text-[1.75rem]/[2.125rem] tracking-[-0.02em] wrap-anywhere">{recipe.name}</h1>
      <p className="mt-1 text-[0.9375rem] text-muted-foreground">
        {total > 0 && `${t('detail.min', { n: total })} · `}{serves} {t('form.people', { n: serves })}
      </p>
      {recipe.description && <p className="mt-1.5 text-base whitespace-pre-line text-muted-foreground">{recipe.description}</p>}
      <div className="@container mt-4">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 @min-[38rem]:grid-cols-[40%_minmax(0,1fr)]">
          <section>
            <PartHeading>{t('detail.ingredients')}</PartHeading>
            <IngredientList ingredients={(recipe.structuredIngredients ?? []).map((ing) => ({ ...ing, unit: ing.unit as Unit | null }))} />
          </section>
          {recipe.instructions.length > 0 && (
            <section>
              <PartHeading>{t('detail.method')}</PartHeading>
              <StepList steps={recipe.instructions.map((text) => ({ text }))} />
            </section>
          )}
        </div>
      </div>
    </article>
  )
}
