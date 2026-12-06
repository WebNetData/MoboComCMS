'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'

const TranslationContext = createContext({ scope: null as string | null, target: '' })

export default function TranslationDocument({ scope, target, children }: {
  scope: string | null
  target: string
  children: ReactNode
}) {
  const value = useMemo(() => ({ scope, target }), [scope, target])
  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>
}

export const useTranslationDocument = () => useContext(TranslationContext)
