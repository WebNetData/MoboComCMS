'use client'

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

const TranslationContext = createContext({ scope: null as string | null, target: '', edition: '', links: {} as Record<string, string> })
type EditionPaths = { path: string; links: Record<string, string> }
const PublicationLinks = createContext<EditionPaths | null>(null)
const RegisterLinks = createContext<(paths: EditionPaths | null) => void>(() => {})

export default function TranslationDocument({ scope, target, edition = '', links, children }: {
  edition?: string
  links?: Record<string, string>
  scope: string | null
  target: string
  children: ReactNode
}) {
  const value = useMemo(() => ({ scope, target, edition, links: links ?? {} }), [scope, target, edition, links])
  const [paths, setPaths] = useState<EditionPaths | null>(null)
  return <TranslationContext.Provider value={value}>
    <RegisterLinks.Provider value={setPaths}><PublicationLinks.Provider value={paths}>{children}</PublicationLinks.Provider></RegisterLinks.Provider>
  </TranslationContext.Provider>
}

export const useTranslationDocument = () => useContext(TranslationContext)
export const usePublicationLinks = () => useContext(PublicationLinks)

/** Register public alternatives even when the article streams after the header. */
export function EditionLinks({ links }: { links: Record<string, string> }) {
  const register = useContext(RegisterLinks)
  const path = usePathname()
  useEffect(() => {
    register({ path, links })
    return () => register(null)
  }, [links, path, register])
  return null
}
