'use client'
import type { ComponentProps } from 'react'
import Link from 'next/link'
import { useT } from '@/components/i18n-provider'
import { ChefHatIcon } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { startedCooking } from '@/lib/cooking-place'

// Starts cooking a recipe, for so many. From a planned meal, that's ticked as
// eaten once it's done, and leaving it comes back here (components/cook-mode.tsx).
export function CookButton({ recipeId, servings, mealId, label, dish, ...button }: {
  recipeId: string
  servings: number
  mealId?: string
  // In place of “Start cooking”.
  label?: string
  // Its name, for a screen reader, where there are several such buttons.
  dish?: string
} & Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) {
  const t = useT()
  return (
    <Button asChild {...button}>
      <Link href={`/recipes/${recipeId}/cook?servings=${servings}${mealId ? `&meal=${mealId}` : ''}`} onNavigate={() => startedCooking(recipeId)}>
        <ChefHatIcon /> {label ?? t('detail.startCooking')}{dish && <>{' '}<span className="sr-only">{dish}</span></>}
      </Link>
    </Button>
  )
}
