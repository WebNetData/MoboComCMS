import { headers } from 'next/headers'
import { safeJsonLd } from '@/shared/seo/json-ld'

export default async function JsonLd({ data }: { data: object }) {
  const nonce = (await headers()).get('x-nonce') || undefined
  return <script nonce={nonce} suppressHydrationWarning type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(data) }} />
}
