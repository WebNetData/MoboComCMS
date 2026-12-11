import { PublicationIndex, publicationIndexMetadata } from '@/modules/site/server/pages/localized-publication'
import { getTranslatedPublicationLocale } from '@/i18n/server'

export const dynamic = 'force-dynamic'
export async function generateMetadata() { return publicationIndexMetadata(await getTranslatedPublicationLocale(), true) }
export default async function TranslatedMagazine() { return <PublicationIndex locale={await getTranslatedPublicationLocale()} postsOnly /> }
