import CustomerClub from '@/components/store/CustomerClub'
import Link from '@/components/AppLink'
import { LocaleProvider } from '@/i18n/LocaleProvider'
import { getServerLocale } from '@/i18n/server'

export default async function ClubPage({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> }) {
  const { lang } = await searchParams
  const locale = lang === 'fa' || lang === 'en' ? lang : await getServerLocale()
  const direction = locale === 'fa' ? 'rtl' : 'ltr'
  const other = locale === 'fa' ? 'en' : 'fa'
  return <LocaleProvider locale={locale} direction={direction}>
    <div lang={locale} dir={direction}>
      <Link className="btn btn-ghost btn-sm" href={`/dashboard/club?lang=${other}`} lang={other}>
        {locale === 'fa' ? 'Read in English' : 'نمایش به فارسی'}
      </Link>
      <CustomerClub />
    </div>
  </LocaleProvider>
}
