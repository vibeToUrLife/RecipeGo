'use client'
import { useT } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

// Marks where invites wait for an answer: with how many there are or, where
// there's no room for a number, as a dot.
export function InvitesWaiting({ n, dot = false, className }: { n: number; dot?: boolean; className?: string }) {
  const t = useT()
  if (!n) return null
  return (
    <span
      role="img"
      aria-label={t('invite.waiting', { n })}
      className={cn('shrink-0 rounded-full bg-destructive', dot ? 'size-2.5' : 'px-1.5 text-xs/[1.25rem] font-semibold text-background', className)}
    >
      {!dot && n}
    </span>
  )
}
