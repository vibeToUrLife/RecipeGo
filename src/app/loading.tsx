import { LibrarySkeleton, PageSkeleton } from '@/components/skeletons'

// Fallback for any segment without its own loading.tsx. Shaped like the recipe
// library, which is where most navigations land.
export default function Loading() {
  return <PageSkeleton label="nav.myRecipes"><LibrarySkeleton /></PageSkeleton>
}
