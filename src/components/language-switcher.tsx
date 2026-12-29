'use client'
import { refreshPageAction } from '@/app/actions'
import { useLocale, useT } from '@/components/i18n-provider'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import type { Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function LanguageSwitcher() {
  const locale = useLocale()
  const t = useT()
  const [, start] = useRequest()

  function choose(next: Locale) {
    if (next === locale) return
    // 1 year; the page comes back from the server in the new language.
    document.cookie = `locale=${next}; path=/; max-age=31536000; samesite=lax`
    start(async () => {
      await attempt(refreshPageAction, t('common.errorRetry'))
    })
  }

  const base = 'px-1.5 py-1 text-xs whitespace-nowrap transition sm:px-2'
  const active = 'bg-primary text-primary-foreground'
  const idle = 'text-muted-foreground hover:text-foreground'

  return (
    <div className="flex shrink-0 overflow-hidden rounded-full border" role="group" aria-label={t('lang.switcherLabel')}>
      <button type="button" onClick={() => choose('en')} className={cn(base, locale === 'en' ? active : idle)} aria-pressed={locale === 'en'}>
        EN
      </button>
      <button type="button" onClick={() => choose('zh')} className={cn(base, locale === 'zh' ? active : idle)} aria-pressed={locale === 'zh'}>
        中文
      </button>
    </div>
  )
}
