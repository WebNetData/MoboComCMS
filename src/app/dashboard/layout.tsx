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
