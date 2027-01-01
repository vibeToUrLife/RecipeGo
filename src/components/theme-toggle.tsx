'use client'
import { useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'
import { Sun, Moon } from 'lucide-react'
import { useT } from '@/components/i18n-provider'

const emptySubscribe = () => () => {}

// Whether the page is dark, and what changes it to the other. It's light until
// mounted, so the server and first client render match (the theme is only known
// on the client). useSyncExternalStore reports "not mounted" during SSR and the
// hydration render, then "mounted" — hydration-safe with no setState in an effect.
export function useDark(): [dark: boolean, flip: () => void] {
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const dark = mounted && resolvedTheme === 'dark'
  return [dark, () => setTheme(dark ? 'light' : 'dark')]
}

// In a computer's header. A phone has it in its menu (MobileMenu).
export function ThemeToggle() {
  const t = useT()
  const [dark, flip] = useDark()
  return (
    <button
      type="button"
      aria-label={t('theme.toggle')}
      title={t('theme.toggle')}
      onClick={flip}
      className="relative flex items-center rounded-full bg-secondary p-2 text-muted-foreground outline-none transition-colors after:absolute after:-inset-1.5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 mouse:after:inset-0"
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  )
}
