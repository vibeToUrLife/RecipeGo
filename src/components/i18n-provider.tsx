'use client'
import { createContext, useCallback, useContext } from 'react'
import { translate, type Locale } from '@/lib/i18n'

const LocaleContext = createContext<Locale>('en')

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useLocale(): Locale {
  return useContext(LocaleContext)
}

// Translator for client components. The same one for as long as the language is:
// an effect that goes by it (recipe-view-dialog.tsx's) would run after every
// render otherwise, and one that asks the server for something, without end.
export function useT(): (key: string, vars?: Record<string, string | number>) => string {
  const locale = useContext(LocaleContext)
  return useCallback((key, vars) => translate(locale, key, vars), [locale])
}
