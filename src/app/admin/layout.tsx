import { automaticDraftLocales } from '@/modules/content/server/translations/editions'
import { Suspense, type ReactNode } from 'react'
import { getSiteConfig } from '@/modules/site/config/store'
import { resolveSectionThemeForRender } from '@/modules/packages/server/section-themes'
import AdminLayout from './AdminLayout'

export default async function Layout({ children }: { children: ReactNode }) {
  const sectionTheme = await resolveSectionThemeForRender(await getSiteConfig(), 'admin')
  const draftLocales = await automaticDraftLocales().catch(() => [])
  return <Suspense fallback={null}><AdminLayout sectionTheme={sectionTheme} draftLocales={draftLocales}>{children}</AdminLayout></Suspense>
}
