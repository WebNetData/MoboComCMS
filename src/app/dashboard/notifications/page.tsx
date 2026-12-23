import NotificationCenter from '@/components/NotificationCenter'
import { isTranslationLocale } from '@/i18n/publication-languages'
import { siteEditions } from '@/modules/content/server/translations/editions'

export default async function DashboardNotifications({ searchParams }: {
  searchParams: Promise<{ lang?: string | string[] }>
}) {
  const [{ lang }, { codes }] = await Promise.all([searchParams, siteEditions()])
  const viewLanguage = lang === 'fa' || lang === 'en' || (isTranslationLocale(lang) && codes.includes(lang)) ? lang : null
  return <NotificationCenter viewLanguage={viewLanguage} noticeLanguages={codes.filter(code => code !== 'en')} />
}
