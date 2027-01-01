import { PageSkeleton, SpinSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton width="3xl"><SpinSkeleton /></PageSkeleton>
}
