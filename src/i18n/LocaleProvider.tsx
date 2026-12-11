'use client'

import { createContext, useContext, useMemo } from 'react'
import { type Locale, type Dict } from './dictionaries'
import { dict, dirOf } from './config'

interface LocaleCtx {
  locale: Locale
  dir: 'rtl' | 'ltr'
  t: Dict
}

const Ctx = createContext<LocaleCtx>({ locale: 'en', dir: 'ltr', t: dict('en') })

export function LocaleProvider({ locale, direction, children }: { locale: Locale; direction?: 'ltr' | 'rtl'; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, dir: direction || dirOf(locale), t: dict(locale) }), [locale, direction])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useI18n() {
  return useContext(Ctx)
}
