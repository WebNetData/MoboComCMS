import type { ReactNode } from 'react'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getServerTheme } from '@/i18n/server'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import styles from './crm-theme.module.css'

export default async function CrmLayout({ children }: { children: ReactNode }) {
  const [appearance, site] = await Promise.all([getServerTheme(), getPublicSiteConfig()])
  return <SectionThemeScope target="crm" site={site} appearance={appearance} className={styles.scope}>
    {children}
  </SectionThemeScope>
}
