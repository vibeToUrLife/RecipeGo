import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CookButton } from '@/components/cook-button'
import { reloadCookingPlace, wasStartedHere } from '@/lib/cooking-place'

vi.mock('@/components/i18n-provider', () => ({ useT: () => (k: string) => k }))
// Next calls it once a tap is to be a move within the app, and not for one that
// opens a tab of its own.
vi.mock('next/link', () => ({
  default: ({ onNavigate, ...a }: ComponentProps<'a'> & { onNavigate?: () => void }) => (
    <a {...a} onClick={(e) => { e.preventDefault(); if (!e.ctrlKey) onNavigate?.() }} />
  ),
}))

beforeEach(() => {
  sessionStorage.clear()
  reloadCookingPlace()
})

it('cooks for so many, and for the planned meal it’s on', () => {
  const { rerender } = render(<CookButton recipeId="r1" servings={3} />)
  const link = screen.getByRole('link', { name: 'detail.startCooking' })
  expect(link).toHaveAttribute('href', '/recipes/r1/cook?servings=3')
  rerender(<CookButton recipeId="r1" servings={3} mealId="m1" label="Cook" />)
  expect(screen.getByRole('link', { name: 'Cook' })).toHaveAttribute('href', '/recipes/r1/cook?servings=3&meal=m1')
})

it('has leaving the cooking come back here, but not in a tab of its own', () => {
  render(<CookButton recipeId="r1" servings={3} />)
  fireEvent.click(screen.getByRole('link'), { ctrlKey: true })
  expect(wasStartedHere('r1')).toBe(false)
  fireEvent.click(screen.getByRole('link'))
  expect(wasStartedHere('r1')).toBe(true)
  expect(wasStartedHere('r2')).toBe(false)
  reloadCookingPlace() // the page dropped by the phone, and loaded again
  expect(wasStartedHere('r1')).toBe(true)
})
