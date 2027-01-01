import { PageSkeleton, DrawSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton width="3xl"><DrawSkeleton /></PageSkeleton>
}
