import { contentRouteParams } from '@/shared/routing/params'
import type { Metadata } from 'next'
import { templateBySlug } from '@/modules/prompts/server/prompts'
import { readShowcase } from '@/modules/prompts/domain/prompts'
import { shareCard } from '@/modules/site/server/seo'
import { itemPath } from '@/modules/content/domain/items'
import { catalogItemAlternates } from '@/modules/site/server/catalog-alternates'
import { PromptTemplateView } from './PromptTemplateView'

export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const entry = await templateBySlug((await contentRouteParams(params)).slug)
  if(!entry)return { title:'الگو پیدا نشد',robots:{index:false} }
  const sample=readShowcase(entry.showcase)
  return shareCard({ title:`${entry.title} | پرامپت مستر`,description:entry.summary,
    alternates: await catalogItemAlternates({ type: 'prompt', id: entry.id }, itemPath('prompt', entry)),
    openGraph:{title:entry.title,description:entry.summary,...(sample.cover?{images:[{url:sample.cover,alt:sample.alt||entry.title}]}:{})} })
}
export default async function TemplatePage({ params }: { params: Promise<{ slug: string }> }) {
  return <PromptTemplateView slug={(await contentRouteParams(params)).slug} />
}
