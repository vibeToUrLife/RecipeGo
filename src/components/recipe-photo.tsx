import type { CSSProperties } from 'react'
import Image from 'next/image'
import { CakeSlice, CupSoda, Drumstick, EggFried, Fish, Milk, Soup, Sprout, Utensils, Wheat, type LucideIcon } from 'lucide-react'
import type { LibraryRecipe } from '@/lib/db-types'
import { publicImageUrl } from '@/lib/image-url'
import type { Category } from '@/lib/recipe/category'
import { cn } from '@/lib/utils'

// What stands in for the photo of a recipe without one: a picture of its kind of
// dish, on a colour of that kind's own, so that one can be told from another at a
// glance. The colour here is only a hue and how strong it is. How light or dark,
// the theme says (dish-art, app/globals.css).
const ART: Record<Category, [art: LucideIcon, hue: number, chroma: number]> = {
  meat: [Drumstick, 45, 0.065],
  seafood: [Fish, 250, 0.055],
  egg: [EggFried, 95, 0.055],
  vegetable: [Sprout, 142, 0.057],
  soup: [Soup, 211, 0.04],
  staple: [Wheat, 70, 0.055],
  dessert: [CakeSlice, 355, 0.055],
  drink: [CupSoda, 175, 0.045],
  sauce: [Milk, 300, 0.05],
  other: [Utensils, 70, 0.012],
}

// Just the picture, for saying what kind of dish it is (components/recipe-detail.tsx).
export function KindIcon({ kind, className }: { kind: Category; className?: string }) {
  const [Icon] = ART[kind]
  return <Icon aria-hidden className={className} />
}

function Art({ kind, className }: { kind: Category; className: string }) {
  const [Icon] = ART[kind]
  return <Icon strokeWidth={1.3} className={className} />
}

// The frame, in that colour: a photo takes a moment to come.
const frame = (kind: Category, className?: string) => ({
  className: cn('dish-art relative flex items-center justify-center overflow-hidden', className),
  style: { '--hue': ART[kind][1], '--chroma': ART[kind][2] } as CSSProperties,
})

// A recipe's photo, the whole of it: fitted inside the frame, never cropped,
// over a blurred, enlarged copy of itself that fills the rest — so a tall phone
// photo shows top to bottom instead of as a strip from its middle. Both are the
// same file, fetched once. `fills`: it fills the frame, and is cut to it. On paper
// it's the whole of it, with nothing round it, above where the words begin.
export function RecipePhoto({ src, alt, sizes, kind = 'other', fills = false, art = 'size-14', className }: {
  src: string | null
  alt: string
  sizes: string
  kind?: Category
  fills?: boolean
  // How big the picture in its place is.
  art?: string
  className?: string
}) {
  return (
    <div {...frame(kind, cn(src && 'print:bg-none', className))}>
      {src ? (
        <>
          {!fills && <Image src={src} alt="" aria-hidden fill sizes={sizes} className="scale-110 object-cover opacity-60 blur-2xl print:hidden" />}
          <Image src={src} alt={alt} fill sizes={sizes} className={cn('object-contain print:object-left', fills && 'not-print:object-cover')} />
        </>
      ) : (
        <Art kind={kind} className={art} />
      )}
    </div>
  )
}

// The photo filling its frame, cut to it, in a list of recipes: beside the
// recipe's name, which says what it is. data-path: for lib/dishes.ts.
export function RecipeThumb({ recipe, sizes, art, className }: {
  recipe: Pick<LibraryRecipe, 'image_path' | 'kind'>
  sizes: string
  // How big the picture in its place is.
  art: string
  className?: string
}) {
  const src = publicImageUrl(recipe.image_path)
  return (
    <span {...frame(recipe.kind, className)}>
      {src ? <Image src={src} alt="" fill sizes={sizes} data-path={recipe.image_path} className="object-cover" /> : <Art kind={recipe.kind} className={art} />}
    </span>
  )
}
