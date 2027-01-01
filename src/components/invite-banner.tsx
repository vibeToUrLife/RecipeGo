'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { InviteActions } from '@/components/invite-actions'
import { useT } from '@/components/i18n-provider'
import { isWriting } from '@/lib/nav-pages'
import type { PendingInvite } from '@/lib/db-types'
import { cn } from '@/lib/utils'

// Says on every page that someone has invited you to their room, to be answered
// there and then. They only showed on the page of rooms, where nobody has a
// reason to look, and which still lists them all itself. Accepting leads to the
// room, so it waits while a recipe is being written. Where a phone's page starts
// with a photo, right under the header, there's just the mark on its menu.
export function InviteBanner({ invites, overPhoto = false }: { invites: PendingInvite[]; overPhoto?: boolean }) {
  const t = useT()
  const pathname = usePathname()
  const [first, ...more] = invites
  if (!first || pathname === '/rooms' || isWriting(pathname)) return null
  return (
    <section aria-label={t('rooms.pendingInvites')} className={cn('print:hidden', overPhoto && 'max-lg:hidden')}>
      <div className="mx-auto max-w-5xl px-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-card px-4 py-3">
          <p className="line-clamp-3 min-w-0 flex-1 basis-56 text-[0.9375rem]">
            {t('invite.from', { who: first.invited_by_name ?? t('push.someone'), room: first.room_name })}
          </p>
          <InviteActions key={first.id} inviteId={first.id} />
          {more.length > 0 && <Link href="/rooms" className="text-sm underline">{t('invite.more', { n: more.length })}</Link>}
        </div>
      </div>
    </section>
  )
}
