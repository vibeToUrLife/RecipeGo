import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { TimerIcon } from '@/components/icons'
import { formatQuantity } from '@/lib/fraction'
import { getT } from '@/lib/i18n-server'
import type { ImportedRecipe } from '@/lib/recipe/types'

// What someone else's Share link opens: the recipe to read, and a copy to take.
// Everything on a recipe's own page (editing, cooking, planning) needs one that's
// yours.
export async function SharedRecipe({ id, recipe }: { id: string; recipe: ImportedRecipe }) {
  const t = await getT()
  const total = (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0)
  const heading = 'mb-2 text-xs font-semibold uppercase tracking-wider text-primary'
  return (
    <article>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted p-4 text-sm">
        <p className="min-w-0 flex-1 basis-60">{t('shared.note')}</p>
        <Button asChild><Link href={`/recipes/new?shared=${id}`}>{t('shared.add')}</Link></Button>
      </div>
      <h1 className="font-serif text-3xl wrap-anywhere text-primary">{recipe.name}</h1>
      {recipe.description && <p className="mt-1 whitespace-pre-line text-muted-foreground">{recipe.description}</p>}
      <p className="mt-2 mb-6 text-sm text-muted-foreground">
        {total > 0 && <><TimerIcon /> {t('detail.min', { n: total })} · </>}{t('detail.servings')}: {recipe.servings}
      </p>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[40%_minmax(0,1fr)]">
        <section>
          <h2 className={heading}>{t('detail.ingredients')}</h2>
          <ul className="space-y-1 text-sm">
            {recipe.structuredIngredients?.map((ing, i) => (
              <li key={i} className="border-b py-1">
                {formatQuantity(ing.quantity)} {ing.unit ? t('unit.' + ing.unit) : ''} {ing.name}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className={heading}>{t('detail.method')}</h2>
          <ol className="space-y-3 text-sm">
            {recipe.instructions.map((step, i) => (
              <li key={i} className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs">{i + 1}</span>
                <p className="min-w-0 flex-1 whitespace-pre-line">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </article>
  )
}
