import { HeadingSkeleton, PageSkeleton, Shimmer } from '@/components/skeletons'

export default function Loading() {
  return (
    <PageSkeleton label="rooms.title" width="2xl">
      <HeadingSkeleton className="w-24" />
      <Shimmer className="mb-6 h-40 rounded-xl" />
      <Shimmer className="mb-3 h-7 w-28" />
      <div className="space-y-2">
        {Array.from({ length: 3 }, (_, i) => <Shimmer key={i} className="h-17 rounded-xl" />)}
      </div>
    </PageSkeleton>
  )
}
