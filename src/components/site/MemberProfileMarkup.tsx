import JsonLd from '@/components/site/JsonLd'
import { siteBase } from '@/modules/site/server/seo'
import { toPublicPath } from '@/platform/routing/aliases'

export default async function MemberProfileMarkup({ path, name, username }: { path: string; name: string; username: string }) {
  const url = new URL(toPublicPath(path), await siteBase()).href
  return <JsonLd data={{
    '@context': 'https://schema.org', '@type': 'ProfilePage', url, inLanguage: 'fa',
    mainEntity: { '@type': 'Person', name, alternateName: username, url },
  }} />
}
