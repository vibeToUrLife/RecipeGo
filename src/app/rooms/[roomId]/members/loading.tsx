import { HeadingSkeleton, PageSkeleton, Shimmer } from '@/components/skeletons'

export default function Loading() {
  return (
    <PageSkeleton label="rooms.members" width="2xl">
      <HeadingSkeleton className="w-64" />
      <Shimmer className="mb-6 h-44 rounded-xl" />
      <Shimmer className="h-64 rounded-xl" />
    </PageSkeleton>
  )
}
