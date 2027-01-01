import { CookSkeleton, PageSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton label="nav.ingredients"><CookSkeleton intro="cook.introRoom" /></PageSkeleton>
}
