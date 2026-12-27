import '@/app/ticket-center.css'
import '@/app/journal-design.css'
import '@/app/journal-post-styles.css'
import '@/app/forum.css'
import '@/app/shipping.css'
import '@/app/journal-liona.css'
import '@/app/store-pro.css'
import '@/app/store-shop.css'
import '@/app/store-cards.css'
import '@/app/celebrities.css'
import '@/app/admin-uploads.css'
import '@/app/community.css'
import '@/app/store-marketing.css'
import '@/app/dashboard-tidy.css'
import '@/app/auth.css'
import '@/app/store-admin.css'
import '@/app/server-panel.css'
import '@/app/dashboard-shell.css'
import '@/app/workspace-shell.css'
import '@/app/official-invoice.css'
import '@/app/invoice-desk.css'
import '@/app/marketplace.css'
import '@/app/formbuilder.css'
import '@/app/forms-pro.css'
import { automaticDraftLocales } from '@/modules/content/server/translations/editions'
import { Suspense, type ReactNode } from 'react'
import { getSiteConfig } from '@/modules/site/config/store'
import { resolveSectionThemeForRender } from '@/modules/packages/server/section-themes'
import AdminLayout from './AdminLayout'

export default async function Layout({ children }: { children: ReactNode }) {
  const [sectionTheme, draftLocales] = await Promise.all([
    getSiteConfig().then(site => resolveSectionThemeForRender(site, 'admin')),
    automaticDraftLocales().catch(() => []),
  ])
  return <Suspense fallback={null}><AdminLayout sectionTheme={sectionTheme} draftLocales={draftLocales}>{children}</AdminLayout></Suspense>
}
