import { FormSkeleton, PageSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton label="form.editRecipe" width="2xl"><FormSkeleton /></PageSkeleton>
}
