import { localizedSitemap } from '@/modules/site/server/pages/localized-sitemap'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ section: string }> }) {
  return localizedSitemap(request, (await params).section)
}
