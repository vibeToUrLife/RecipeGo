import { LoadingLabel } from '@/components/loading-label'
import { Shimmer } from '@/components/skeletons'

export default function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <LoadingLabel />
      <Shimmer className="h-56 w-full max-w-sm rounded-xl" />
    </main>
  )
}
