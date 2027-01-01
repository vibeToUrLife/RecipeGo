'use client'
import { toast } from 'sonner'
import { addSamplesAction, removeSamplesAction } from '@/app/recipes/actions'
import { useT } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'

// Puts a few sample recipes in an empty library, for somebody new to try things
// out with. The button goes as they come, so what's said, and the way back, is
// in a toast.
export function AddSamplesButton() {
  const t = useT()
  const [pending, start] = useRequest()

  const undo = (ids: string[]) => start(async () => {
    // With no signal, say: there to be tried again.
    if (!(await attempt(() => removeSamplesAction(ids), t('common.errorRetry')))) added(ids)
  })
  const added = (ids: string[]) => toast.success(t('home.samplesAdded', { n: ids.length }), {
    duration: 10_000,
    action: { label: t('common.undo'), onClick: () => undo(ids) },
  })
  const add = () => start(async () => {
    const answer = await attempt(addSamplesAction, t('common.errorRetry'))
    if (answer?.ids?.length) added(answer.ids)
  })

  return (
    <Button type="button" variant="secondary" disabled={pending} onClick={add}>
      {t(pending ? 'home.addingSamples' : 'home.addSamples')}
    </Button>
  )
}
