import type { ReactNode } from 'react'
import InStoreThemeScope from '@/components/site/InStoreThemeScope'

export default function CounterThemeLayout({ children }: { children: ReactNode }) {
  return <InStoreThemeScope target="retail">{children}</InStoreThemeScope>
}
