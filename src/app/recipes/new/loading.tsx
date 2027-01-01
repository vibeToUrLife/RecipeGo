import { FormSkeleton, PageSkeleton } from '@/components/skeletons'

export default function Loading() {
  return <PageSkeleton label="form.addRecipe" width="2xl"><FormSkeleton withImportBar /></PageSkeleton>
}
