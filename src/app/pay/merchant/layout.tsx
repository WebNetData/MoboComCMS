import '@/app/ticket-center.css'
import '@/app/dashboard-tidy.css'
import '@/app/store-admin.css'
import type { Metadata } from 'next'
import { requestMerchantAccess } from '@/components/pay/merchant-entry'
import { PayRestricted } from '@/components/pay/pay-public'
import MerchantShell from '@/components/pay/merchant-shell'
import styles from '@/components/pay/MerchantShell.module.css'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { requireModule } from '@/extensions/server/modules'
export const metadata: Metadata = { title: 'پنل پذیرندگان موبوکام‌پی', robots: { index: false, follow: false } }
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireModule('mobocom-pay')
  const access = await requestMerchantAccess()
  if (access.status !== 'ACTIVE') return <PayRestricted status={access.status} />
  const [locale, appearance, site] = await Promise.all([getServerLocale(), getServerTheme(), getPublicSiteConfig()])
  return <SectionThemeScope target="pay-merchant" site={site} appearance={appearance} className={styles.themeScope}>
    <MerchantShell locale={locale} theme={appearance}>{children}</MerchantShell>
  </SectionThemeScope>
}
