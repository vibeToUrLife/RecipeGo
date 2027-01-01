'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Ellipsis, LoaderCircle, Pencil, Printer, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { removeRecipe } from '@/app/recipes/actions'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useT } from '@/components/i18n-provider'
import { LinkIcon } from '@/components/icons'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { attempt } from '@/lib/attempt'
import { useAfterMenu } from '@/lib/use-after-menu'
import { useRequest } from '@/lib/use-request'

// A recipe's ⋯, on its photo beside the heart: what's done to it now and then, out
// of the way of what it's opened for. Deleting it is set apart, and asks first.
export function RecipeMenu({ recipeId }: { recipeId: string }) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const [deleting, startDelete] = useRequest()
  const [onOpenChangeComplete, afterMenu] = useAfterMenu()

  async function share() {
    const url = `${window.location.origin}/recipes/${recipeId}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success(t('detail.shareCopied'))
    } catch {
      // Clipboard blocked: the link is shown, to be copied by hand.
      toast.message(t('detail.shareCopyManual'), { description: url })
    }
  }

  return (
    <>
      <DropdownMenu onOpenChangeComplete={onOpenChangeComplete}>
        <DropdownMenuTrigger
          disabled={deleting}
          aria-label={deleting ? t('detail.deleting') : t('common.more')}
          className="glass-light relative flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition after:absolute after:-inset-0.75 focus-visible:ring-3 focus-visible:ring-white mouse:size-9 print:hidden"
        >
          {deleting ? <LoaderCircle className="size-5 animate-spin" /> : <Ellipsis className="size-5" />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-48">
          <DropdownMenuItem render={<Link href={`/recipes/${recipeId}/edit`} />}><Pencil /> {t('common.edit')}</DropdownMenuItem>
          <DropdownMenuItem onClick={share}><LinkIcon className="size-4" /> {t('detail.share')}</DropdownMenuItem>
          <DropdownMenuItem title={t('print.hint')} onClick={() => afterMenu(() => window.print())}><Printer /> {t('print.recipe')}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => afterMenu(() => setAsking(true))}><Trash2 /> {t('common.delete')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('detail.deleteTitle')}
        body={t('detail.deleteBody')}
        confirm={<><Trash2 className="size-4" /> {t('detail.confirmDelete')}</>}
        onConfirm={() => startDelete(async () => { await attempt(() => removeRecipe(recipeId), t('detail.deleteFailed')) })}
      />
    </>
  )
}
