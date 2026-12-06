import { Suspense, type ReactNode } from 'react'
import { getSiteConfig } from '@/modules/site/config/store'
import { resolveSectionThemeForRender } from '@/modules/packages/server/section-themes'
import AdminLayout from './AdminLayout'

export default async function Layout({ children }: { children: ReactNode }) {
  const sectionTheme = await resolveSectionThemeForRender(await getSiteConfig(), 'admin')
  return <Suspense fallback={null}><AdminLayout sectionTheme={sectionTheme}>{children}</AdminLayout></Suspense>
}
