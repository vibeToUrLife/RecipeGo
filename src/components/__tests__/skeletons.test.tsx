import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PageSkeleton } from '@/components/skeletons'

vi.mock('next/navigation', () => ({ usePathname: () => '/rooms/r1/plan', useSearchParams: () => new URLSearchParams() }))
vi.mock('@/components/i18n-provider', () => ({ useLocale: () => 'en', useT: () => (k: string) => k }))

it('hides the grey shapes from a screen reader, but not the bar of pages, which works already', () => {
  render(<PageSkeleton><p>grey</p></PageSkeleton>)
  expect(screen.getByRole('status')).toHaveTextContent('common.loading')
  expect(screen.getByText('grey').closest('[aria-hidden="true"]')).not.toBeNull()
  expect(screen.getByRole('link', { name: 'nav.shopping' })).toHaveAttribute('href', '/rooms/r1/shopping-list')
  expect(screen.getByRole('link', { name: 'nav.plan' })).toHaveAttribute('aria-current', 'page')
})
