import { PageSkeleton, Shimmer } from '@/components/skeletons'

export default function Loading() {
  return (
    <PageSkeleton width="3xl">
      <Shimmer className="mb-3.5 h-56 rounded-2xl sm:h-80" />
      <div className="flex gap-2">
        <div className="flex-1"><Shimmer className="mt-1.5 h-8 w-2/3" /></div>
        <Shimmer className="size-11 rounded-full mouse:size-9" />
        <Shimmer className="size-11 rounded-lg mouse:size-9" />
      </div>
      <Shimmer className="mt-1.5 h-4 w-40" />
      {/* What's pinned to the foot of a phone's screen, and its place on a computer. */}
      <div
        data-action-bar
        className="my-4 pinned:fixed pinned:inset-x-0 pinned:bottom-[calc(var(--foot)+var(--bottom-nav))] pinned:z-14 pinned:my-0 pinned:border-t pinned:bg-card pinned:px-4 pinned:py-2.5"
      >
        <div className="mx-auto flex max-w-3xl gap-2.5">
          <Shimmer className="h-11 w-21 rounded-lg mouse:h-8" />
          <Shimmer className="h-11 w-21 rounded-lg mouse:h-8" />
          <Shimmer className="h-11 flex-1 rounded-lg mouse:h-8 lg:max-w-56" />
        </div>
      </div>
      <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-[40%_1fr]">
        {[6, 4].map((rows) => (
          <section key={rows}>
            <div className="mb-1 flex h-11 items-center mouse:h-8"><Shimmer className="h-5 w-16" /></div>
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="flex h-11.5 items-center border-b"><Shimmer className="h-5 w-full" /></div>
            ))}
          </section>
        ))}
      </div>
    </PageSkeleton>
  )
}
