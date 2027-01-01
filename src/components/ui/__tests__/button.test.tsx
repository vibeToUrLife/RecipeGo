import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { Button } from '@/components/ui/button'

describe('Button asChild', () => {
  // The plan's arrows to the week before and after had no name for a screen
  // reader: it was given here, and went nowhere.
  it('hands what it’s given on to the link it dresses', () => {
    render(<Button asChild variant="secondary" aria-label="Next week" className="h-8"><a href="/plan" className="mx-1">→</a></Button>)
    const link = screen.getByRole('link', { name: 'Next week' })
    expect(link).toHaveAttribute('href', '/plan')
    expect(link).toHaveClass('h-8', 'mx-1')
  })

  it('leaves the link what it says of itself', () => {
    render(<Button asChild aria-label="Button"><a href="/plan" aria-label="Link">→</a></Button>)
    expect(screen.getByRole('link', { name: 'Link' })).toBeInTheDocument()
  })
})
