'use client'
import { startTransition, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import type { LibraryRecipe } from '@/lib/db-types'
import { isGoneBackTo, useGoneBack } from '@/lib/gone-back'
import { toPickFrom } from '@/lib/plan/random-fill'
import { CARDS, deal } from '@/lib/recipe/deal'
import { matches, type RecipeFilter } from '@/lib/recipe/filter'
import { lastLook } from '@/lib/recipe/last-look'
import { useT } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { CardBack } from '@/components/icons'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'
import { RecipeThumb } from '@/components/recipe-photo'
import { cn } from '@/lib/utils'

// What's on the table, each recipe by its id.
interface Table {
  // What's chosen of the recipes to deal from.
  filter: RecipeFilter
  cards: string[]
  // Those turned over, and the one of them that's in full below.
  turned: string[]
  picked: string | null
  // What they've turned over before, the longest ago first.
  seen: string[]
  // How many times they've had it dealt again.
  again: number
}

// How each room's was left (none: your own), for when they come back from the
// recipe they drew. Opened anew it's dealt anew, and only knows what they've seen.
const tables = new Map<string | null, Table>()

function atFirst(roomId: string | null): Table {
  const last = tables.get(roomId)
  if (last && isGoneBackTo()) return last
  return { filter: lastLook(roomId).filter, cards: [], turned: [], picked: null, seen: last ? seenSoFar(last) : [], again: 0 }
}

const seenSoFar = ({ seen, turned }: Table) => [...seen.filter((id) => !turned.includes(id)), ...turned]

function dealt(table: Table, recipes: LibraryRecipe[]): Table {
  const seen = seenSoFar(table)
  const pile = toPickFrom(recipes, table.filter).map(({ id }) => id)
  return { ...table, cards: deal(pile, seen), turned: [], picked: null, seen }
}

// Can't decide what to eat: three recipes, face down, of which they turn one
// over. They're from all there are, or from those chosen: to start with, the ones
// that the list it was opened from was showing.
export function RecipeDraw({ recipes, roomId }: { recipes: LibraryRecipe[]; roomId: string | null }) {
  const t = useT()
  const [table, setTable] = useState(() => atFirst(roomId))
  const row = useRef<HTMLDivElement>(null)
  const below = useRef<HTMLDivElement>(null)
  useGoneBack()
  useEffect(() => { tables.set(roomId, table) }, [roomId, table])

  const { filter, cards, turned } = table
  const pile = toPickFrom(recipes, filter)
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]))
  const picked = byId.get(table.picked ?? '')
  // Whether there are desserts and the like, which are no meal (see toPickFrom).
  const skips = recipes.some((recipe) => matches(recipe, filter) && !pile.includes(recipe))

  // Dealt once it's on the screen: the server would deal others. Nobody sees what
  // they are till then, as they're face down. And dealt again should someone have
  // deleted every one of these recipes meanwhile.
  useEffect(() => {
    if (pile.length && !cards.some((id) => byId.has(id))) startTransition(() => setTable(dealt(table, recipes)))
  })

  const dealAgain = (filter: RecipeFilter) => setTable({ ...dealt({ ...table, filter }, recipes), again: table.again + 1 })

  function turn(place: number) {
    // Tapped before they were dealt, as it may be while the page is still loading.
    const now = cards.length ? table : dealt(table, recipes)
    const id = now.cards[place]
    flushSync(() => setTable({ ...now, turned: turned.includes(id) ? turned : [...turned, id], picked: id }))
    // On a small screen it's further down.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    below.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'instant' : 'smooth' })
  }

  function drawAgain(e: MouseEvent) {
    flushSync(() => dealAgain(filter))
    // The button has gone. Someone who pressed it with a key goes on from the cards.
    if (e.detail === 0) row.current?.querySelector('button')?.focus()
  }

  const places = cards.length ? cards : Array<string>(Math.min(CARDS, pile.length)).fill('')
  return (
    <>
      <RecipeFilterChips recipes={recipes} filter={filter} onChange={dealAgain} className="mb-6" />
      {pile.length === 0 ? (
        <p className="rounded-2xl bg-card p-10 text-center text-sm text-muted-foreground">
          {t(recipes.length === 0 ? 'draw.empty' : 'filter.none')}
        </p>
      ) : (
        <>
          <div ref={row} className={cn('flex justify-center gap-3 sm:gap-4', !turned.length && 'dealt')}>
            {places.map((id, i) => {
              const recipe = byId.get(id)
              // A recipe that's been deleted takes its card with it.
              return (!id || recipe) && (
                <DishCard
                  key={`${table.again} ${i}`}
                  recipe={recipe}
                  n={i + 1}
                  turned={turned.includes(id)}
                  picked={!!recipe && recipe === picked}
                  from={(places.length - 1) / 2 - i}
                  onTurn={() => turn(i)}
                />
              )
            })}
          </div>
          <div ref={below} className={cn('mt-6 text-center', picked && 'mx-auto max-w-lg rounded-2xl bg-card p-5')}>
            <div role="status">
              {picked ? <Picked key={picked.id} recipe={picked} /> : (
                <>
                  <p className="text-[0.9375rem] text-muted-foreground">{t('draw.hint', { n: pile.length })}</p>
                  {skips && <p className="mt-1.5 text-xs text-muted-foreground">{t('plan.randomSkips')}</p>}
                </>
              )}
            </div>
            {picked && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {pile.length > 1 && <Button type="button" variant="secondary" onClick={drawAgain}>{t('draw.again')}</Button>}
                <Button asChild><Link href={`/recipes/${picked.id}`}>{t('draw.view')}</Link></Button>
              </div>
            )}
          </div>
        </>
      )}
    </>
  )
}

// One card: on its face the recipe's photo, with its name on that. The recipe is
// behind it already, for the photo to be there by the time it's turned over; its
// name isn't, for nothing to give it away. That's in full below, so on the card its
// letters are no bigger than there's room for.
function DishCard({ recipe, n, turned, picked, from, onTurn }: {
  // None before they're dealt.
  recipe: LibraryRecipe | undefined
  n: number
  turned: boolean
  picked: boolean
  // How many cards to its right the middle is, where the pile lies.
  from: number
  onTurn: () => void
}) {
  const t = useT()
  return (
    <button
      type="button"
      aria-label={turned ? undefined : t('draw.card', { n })}
      aria-pressed={turned ? picked : undefined}
      onClick={onTurn}
      style={{ '--from': from } as CSSProperties}
      className={cn(
        'aspect-[5/7] w-1/3 max-w-44 rounded-xl transition-transform perspective-midrange outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-97 motion-reduce:transition-none',
        picked ? '-translate-y-1.5' : 'hover:-translate-y-1',
      )}
    >
      <span className={cn('relative block size-full transition-transform duration-500 transform-3d motion-reduce:transition-none', turned && 'rotate-y-180')}>
        <span className="absolute inset-0 overflow-hidden rounded-xl shadow-md backface-hidden">
          <CardBack className="size-full" />
        </span>
        <span
          className={cn(
            '@container absolute inset-0 grid grid-cols-1 rotate-y-180 overflow-hidden rounded-xl shadow-md backface-hidden *:[grid-area:1/1]',
            !turned && 'invisible', picked && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
          )}
        >
          {recipe && <RecipeThumb recipe={recipe} sizes="176px" art="size-10 -translate-y-4" className="min-h-0" />}
          {recipe && turned && (
            <span className="on-photo px-2.5 pb-2.5 text-left [--fade:min(2.5rem,32cqw)]">
              <span className="line-clamp-3 text-[min(0.9375rem,calc(15cqw+2px))] leading-tight font-bold wrap-anywhere">{recipe.title}</span>
            </span>
          )}
        </span>
      </span>
    </button>
  )
}

// The one they turned over, once the card is on its way round.
function Picked({ recipe }: { recipe: LibraryRecipe }) {
  const t = useT()
  const minutes = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  const about = [minutes > 0 && t('detail.min', { n: minutes }), recipe.ingredient_names.join(t('common.comma'))].filter(Boolean).join(' · ')
  return (
    <div className="animate-in delay-200 duration-300 fill-mode-backwards fade-in-0 motion-reduce:animate-none">
      <p className="text-sm text-muted-foreground">{t('draw.result')}</p>
      <h2 className="mt-1 line-clamp-3 text-2xl text-balance wrap-anywhere">{recipe.title}</h2>
      {about && <p className="mt-1 line-clamp-2 text-sm wrap-anywhere text-muted-foreground">{about}</p>}
    </div>
  )
}
