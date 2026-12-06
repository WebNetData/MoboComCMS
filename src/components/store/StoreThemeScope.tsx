import type { ReactNode } from 'react'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import styles from './StoreThemeScope.module.css'

export default async function StoreThemeScope({ appearance, children }: {
  appearance: 'light' | 'dark'
  children: ReactNode
}) {
  const site = await getPublicSiteConfig()
  return <SectionThemeScope target="store" site={site} appearance={appearance} className={styles.scope}>
    {children}
  </SectionThemeScope>
}
