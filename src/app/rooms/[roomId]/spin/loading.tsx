import { DrawSkeleton, PageSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton label="draw.button" width="3xl"><DrawSkeleton /></PageSkeleton>
}
