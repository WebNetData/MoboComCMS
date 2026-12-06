import type { ReactNode } from 'react'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getServerTheme } from '@/i18n/server'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import styles from './in-store-theme.module.css'

export default async function InStoreThemeScope({ target, children }: {
  target: 'retail' | 'repair'
  children: ReactNode
}) {
  const [appearance, site] = await Promise.all([getServerTheme(), getPublicSiteConfig()])
  return <SectionThemeScope target={target} site={site} appearance={appearance} className={styles.scope}>
    {children}
  </SectionThemeScope>
}
