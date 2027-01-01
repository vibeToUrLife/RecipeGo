import { PageSkeleton, WeekPlannerSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton label="nav.plan" width="3xl"><WeekPlannerSkeleton /></PageSkeleton>
}
