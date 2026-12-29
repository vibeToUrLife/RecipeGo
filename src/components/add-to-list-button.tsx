'use client'
import { useRouter } from 'next/navigation'
import { addToListAction } from '@/app/shopping-list/actions'
import { attempt } from '@/lib/attempt'
import { listPath } from '@/lib/nav-pages'
import { keepForOffline } from '@/lib/offline-list'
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
      className="h-auto min-h-8 w-full py-1 whitespace-normal"
      disabled={pending}
      onClick={() => start(async (stillHere) => {
        if (!(await attempt(() => addToListAction(recipeId, servings), t('detail.addToListFailed')))) return
        toast.success(t('detail.addedToList'))
        // The list asks for a copy of it to be kept as it's opened. Not opened, it
        // still has to be there in the shop.
        const list = listPath(recipeRoomId)
        if (!stillHere()) return keepForOffline(list)
        onAdded?.()
        router.push(list)
      })}
    >
      <CartIcon />
      {pending ? t('detail.addingToList') : t('detail.addToList')}
    </Button>
  )
}
