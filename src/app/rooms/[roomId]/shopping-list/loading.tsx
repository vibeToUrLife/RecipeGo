import { PageSkeleton, ShoppingListSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton label="nav.shoppingList" width="2xl"><ShoppingListSkeleton /></PageSkeleton>
}
