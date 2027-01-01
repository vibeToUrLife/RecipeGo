import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PageSkeleton } from '@/components/skeletons'

vi.mock('next/navigation', () => ({ usePathname: () => '/rooms/r1/plan', useSearchParams: () => new URLSearchParams(), useRouter: () => ({}) }))
vi.mock('@/components/i18n-provider', () => ({ useLocale: () => 'en', useT: () => (k: string) => k }))
vi.mock('@/app/actions', () => ({ refreshPageAction: vi.fn() }))
vi.mock('@/components/sign-out-button', () => ({ useSignOut: () => ({ leave: vi.fn(), leaving: false }) }))

it('hides the grey shapes from a screen reader, but not the bar of pages, which works already', () => {
  render(<PageSkeleton><p>grey</p></PageSkeleton>)
  expect(screen.getByRole('status')).toHaveTextContent('common.loading')
  expect(screen.getByText('grey').closest('[aria-hidden="true"]')).not.toBeNull()
  expect(screen.getByRole('link', { name: 'nav.shopping' })).toHaveAttribute('href', '/rooms/r1/shopping-list')
  expect(screen.getByRole('link', { name: 'nav.plan' })).toHaveAttribute('aria-current', 'page')
})

// From one page to the next, the app's name went grey, and the switches with it.
it('keeps the header on the screen, out of use till the page is there', () => {
  render(<PageSkeleton><p>grey</p></PageSkeleton>)
  const header = document.querySelector('header')!
  expect(header).toHaveTextContent('RecipeGo')
  for (const name of ['theme.toggle', 'lang.switcherLabel', 'nav.menu']) expect(header.querySelector(`[aria-label="${name}"]`), name).not.toBeNull()
  expect(header).toHaveAttribute('inert')
  expect(header.closest('[aria-hidden="true"]')).not.toBeNull()
})
