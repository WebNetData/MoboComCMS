import { PublicationIndex, publicationIndexMetadata } from '@/modules/site/server/pages/localized-publication'
import { getTranslatedPublicationLocale } from '@/i18n/server'

export const dynamic = 'force-dynamic'
export async function generateMetadata() { return publicationIndexMetadata(await getTranslatedPublicationLocale()) }
export default async function TranslatedHome() { return <PublicationIndex locale={await getTranslatedPublicationLocale()} /> }
