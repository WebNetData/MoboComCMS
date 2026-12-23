import JsonLd from '@/components/site/JsonLd'
import { cloudCanonicalUrl } from '@/modules/site/server/cloud-urls'

export default async function CloudPublicMarkup({ path, name }: { path: string; name: string }) {
  return <JsonLd data={{
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    url: await cloudCanonicalUrl(path),
  }} />
}
