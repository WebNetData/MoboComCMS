import { Link, ThemeWordmark, useThemeI18n, useThemeSite } from '@/themes/sdk/client'

export default function Brand({ footer = false }: { footer?: boolean }) {
  const site = useThemeSite()
  const { locale } = useThemeI18n()
  return <Link href="/" className="m9-brand" aria-label={site.brand} translate="no">
    {site.wordmark ? <ThemeWordmark lazy={footer} /> : <>
      <img src={site.logo || '/pwa-icon/180'} alt="" width={40} height={40} />
      <span><b>{site.brand}</b><small>{site.tagline[locale] || site.tagline.fa}</small></span>
    </>}
  </Link>
}
