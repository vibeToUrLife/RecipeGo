import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { RecipePhoto, RecipeThumb } from '@/components/recipe-photo'
import { CATEGORIES } from '@/lib/recipe/category'

// Just which file each image shows, and how it's fitted.
vi.mock('next/image', () => ({
  default: ({ src, alt, className, 'data-path': path }: { src: string; alt: string; className?: string; 'data-path'?: string }) => (
    <span role="img" aria-label={alt || 'backdrop'} data-src={src} data-path={path} className={className} />
  ),
}))

describe('RecipePhoto', () => {
  it('shows the whole photo, fitted rather than cropped, over a blurred copy of itself', () => {
    render(<RecipePhoto src="https://x/photo.jpg" alt="Roast Chicken" sizes="100vw" />)
    const photo = screen.getByRole('img', { name: 'Roast Chicken' })
    expect(photo).toHaveClass('object-contain')
    expect(photo).not.toHaveClass('object-cover')
    const backdrop = screen.getByRole('img', { name: 'backdrop' })
    expect(backdrop).toHaveAttribute('data-src', 'https://x/photo.jpg')
    expect(backdrop).toHaveClass('blur-2xl')
    // On paper it's there by itself.
    expect(backdrop).toHaveClass('print:hidden')
    expect(backdrop.parentElement).toHaveClass('print:bg-none')
  })

  it('fills its frame where it’s asked to, with no copy behind it, and is whole on paper', () => {
    render(<RecipePhoto src="https://x/photo.jpg" alt="Roast Chicken" sizes="100vw" fills />)
    expect(screen.getAllByRole('img')).toHaveLength(1)
    expect(screen.getByRole('img', { name: 'Roast Chicken' })).toHaveClass('not-print:object-cover', 'object-contain')
  })

  it('shows a picture of its kind of dish when there is no photo', () => {
    const { container } = render(<RecipePhoto src={null} alt="Roast Chicken" sizes="100vw" kind="meat" />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('svg')).toHaveClass('lucide-drumstick')
  })
})

describe('RecipeThumb', () => {
  // By the picture as well as the colour, for those who can't tell the colours apart.
  it('tells each kind of dish from the others, by its picture and by its colour', () => {
    const looks = CATEGORIES.map((kind) => {
      const { container, unmount } = render(<RecipeThumb recipe={{ image_path: null, kind }} sizes="40px" art="size-7" />)
      const look = [container.querySelector('svg')!.innerHTML, container.querySelector('.dish-art')!.getAttribute('style')]
      unmount()
      return look
    })
    expect(new Set(looks.map(([picture]) => picture)).size).toBe(CATEGORIES.length)
    expect(new Set(looks.map(([, colour]) => colour)).size).toBe(CATEGORIES.length)
  })

  it('shows the photo of one that has it, which its name beside it tells of', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://demo.supabase.co')
    const { container } = render(<RecipeThumb recipe={{ image_path: 'u1/a.jpg', kind: 'meat' }} sizes="40px" art="size-7" />)
    expect(screen.getByRole('img', { name: 'backdrop' })).toHaveAttribute('data-src', 'https://demo.supabase.co/storage/v1/object/public/recipe-images/u1/a.jpg')
    // For telling which recipe's it is (lib/dishes.ts).
    expect(screen.getByRole('img', { name: 'backdrop' })).toHaveAttribute('data-path', 'u1/a.jpg')
    expect(container.querySelector('svg')).toBeNull()
    vi.unstubAllEnvs()
  })
})
