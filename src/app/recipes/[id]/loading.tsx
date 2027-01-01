import { ActionBar } from '@/components/action-bar'
import { PageSkeleton, Shimmer } from '@/components/skeletons'

export default function Loading() {
  return (
    <PageSkeleton overPhoto>
      <div className="lg:mx-auto lg:max-w-3xl lg:px-4 lg:pt-6">
        <Shimmer className="bleed h-80 rounded-none supports-[height:1svh]:h-[min(25rem,50svh)] max-lg:-mt-15 lg:rounded-2xl" />
        <div className="mx-auto max-w-3xl px-4 pt-3 pb-6 lg:px-0">
          <ActionBar>
            <Shimmer className="h-11 w-23 rounded-3xl mouse:h-9" />
            <Shimmer className="h-11 w-23 rounded-3xl mouse:h-9" />
            <Shimmer className="h-11 flex-1 rounded-3xl mouse:h-9 lg:max-w-56" />
          </ActionBar>
          <div className="@container mt-2">
            <div className="grid gap-x-8 gap-y-6 @min-[38rem]:grid-cols-[40%_1fr]">
              {[6, 4].map((rows) => (
                <section key={rows}>
                  <div className="mb-1.5 flex h-11 items-center mouse:h-9"><Shimmer className="h-6 w-16" /></div>
                  <Shimmer className="rounded-xl" style={{ height: `${rows * 3}rem` }} />
                </section>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PageSkeleton>
  )
}
