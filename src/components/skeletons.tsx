import type { ComponentProps, ReactNode } from 'react'
import { BottomNav } from '@/components/bottom-nav'
import { HeaderBar } from '@/components/header-bar'
import { LoadingLabel } from '@/components/loading-label'
import { MobileMenu } from '@/components/mobile-menu'
import { PageIntro, PageTitle } from '@/components/page-title'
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

export function Shimmer({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('animate-pulse rounded-md bg-shimmer', className)} {...props} />
}

/** The header of <AppNav />, with the page's own name already. It stays as it is, but for the rooms, and works again with the page. */
function NavSkeleton(page: { title?: ReactNode; overPhoto?: boolean }) {
  return (
    <HeaderBar
      inert
      {...page}
      links={<><Shimmer className="h-8 w-24 rounded-3xl" /><Shimmer className="h-8 w-20 rounded-3xl" /></>}
      menu={<MobileMenu rooms={[]} />}
    />
  )
}

/** Your own recipes, or a room's: what there is to eat today, the search, what narrows them down, and the recipes. */
export function LibrarySkeleton({ inRoom = false }: { inRoom?: boolean }) {
  return (
    <>
      {inRoom && <HeadingSkeleton className="w-40" />}
      <div className="mb-6">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Shimmer className="h-6 w-28" />
          <Shimmer className="h-4 w-16" />
        </div>
        <Shimmer className="mt-0.5 h-54 rounded-2xl" />
      </div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Shimmer className="h-11 flex-1 rounded-lg sm:max-w-sm mouse:h-9" />
        <div className="flex gap-2">
          <Shimmer className="h-11 w-11 rounded-3xl sm:w-28 mouse:h-9" />
          <Shimmer className="h-11 w-32 rounded-3xl mouse:h-9" />
        </div>
      </div>
      <div className="mb-4 flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => <Shimmer key={i} className="h-10 w-20 shrink-0 rounded-full mouse:h-9" />)}
      </div>
      <RecipeGridSkeleton />
    </>
  )
}

/** The ingredients at home, and what can be cooked with them. `intro`: as PageIntro has it. */
export function CookSkeleton({ intro }: { intro: string }) {
  return (
    <>
      <HeadingSkeleton className="w-40" />
      <PageIntro label={intro} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4 rounded-xl bg-card p-4">
          <div className="flex h-11 items-center mouse:h-8"><Shimmer className="h-6 w-32" /></div>
          <div className="flex gap-2">
            <Shimmer className="h-11 flex-1 rounded-lg mouse:h-9" />
            <Shimmer className="h-11 w-24 rounded-3xl mouse:h-9 mouse:w-20" />
          </div>
          <ChipsSkeleton widths={['w-24', 'w-28', 'w-20', 'w-24', 'w-16']} />
          <Shimmer className="h-4 w-56 max-w-full" />
        </div>
        <div>
          <Shimmer className="mb-3 h-7 w-32" />
          <div className="space-y-2">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex gap-3 rounded-xl bg-card p-3">
                <Shimmer className="size-20 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2.5 pt-0.5">
                  <Shimmer className="h-5 w-2/3" />
                  <Shimmer className="h-4 w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

/** The cards, face down, one of which decides what there is to eat. */
export function DrawSkeleton() {
  return (
    <>
      <HeadingSkeleton className="w-40" />
      <PageIntro label="draw.subtitle" />
      <ChipsSkeleton widths={['w-24', 'w-16', 'w-16', 'w-20']} />
      <div className="mt-6 flex justify-center gap-3 sm:gap-4">
        {Array.from({ length: 3 }, (_, i) => <Shimmer key={i} className="aspect-[5/7] w-1/3 max-w-44 rounded-xl" />)}
      </div>
      <Shimmer className="mx-auto mt-6 h-5 w-64 max-w-full" />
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

/** The page's name, where it's on the page itself (PageHeading). */
export function HeadingSkeleton({ className }: { className: string }) {
  return <Shimmer className={cn('mb-5 h-9 max-w-full max-lg:hidden', className)} />
}

function RecipeGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
      {Array.from({ length: count }, (_, i) => <Shimmer key={i} className="h-54 rounded-xl" />)}
    </div>
  )
}

/** The recipe form (new + edit): photo and name, the line to import by, what goes in, how it's made, and Save. */
export function FormSkeleton({ withImportBar = false }: { withImportBar?: boolean }) {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} className="h-11 rounded-lg bg-card mouse:h-9" />)
  return (
    <>
      <HeadingSkeleton className="w-48" />
      <div className="space-y-5">
        <div className="flex gap-3">
          <div className="size-20 shrink-0 rounded-xl bg-card" />
          <div className="flex-1 space-y-2 self-end">
            <Shimmer className="h-3.5 w-12" />
            <div className="h-11 rounded-lg bg-card mouse:h-9" />
          </div>
        </div>
        {withImportBar && <div className="h-12 rounded-xl bg-card mouse:h-10" />}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Shimmer className="h-6 w-16" />
            <div className="h-11 w-44 rounded-3xl bg-card mouse:h-9" />
          </div>
          <Shimmer className="h-5 w-64 max-w-full" />
          <div className="space-y-1.5">{rows(withImportBar ? 1 : 4)}<div className="h-11 mouse:h-9" /></div>
        </div>
        <div className="space-y-2">
          <Shimmer className="h-7 w-16" />
          {rows(withImportBar ? 1 : 3)}
          <div className="h-11 mouse:h-9" />
        </div>
        <div className="h-12 rounded-xl bg-card mouse:h-10" />
      </div>
      <div className="foot-fade fixed inset-x-0 bottom-[calc(var(--foot)-var(--foot-most))] h-(--save-bar) low:hidden">
        <div className="mx-auto flex max-w-2xl justify-end px-4"><Shimmer className="h-12 w-47.5 rounded-3xl mouse:h-9 mouse:w-40" /></div>
      </div>
    </>
  )
}

/** The shopping list: what to add, how much is left to buy, and the rows by aisle. */
export function ShoppingListSkeleton() {
  return (
    <>
      <HeadingSkeleton className="w-48" />
      <div className="space-y-3 lg:space-y-5">
        <div className="flex gap-2">
          <Shimmer className="h-11 flex-1 rounded-lg mouse:h-9" />
          <Shimmer className="h-11 w-24 rounded-3xl mouse:h-9 mouse:w-20" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <Shimmer className="mr-auto h-4 w-20" />
            <Shimmer className="h-11 w-20 rounded-3xl mouse:h-7 mouse:w-16" />
            <Shimmer className="h-11 w-27 rounded-3xl mouse:h-7 mouse:w-20" />
          </div>
          <Shimmer className="mt-2 h-2 rounded-full" />
        </div>
        <div className="space-y-3 pt-1">
          <Shimmer className="h-7 w-16" />
          {Array.from({ length: 2 }, (_, g) => (
            <section key={g} className="space-y-1.5">
              <Shimmer className="h-5 w-14" />
              <div className="rounded-xl bg-card px-3.5 py-1">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="flex min-h-13 items-center gap-2 border-b last:border-0 mouse:min-h-11">
                    <Shimmer className="size-6 shrink-0 rounded-full mouse:size-5" />
                    <Shimmer className="ml-1 h-5 w-20" />
                    <Shimmer className="ml-auto h-10 w-31 rounded-full mouse:h-7 mouse:w-25" />
                    <Shimmer className="ml-7 size-4" />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

/** The week's plan: which week and what to do with it, then a row of meals for each day. */
export function WeekPlannerSkeleton() {
  return (
    <>
      <HeadingSkeleton className="w-40" />
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
          <div className="grow"><Shimmer className="h-7 w-44" /></div>
          <Shimmer className="size-11 rounded-3xl mouse:size-9" />
          <div className="grid w-full grid-cols-2 gap-2 sm:-order-1 sm:w-auto">
            <Shimmer className="h-11 rounded-3xl sm:w-32 mouse:h-9" />
            <Shimmer className="h-11 rounded-3xl sm:w-32 mouse:h-9" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 sm:gap-2">
          <div className="h-5" />
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] gap-1.5 sm:grid-cols-[4rem_repeat(3,minmax(0,1fr))] sm:gap-2">
              <Shimmer className="mx-2 my-3" />
              {Array.from({ length: 3 }, (_, j) => <Shimmer key={j} className="min-h-(--plan-row) rounded-md" />)}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

const WIDTHS = { '2xl': 'max-w-2xl', '3xl': 'max-w-3xl', '5xl': 'max-w-5xl' } as const

/** Wraps a skeleton in the same nav + <main> shell every real page uses. `label`: what the page is, as PageTitle has it. Or it starts with a photo under the header, and sees to its own margins. */
export function PageSkeleton({
  children,
  label,
  overPhoto = false,
  width = '5xl',
}: {
  children: ReactNode
  label?: string
  overPhoto?: boolean
  width?: keyof typeof WIDTHS
}) {
  return (
    <>
      <LoadingLabel />
      <div aria-hidden="true">
        <NavSkeleton title={!overPhoto && <PageTitle label={label} loading />} overPhoto={overPhoto} />
        <main className={overPhoto ? undefined : cn('mx-auto px-4 pt-2 pb-6 lg:pt-6', WIDTHS[width])}>{children}</main>
      </div>
      <BottomNav loading />
    </>
  )
}
