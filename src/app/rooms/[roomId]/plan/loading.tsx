import { PageSkeleton, WeekPlannerSkeleton } from '@/components/skeletons'

export default function Loading() {
  return (
    <PageSkeleton width="3xl" className="py-4 lg:py-6">
      <WeekPlannerSkeleton inRoom />
    </PageSkeleton>
  )
}
