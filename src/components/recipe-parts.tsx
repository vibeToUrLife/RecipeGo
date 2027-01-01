'use client'
import type { ReactNode } from 'react'
import { AtHome } from '@/components/at-home'
import { useT } from '@/components/i18n-provider'
import { RecipePhoto } from '@/components/recipe-photo'
import type { HomeThing } from '@/lib/cook/match'
import { publicImageUrl } from '@/lib/image-url'
import { shownIngredient } from '@/lib/recipe/ingredient-text'
import type { Unit } from '@/lib/types'

// What goes into a recipe and how it's made, in letters big enough to read with
// the phone on the worktop: on its own page, in a planned meal's pop-up, and on
// one that someone sent the link to.

// The name of one of the two, and what's beside it.
export function PartHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-1.5 flex min-h-11 flex-wrap items-center justify-between gap-x-3 mouse:min-h-9 print:min-h-0">
      <h2 className="text-xl">{children}</h2>
      {aside}
    </div>
  )
}

export function IngredientList({ ingredients, atHome }: {
  ingredients: { name: string; quantity: number | null; unit: Unit | '' | null }[]
  // What there is at home of them, by their names.
  atHome?: Map<string, HomeThing[]>
}) {
  const t = useT()
  return (
    <ul className="rounded-xl bg-card px-4 py-0.5 text-[1.0625rem]/[1.5rem] empty:hidden print:p-0">
      {ingredients.map((ing, i) => {
        const { name, amount } = shownIngredient({ ...ing, unit: ing.unit ?? '' }, t)
        return (
          <li key={i} className="flex min-h-12 items-center justify-between gap-3 border-b py-2 last:border-0 print:min-h-0 print:break-inside-avoid print:py-1">
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 wrap-anywhere">{name}</span>
              <AtHome name={ing.name} atHome={atHome} />
            </span>
            {amount && <span className="max-w-1/2 shrink-0 text-right font-semibold wrap-anywhere tabular-nums">{amount}</span>}
          </li>
        )
      })}
    </ul>
  )
}

export function StepList({ steps, sizes = '(max-width: 768px) 100vw, 720px' }: {
  steps: { text: string; image_path?: string | null }[]
  // How wide a step's photo gets to be (see next/image).
  sizes?: string
}) {
  return (
    <ol className="space-y-4 text-[1.0625rem] leading-[1.55]">
      {steps.map((step, i) => {
        const photo = publicImageUrl(step.image_path ?? null)
        return (
          <li key={i} className="flex gap-2 print:break-inside-avoid">
            <span className="min-w-6 shrink-0 font-bold tabular-nums">{i + 1}</span>
            <div className="min-w-0 flex-1 space-y-2">
              {step.text && <p className="whitespace-pre-line">{step.text}</p>}
              {photo && <RecipePhoto src={photo} alt="" sizes={sizes} className="aspect-[4/3] w-full rounded-xl" />}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
