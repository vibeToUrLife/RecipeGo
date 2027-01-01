'use client'
import { Trash2 } from 'lucide-react'
import { removeRecipe } from '@/app/recipes/actions'
import { ConfirmButton } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'

export function DeleteRecipeButton({ recipeId }: { recipeId: string }) {
  const t = useT()
  return (
    <ConfirmButton
      variant="destructive"
      size="sm"
      title={t('detail.deleteTitle')}
      body={t('detail.deleteBody')}
      confirm={<><Trash2 className="size-4" /> {t('detail.confirmDelete')}</>}
      action={() => removeRecipe(recipeId)}
      failed={t('detail.deleteFailed')}
      busy={t('detail.deleting')}
    >
      <Trash2 className="size-4" /> {t('common.delete')}
    </ConfirmButton>
  )
}
