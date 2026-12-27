import '@/app/auth.css'
import SiteHeader from '@/components/SiteHeader'
import AuthFrame from '@/app/login/AuthFrame'
import { getServerTheme } from '@/i18n/server'
import TelegramConnectClient from './TelegramConnectClient'

export const metadata = {
  title: 'اتصال حساب تلگرام',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
} as const

export default async function TelegramConnectPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ token?: string }> }) {
  const searchParams = await searchParamsPromise
  const token = String(searchParams?.token || '')
  const theme = await getServerTheme()

  return (
    <>
      <SiteHeader theme={theme} />
      <AuthFrame>
        <TelegramConnectClient token={token} />
      </AuthFrame>
    </>
  )
}
