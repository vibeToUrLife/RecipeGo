'use client'
import { useState, useTransition } from 'react'
import { unstable_rethrow } from 'next/navigation'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import { removeRecipe } from '@/app/recipes/actions'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'

export function DeleteRecipeButton({ recipeId }: { recipeId: string }) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const [pending, start] = useTransition()

  function remove() {
    start(async () => {
      try {
        await removeRecipe(recipeId)
      } catch (e) {
        unstable_rethrow(e) // on to the list it was in
        toast.error(t('detail.deleteFailed'))
      }
    })
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setAsking(true)}>
        {pending ? t('detail.deleting') : t('common.delete')}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('detail.deleteTitle')}
        body={t('detail.deleteBody')}
        confirm={<><Trash2 className="size-4" /> {t('detail.confirmDelete')}</>}
        onConfirm={remove}
      />
    </>
  )
}
