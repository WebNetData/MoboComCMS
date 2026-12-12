import { Link, useThemeSite } from '@/themes/sdk/client'

export default function Brand({ footer = false }: { footer?: boolean }) {
  const site = useThemeSite()
  return <Link href="/" className="brand" translate="no">
    <img src={site.logo || '/pwa-icon/180'} alt="" width={40} height={40} loading={footer ? 'lazy' : undefined} />
    <strong>{site.brand}</strong>
  </Link>
}
