'use client'

import { SessionContext, SessionProvider, type SessionContextValue } from 'next-auth/react'
import { useEffect } from 'react'
import { useTranslationDocument } from '@/i18n/TranslationDocument'
import SessionIdentityRefresh from '@/modules/identity/client/SessionIdentityRefresh'

const translatedGuestSession: SessionContextValue = {
  data: null,
  status: 'unauthenticated',
  update: async () => null,
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const { scope, target } = useTranslationDocument()
  const translatedGuest = scope === 'public' && Boolean(target)
  useEffect(() => {
    if (!translatedGuest) return
    // NextAuth v4 broadcasts a session refresh via storage. Recheck the
    // cookie in a new document before giving a translated tab member data.
    const refreshDocument = (event: StorageEvent) => {
      if (event.key !== 'nextauth.message' || !event.newValue) return
      try {
        if (JSON.parse(event.newValue)?.event === 'session') window.location.reload()
      } catch { /* ignore unrelated storage values */ }
    }
    window.addEventListener('storage', refreshDocument)
    return () => window.removeEventListener('storage', refreshDocument)
  }, [translatedGuest])
  if (translatedGuest) return <SessionContext.Provider value={translatedGuestSession}>{children}</SessionContext.Provider>
  return <SessionProvider><SessionIdentityRefresh />{children}</SessionProvider>
}
