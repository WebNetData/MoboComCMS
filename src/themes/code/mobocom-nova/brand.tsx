import { Link, useThemeSite } from '@/themes/sdk/client'

export default function Brand({ footer = false }: { footer?: boolean }) {
  const site = useThemeSite()
  return <Link href="/" className="nv-brand" translate="no">
    {site.logo ? <img src={site.logo} alt="" width={38} height={38} loading={footer ? 'lazy' : undefined} /> :
      <svg viewBox="0 0 42 42" width="38" height="38" aria-hidden="true" fill="currentColor">
        <path d="M21 0C23 15 26 18 42 21C26 23 23 27 21 42C19 27 16 23 0 21C16 18 19 15 21 0Z" />
        <circle cx="34" cy="8" r="3" />
      </svg>}
    <strong>{site.brand}</strong>
  </Link>
}
