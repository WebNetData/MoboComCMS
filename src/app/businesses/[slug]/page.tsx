import { contentRouteParams } from '@/shared/routing/params'
import { itemPath } from '@/modules/content/domain/items'
import { catalogItemAlternates } from '@/modules/site/server/catalog-alternates'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { BusinessError } from '@/modules/businesses/domain/businesses'
import { businessPage } from '@/modules/businesses/server/businesses'
import { BusinessProfileView } from './BusinessProfileView'

export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  try {
    const { profile } = await businessPage((await contentRouteParams(params)).slug, null)
    return {
      title: `تجربهٔ خرید از ${profile.name} | موبوکام`,
      description: profile.description || `نظر و تجربهٔ کاربران دربارهٔ ${profile.name}`,
      alternates: await catalogItemAlternates({ type: 'business', id: profile.id }, itemPath('business', profile)),
    }
  } catch {
    return { title: 'تجربهٔ خرید | موبوکام' }
  }
}
export default async function BusinessProfilePage({ params, searchParams }: {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  await requireModule('businesses')
  const [route, query] = await Promise.all([contentRouteParams(params), searchParams])
  try {
    return await BusinessProfileView({ slug: route.slug, query })
  } catch (error) {
    if (error instanceof BusinessError && error.status === 404) notFound()
    throw error
  }
}
