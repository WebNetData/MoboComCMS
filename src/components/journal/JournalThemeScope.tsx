import type { ReactNode } from 'react'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import styles from './JournalThemeScope.module.css'

export default async function JournalThemeScope({ appearance, children }: {
  appearance: 'light' | 'dark'
  children: ReactNode
}) {
  const site = await getPublicSiteConfig()
  return <SectionThemeScope target="journal" site={site} appearance={appearance} className={styles.scope}>
    {children}
  </SectionThemeScope>
}
