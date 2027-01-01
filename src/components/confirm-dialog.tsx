'use client'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useT } from '@/components/i18n-provider'
import { attempt, type Answer } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'

// Asks before something that can't be undone, in a pop-up of its own rather
// than by turning the button into another one under the same finger.
export function ConfirmDialog({ open, onOpenChange, title, body, confirm, cancel, onConfirm }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  body: ReactNode
  confirm: ReactNode
  cancel?: string
  onConfirm: () => void
}) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap justify-end gap-2">
          {/* Focus lands on the safe choice, so Enter backs out. */}
          <Button type="button" variant="secondary" autoFocus onClick={() => onOpenChange(false)}>
            {cancel ?? t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
          >
            {confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// A button for something that can't be undone: it asks first (as above), then
// runs the action, saying so (`failed`, or in the action's own words) if that
// doesn't work out.
export function ConfirmButton({ title, body, confirm, action, failed, busy, children, ...button }: {
  title: string
  body: ReactNode
  confirm: ReactNode
  action: () => Promise<Answer>
  failed: string
  // The button's words while the action runs.
  busy: string
  children: ReactNode
} & Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) {
  const [asking, setAsking] = useState(false)
  const [pending, start] = useRequest()
  return (
    <>
      <Button type="button" {...button} disabled={pending} onClick={() => setAsking(true)}>
        {pending ? busy : children}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={title}
        body={body}
        confirm={confirm}
        onConfirm={() => start(async () => { await attempt(action, failed) })}
      />
    </>
  )
}
