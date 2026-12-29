'use client'
import { useRouter } from 'next/navigation'
import { addToListAction } from '@/app/shopping-list/actions'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useT } from '@/components/i18n-provider'
import { CartIcon } from '@/components/icons'

export function AddToListButton({
  recipeId,
  servings,
  recipeRoomId,
  onAdded,
}: {
  recipeId: string
  servings: number
  recipeRoomId?: string | null
  // Callers that render this inside a modal use it to dismiss themselves, so
  // the dialog doesn't sit over the shopping list we're about to navigate to.
  onAdded?: () => void
}) {
  const t = useT()
  const [pending, start] = useRequest()
  const router = useRouter()
  return (
    <Button
      className="w-full"
      disabled={pending}
      onClick={() => start(async (stillHere) => {
        if (!(await attempt(() => addToListAction(recipeId, servings), t('detail.addToListFailed')))) return
        toast.success(t('detail.addedToList'))
        if (!stillHere()) return
        onAdded?.()
        router.push(recipeRoomId ? `/rooms/${recipeRoomId}/shopping-list` : '/shopping-list')
      })}
    >
      <CartIcon />
      {pending ? t('detail.addingToList') : t('detail.addToList')}
    </Button>
  )
}
