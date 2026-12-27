import '@/app/ticket-center.css'
import '@/app/shipping.css'
import '@/app/store-pro.css'
import '@/app/store-shop.css'
import '@/app/store-cards.css'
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
import type { ReactNode } from 'react'
import AccountShell from './AccountShell'
import DesignSurface from '@/components/content/builder/DesignSurface'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { getPublicSiteConfig } from '@/modules/site/config/store'

/** Design changes presentation around the real account routes; auth/navigation/actions stay with their owner. */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const [locale, appearance, site] = await Promise.all([getServerLocale(), getServerTheme(), getPublicSiteConfig()])
  return <SectionThemeScope target="account" site={site} appearance={appearance} className="account-theme-scope">
    <AccountShell><DesignSurface design={{surface:'account',entryId:0}} locale={locale}>{children}</DesignSurface></AccountShell>
  </SectionThemeScope>
}
