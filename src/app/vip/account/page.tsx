import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getViewer } from '@/modules/membership/server/membership'
import { memberOverview } from '@/modules/membership/server/lifecycle'
import { getSettings } from '@/modules/settings/server'
import { getServerLocale } from '@/i18n/server'
import { membershipAccountPath } from '@/modules/membership/domain/presentation'
import { authEntryHref } from '@/modules/identity/domain/continuation'
import MediaShell from '@/components/media/MediaShell'
import VipAccount from '@/components/media/VipAccount'
import '../vip-pricing.css'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'اشتراک من', robots: { index: false, follow: false } }

export default async function VipAccountPage({ searchParams }: { searchParams: Promise<{ gift?: string; team?: string; locale?: string | string[] }> }) {
  await requireModule('membership')
  const [viewer, raw] = await Promise.all([getViewer(), searchParams])
  const locale = raw.locale === 'en' ? 'en' : await getServerLocale()
  const gift = typeof raw.gift === 'string' ? raw.gift.slice(0, 40) : ''
  const team = typeof raw.team === 'string' ? raw.team.slice(0, 40) : ''
  const asked = new URLSearchParams({ ...(gift ? { gift } : {}), ...(team ? { team } : {}) })
  if (!viewer.userId) redirect(authEntryHref('/login', membershipAccountPath(locale, asked)))
  const origin = ((await getSettings()).siteUrl || process.env.NEXTAUTH_URL || '').replace(/\/+$/, '')
  return (
    <MediaShell section="vip">
      <div className="container md-body" lang={locale} dir={locale === 'en' ? 'ltr' : 'rtl'}>
        <header className="vip-section-head"><h1>{locale === 'en' ? 'My membership' : 'اشتراک من'}</h1></header>
        <VipAccount initial={await memberOverview(viewer.userId)} giftCode={gift} teamCode={team} origin={origin} locale={locale} />
      </div>
    </MediaShell>
  )
}
