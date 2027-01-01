import { PageSkeleton, ShoppingListSkeleton } from '@/components/skeletons'

export default function Loading() {
  return (
    <PageSkeleton width="2xl" className="py-4 lg:py-6">
      <ShoppingListSkeleton inRoom />
    </PageSkeleton>
  )
}
