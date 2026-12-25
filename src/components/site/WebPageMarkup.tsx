import JsonLd from '@/components/site/JsonLd'
import { siteBase } from '@/modules/site/server/seo'
import { toPublicPath } from '@/platform/routing/aliases'

export default async function WebPageMarkup({ path, name, description }: { path: string; name: string; description?: string }) {
  const url = new URL(toPublicPath(path), await siteBase()).href
  return <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', url, name, description }} />
}
