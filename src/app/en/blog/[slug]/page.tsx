import { LocalizedPublication, localizedMetadata } from '@/modules/site/server/pages/localized-publication'
import { getTranslatedPublicationLocale } from '@/i18n/server'

type Props = { params: Promise<{ slug: string }> }
export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: Props) { return localizedMetadata('posts', await getTranslatedPublicationLocale(), (await params).slug) }
export default async function TranslatedArticle({ params }: Props) {
  return <LocalizedPublication kind="posts" locale={await getTranslatedPublicationLocale()} slug={(await params).slug} />
}
