import JsonLd from '@/components/site/JsonLd'
import { siteBase } from '@/modules/site/server/seo'
import { toPublicPath } from '@/platform/routing/aliases'

/** Structured metadata for a public directory or category, including its
 * canonical address and the public breadcrumb when one exists. */
export default async function CollectionPageMarkup({ path, name, description, chain = [] }: {
  path: string
  name: string
  description?: string
  chain?: readonly { path: string; name: string }[]
}) {
  const base = await siteBase()
  const absolute = (value: string) => new URL(toPublicPath(value), base).href
  return <JsonLd data={{
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    url: absolute(path),
    name,
    description: description || undefined,
    ...(chain.length ? {
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: chain.map((entry, index) => ({
          '@type': 'ListItem', position: index + 1, name: entry.name, item: absolute(entry.path),
        })),
      },
    } : {}),
  }} />
}
