import { BottomNav } from '@/components/bottom-nav'
import { LoadingLabel } from '@/components/loading-label'
import { cn } from '@/lib/utils'

// Content-shaped loading UI. The point of these is that a navigation looks like
// the page filling in rather than the app blinking out: every skeleton mirrors
// the real screen's chrome (same nav bar, same max width, same grid) so nothing
// jumps when the server content swaps in.
//
// All of it is decoration — `LoadingLabel` carries the announcement, and the
// visuals are hidden from assistive tech. All but the bar at the foot of a
// phone's screen, which is the real one: it stays put from page to page, and
// still leads elsewhere while one loads.

export function Shimmer({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded bg-muted', className)} />
}

/** Mirrors <AppNav />: sticky, bordered, same max width and padding. */
export function NavSkeleton() {
  return (
    <header className="edge-to-edge sticky top-0 z-20 border-b bg-card/80 backdrop-blur">
      <div className="mx-auto flex h-15 max-w-5xl items-center justify-between gap-2 px-4">
        <Shimmer className="h-7 w-30" />
        <div className="flex items-center gap-2">
          <Shimmer className="hidden h-7 w-24 lg:block" />
          <Shimmer className="hidden h-7 w-20 lg:block" />
          <Shimmer className="size-7.5 rounded-full" />
          <Shimmer className="h-6.5 w-22 rounded-full mouse:w-18" />
          <Shimmer className="ml-2 size-7 rounded-md lg:hidden" />
        </div>
      </div>
    </header>
  )
}

/** Your own recipes, or a room's: what there is to eat today, the search, what narrows them down, and the recipes. */
export function LibrarySkeleton({ inRoom = false }: { inRoom?: boolean }) {
  return (
    <>
      {inRoom && <Shimmer className="mb-2 h-7 w-32 lg:mb-4 lg:h-8" />}
      <div className="mb-5 rounded-2xl border bg-card px-4 pt-1 pb-1.5">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Shimmer className="h-5 w-28" />
          <Shimmer className="h-4 w-14" />
        </div>
        <div className="flex items-center gap-3 py-2.5">
          <Shimmer className="size-13 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Shimmer className="h-3 w-10" />
            <Shimmer className="h-5 w-32 max-w-full" />
          </div>
          <Shimmer className="h-11 w-26 rounded-lg mouse:h-8" />
        </div>
      </div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Shimmer className="h-11 flex-1 rounded-lg sm:max-w-sm mouse:h-8" />
        <Shimmer className="h-11 w-13 rounded-lg sm:w-28 mouse:h-8" />
        <Shimmer className="h-11 w-30 rounded-lg mouse:h-8" />
      </div>
      <div className="mb-4 flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => <Shimmer key={i} className="h-10 w-20 shrink-0 rounded-full mouse:h-9" />)}
      </div>
      <RecipeGridSkeleton />
    </>
  )
}

/** The gradient banner at the top of the ingredients and the wheel. */
function HeroSkeleton() {
  return (
    <section className="mb-6 rounded-2xl bg-banner p-6">
      <Shimmer className="h-4 w-28 bg-primary-foreground/25" />
      <Shimmer className="mt-2 h-8 w-48 max-w-full bg-primary-foreground/25" />
      <Shimmer className="mt-2.5 h-4 w-64 max-w-full bg-primary-foreground/25" />
    </section>
  )
}

/** The ingredients at home, and what can be cooked with them. */
export function CookSkeleton() {
  return (
    <>
      <HeroSkeleton />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4 rounded-xl border bg-card p-4">
          <div className="flex h-11 items-start mouse:h-7"><Shimmer className="h-6 w-32" /></div>
          <div className="flex gap-2">
            <Shimmer className="h-11 flex-1 rounded-lg mouse:h-8" />
            <Shimmer className="h-11 w-24 rounded-lg mouse:h-8 mouse:w-18" />
          </div>
          <ChipsSkeleton widths={['w-24', 'w-28', 'w-20', 'w-24', 'w-16']} />
          <Shimmer className="h-4 w-56 max-w-full" />
        </div>
        <div>
          <Shimmer className="mb-3 h-7 w-32" />
          <div className="space-y-2">
            {Array.from({ length: 3 }, (_, i) => <Shimmer key={i} className="h-28 rounded-xl" />)}
          </div>
        </div>
      </div>
    </>
  )
}

/** The wheel that picks a recipe. */
export function SpinSkeleton() {
  return (
    <>
      <HeroSkeleton />
      <ChipsSkeleton widths={['w-24', 'w-16', 'w-16', 'w-20']} />
      <div className="mx-auto mt-6 max-w-sm">
        <Shimmer className="aspect-square w-full rounded-full" />
        <Shimmer className="mx-auto mt-6 h-12 w-40 rounded-lg mouse:h-9" />
      </div>
    </>
  )
}

function ChipsSkeleton({ widths }: { widths: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {widths.map((width, i) => <Shimmer key={i} className={cn('h-10 rounded-full mouse:h-9', width)} />)}
    </div>
  )
}

function RecipeGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border">
          <Shimmer className="h-40 rounded-none" />
          <div className="space-y-2 p-3">
            <Shimmer className="h-5 w-3/4" />
            <Shimmer className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function RowsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul className="space-y-0">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex items-center gap-3 border-b py-3">
          <Shimmer className="size-4 shrink-0 rounded-sm" />
          <Shimmer className="h-4 flex-1" />
          <Shimmer className="h-4 w-12 shrink-0" />
        </li>
      ))}
    </ul>
  )
}

/** The recipe form (new + edit): photo and name, the line to import by, what goes in, how it's made, and Save. */
export function FormSkeleton({ withImportBar = false }: { withImportBar?: boolean }) {
  return (
    <>
      <Shimmer className="mb-4 h-8 w-48 max-lg:hidden" />
      <div className="space-y-5">
        <div className="flex gap-3">
          <Shimmer className="size-20 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2 self-end">
            <Shimmer className="h-3.5 w-12" />
            <Shimmer className="h-11 rounded-lg mouse:h-8" />
          </div>
        </div>
        {withImportBar && <Shimmer className="h-13 rounded-xl mouse:h-11" />}
        <div className="space-y-2">
          <Shimmer className="my-2.5 h-6 w-20" />
          <Shimmer className="h-5 w-64 max-w-full" />
          {Array.from({ length: withImportBar ? 1 : 4 }, (_, i) => <Shimmer key={i} className="h-11.5 rounded-lg mouse:h-9.5" />)}
          <div className="h-11 mouse:h-8" />
        </div>
        <div className="space-y-2">
          <Shimmer className="h-6 w-20" />
          {Array.from({ length: withImportBar ? 1 : 3 }, (_, i) => <Shimmer key={i} className="h-11.5 rounded-lg mouse:h-9.5" />)}
          <div className="h-11 mouse:h-8" />
        </div>
        <Shimmer className="h-12.5 rounded-xl mouse:h-10.5" />
      </div>
      <div className="fixed inset-x-0 bottom-[calc(var(--foot)-var(--foot-most))] h-(--save-bar) border-t bg-card low:hidden" />
    </>
  )
}

/** The shopping list: what to add, how much is left to buy, and the rows by aisle. */
export function ShoppingListSkeleton({ inRoom = false }: { inRoom?: boolean }) {
  return (
    <>
      <Shimmer className={cn('h-7 w-48 lg:mb-4 lg:h-8', inRoom ? 'mb-2' : 'max-lg:hidden')} />
      <div className="space-y-3 lg:space-y-5">
        <div className="flex gap-2">
          <Shimmer className="h-11 flex-1 rounded-lg mouse:h-8" />
          <Shimmer className="h-11 w-24 rounded-lg mouse:h-8 mouse:w-18" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <Shimmer className="mr-auto h-4 w-20" />
            <Shimmer className="h-11 w-20 rounded-lg mouse:h-6 mouse:w-14" />
            <Shimmer className="h-11 w-27 rounded-lg mouse:h-6 mouse:w-20" />
          </div>
          <Shimmer className="mt-2 h-1.5 w-full rounded-full" />
        </div>
        <div className="space-y-3">
          <Shimmer className="h-7 w-20" />
          {Array.from({ length: 2 }, (_, g) => (
            <section key={g}>
              <Shimmer className="h-4 w-16" />
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="flex min-h-13 items-center gap-2 border-b mouse:min-h-11">
                  <Shimmer className="size-6 shrink-0 rounded-md mouse:size-4" />
                  <Shimmer className="ml-1 h-5 w-24" />
                  <Shimmer className="ml-auto h-10 w-32 rounded-lg mouse:h-7 mouse:w-25" />
                  <Shimmer className="ml-7 size-4" />
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

/** The week's plan: which week and what to do with it, then a row of meals for each day. */
export function WeekPlannerSkeleton({ inRoom = false }: { inRoom?: boolean }) {
  return (
    <>
      <Shimmer className={cn('h-7 w-40 lg:mb-4 lg:h-8', inRoom ? 'mb-1' : 'max-lg:hidden')} />
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
          <div className="grow"><Shimmer className="h-7 w-44" /></div>
          <Shimmer className="size-11 rounded-lg mouse:size-8" />
          <div className="grid w-full grid-cols-2 gap-2 sm:-order-1 sm:w-auto">
            <Shimmer className="h-11 rounded-lg sm:w-32 mouse:h-8" />
            <Shimmer className="h-11 rounded-lg sm:w-32 mouse:h-8" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 sm:gap-2">
          <div className="h-5" />
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] gap-1.5 sm:grid-cols-[4rem_repeat(3,minmax(0,1fr))] sm:gap-2">
              <Shimmer className="mx-2 my-3" />
              {Array.from({ length: 3 }, (_, j) => <Shimmer key={j} className="min-h-(--plan-row) rounded-[0.625rem]" />)}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/** Wraps a skeleton in the same nav + <main> shell every real page uses. */
const WIDTHS = { '2xl': 'max-w-2xl', '3xl': 'max-w-3xl', '5xl': 'max-w-5xl' } as const

export function PageSkeleton({
  children,
  width = '5xl',
  className,
}: {
  children: React.ReactNode
  width?: keyof typeof WIDTHS
  className?: string
}) {
  return (
    <>
      <LoadingLabel />
      <div aria-hidden="true">
        <NavSkeleton />
        <main className={cn('mx-auto px-4 py-6', WIDTHS[width], className)}>{children}</main>
      </div>
      <BottomNav loading />
    </>
  )
}
