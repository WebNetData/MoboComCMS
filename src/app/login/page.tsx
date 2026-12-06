import type { Metadata } from 'next'
import { Suspense } from 'react'
import Link from '@/components/AppLink'
import SiteHeader from '@/components/SiteHeader'
import LoginForm from './LoginForm'
import AuthFrame from './AuthFrame'
import AuthLoading from './AuthLoading'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { dict } from '@/i18n/config'
import TelegramLoginButton from './TelegramLoginButton'
import GoogleLoginButton from './GoogleLoginButton'
import { googleLoginAvailable } from '@/modules/identity/server/google-login'
import { GOOGLE_LOGIN_ERRORS, isGoogleLoginError } from '@/modules/identity/domain/google-login'
import { telegramConfig } from '@/modules/notifications/server/telegram'
import { otpLoginAvailable } from '@/modules/sms/server/sms'
import { emailOtpAvailable } from '@/modules/identity/server/email-otp'
import SignedIn from './SignedIn'
import { safeNext, signedInPerson } from './signed-in-person'
import { authEntryHref } from '@/modules/identity/domain/continuation'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { RECOVERY_LOGIN_HEADER, RECOVERY_PATH } from '@/modules/identity/domain/recovery-login'

export const metadata: Metadata = { title: 'ورود به حساب', robots: { index: false } }

export default async function LoginPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ next?: string; google?: string }> }) {
  const searchParams = await searchParamsPromise
  if ((await headers()).get(RECOVERY_LOGIN_HEADER) === '1') return <Suspense fallback={<AuthLoading />}><RecoveryLogin /></Suspense>
  return <LoginInner nextPath={String(searchParams?.next || '')} google={String(searchParams?.google || '')} />
}

async function RecoveryLogin() {
  if (await signedInPerson()) redirect(RECOVERY_PATH)
  const [telegram, otp, emailOtp, googleOn] = await Promise.all([telegramConfig(), otpLoginAvailable().catch(() => false), emailOtpAvailable().catch(() => false), googleLoginAvailable().catch(() => false)])
  return <main className="auth-page auth-page-login auth-recovery"><section className="auth-loading-card mx-auto"><div className="auth-signed">
    <p className="auth-form-eyebrow">بازیابی مدیریت</p>
    <p className="auth-form-intro">برای ادامه به حساب خود وارد شوید.</p>
    <LoginForm recovery otp={otp} emailOtp={emailOtp} telegramLogin={<>{googleOn && <GoogleLoginButton next={RECOVERY_PATH} />}<TelegramLoginButton botUsername={telegram.ready ? telegram.username : ''} /></>} />
  </div></section></main>
}

function LoginInner({ nextPath, google }: { nextPath: string; google: string }) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <LoginContent nextPath={nextPath} google={google} />
    </Suspense>
  )
}

async function LoginContent({ nextPath, google }: { nextPath: string; google: string }) {
  const locale = await getServerLocale()
  const theme = await getServerTheme()
  const t = dict(locale)
  const person = await signedInPerson()
  if (person) return <><SiteHeader theme={theme} /><AuthFrame variant="signed"><SignedIn person={person} next={safeNext(nextPath)} /></AuthFrame></>
  const [telegram, otp, emailOtp, googleOn] = await Promise.all([telegramConfig(), otpLoginAvailable().catch(() => false), emailOtpAvailable().catch(() => false), googleLoginAvailable().catch(() => false)])
  const botUsername = telegram.ready ? telegram.username : ''
  let registerHref = authEntryHref('/register', nextPath)
  if (nextPath.startsWith('/telegram/connect?')) {
    const token = new URLSearchParams(nextPath.split('?', 2)[1] || '').get('token') || ''
    if (/^[A-Za-z0-9_-]{32}$/.test(token)) registerHref = `/register?telegramToken=${encodeURIComponent(token)}`
  }
  return (
    <>
      <SiteHeader theme={theme} />
      <AuthFrame>
        {isGoogleLoginError(google) && <p className="error-text auth-google-error" role="alert">{GOOGLE_LOGIN_ERRORS[google]}</p>}
        <LoginForm otp={otp} emailOtp={emailOtp} telegramLogin={<>{googleOn && <GoogleLoginButton next={safeNext(nextPath)} />}<TelegramLoginButton botUsername={botUsername} /></>} />
        <div className="auth-alternative">
          <p className="muted">
            {t.noAccount} <Link href={registerHref} className="text-primary-var">{t.register}</Link>
          </p>
        </div>
      </AuthFrame>
    </>
  )
}
