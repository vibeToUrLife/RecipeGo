import { PageSkeleton, LibrarySkeleton } from '@/components/skeletons'

export default function Loading() {
  return (
    <PageSkeleton className="py-4 lg:py-6">
      <LibrarySkeleton inRoom />
    </PageSkeleton>
  )
}
