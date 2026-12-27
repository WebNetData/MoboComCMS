import '@/app/store-admin.css'
import '@/app/server-panel.css'
import type { ReactNode } from 'react'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import { getServerTheme } from '@/i18n/server'
import { requireModule } from '@/extensions/server/modules'
import SectionBarSlot from '@/components/site/SectionBarSlot'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import styles from '@/components/businesses/BusinessExperience.module.css'
import { getPublicSiteConfig } from '@/modules/site/config/store'

export default async function BusinessLayout({ children }: { children: ReactNode }) {
  await requireModule('businesses')
  const [appearance, site] = await Promise.all([getServerTheme(), getPublicSiteConfig()])
  return <>
    <SiteHeader theme={appearance} />
    <SectionBarSlot section="businesses" />
    <SectionThemeScope target="businesses" site={site} appearance={appearance} className={styles.themeScope}>
      {children}
    </SectionThemeScope>
    <SiteFooter />
  </>
}
