import { LibrarySkeleton, PageSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton><LibrarySkeleton inRoom /></PageSkeleton>
}
