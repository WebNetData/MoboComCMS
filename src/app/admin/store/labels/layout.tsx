import type { ReactNode } from 'react'
import InStoreThemeScope from '@/components/site/InStoreThemeScope'

export default function ShelfLabelsLayout({ children }: { children: ReactNode }) {
  return <InStoreThemeScope target="retail">{children}</InStoreThemeScope>
}
