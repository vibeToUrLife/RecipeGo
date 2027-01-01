'use client'
import { refreshPageAction } from '@/app/actions'
import { useLocale, useT } from '@/components/i18n-provider'
import { attempt } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import type { Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

// What goes on to another language.
export function useChooseLanguage(): (next: Locale) => void {
  const locale = useLocale()
  const t = useT()
  const [, start] = useRequest()
  return (next) => {
    if (next === locale) return
    // 1 year; the page comes back from the server in the new language.
    document.cookie = `locale=${next}; path=/; max-age=31536000; samesite=lax`
    start(async () => {
      await attempt(refreshPageAction, t('common.errorRetry'))
    })
  }
}

// In a computer's header, and on the page to sign in. A phone has it in its menu
// (MobileMenu).
export function LanguageSwitcher() {
  const locale = useLocale()
  const t = useT()
  const choose = useChooseLanguage()

  // Each is 44px either way for a finger, which reaches above and below what
  // shows; with big letters on a narrow phone, as wide as its name.
  const base = 'relative min-w-11 rounded-full px-2.5 py-1 text-[0.8125rem] font-medium whitespace-nowrap outline-none transition-colors after:absolute after:-inset-y-2.5 after:inset-x-0 focus-visible:ring-3 focus-visible:ring-ring/50 mouse:min-w-0 mouse:text-xs mouse:after:inset-0'
  const active = 'bg-primary text-primary-foreground'
  const idle = 'text-muted-foreground hover:text-foreground'

  return (
    <div className="flex shrink-0 rounded-full bg-secondary p-0.5" role="group" aria-label={t('lang.switcherLabel')}>
      <button type="button" onClick={() => choose('en')} className={cn(base, locale === 'en' ? active : idle)} aria-pressed={locale === 'en'}>
        EN
      </button>
      <button type="button" onClick={() => choose('zh')} className={cn(base, locale === 'zh' ? active : idle)} aria-pressed={locale === 'zh'}>
        中文
      </button>
    </div>
  )
}
