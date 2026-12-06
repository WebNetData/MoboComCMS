import InStoreThemeScope from '@/components/site/InStoreThemeScope'
import { requireModule } from '@/extensions/server/modules'
export default async function CounterLayout({ children }: { children: React.ReactNode }) {
  await requireModule('instore')
  return <InStoreThemeScope target="repair">{children}</InStoreThemeScope>
}
