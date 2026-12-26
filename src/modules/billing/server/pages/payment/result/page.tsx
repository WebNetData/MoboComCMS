import { checkoutPath, isCloudWalletTopup, storedCheckoutSurface, type CheckoutSurface } from '@/modules/checkout/domain/surface'
import { redirect } from 'next/navigation'
import Link from '@/components/AppLink'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/modules/identity/auth'
import { db } from '@/platform/database/prisma'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import QueryLanguageMenu from '@/components/site/QueryLanguageMenu'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import { formatAmount } from '@/shared/money/format'
import { isModuleEnabled } from '@/extensions/server/modules'
import { BASE_CURRENCY } from '@/shared/money'
import { paymentResultState, paymentResultTarget, storedPaymentResultLocale } from '@/modules/billing/domain/payment-result'
import { paymentResultCopy } from '@/modules/billing/domain/payment-result-copy'
import { activePaymentResultLocale, paymentResultLanguages } from '@/modules/billing/server/payment-result-languages'
import { authEntryHref } from '@/modules/identity/domain/continuation'
import { headers } from 'next/headers'
import { invoiceStaffAccess } from '@/modules/billing/server/invoice-access'
import { membershipAccountPath } from '@/modules/membership/domain/presentation'


/**
 * Landing page after a checkout. The wallet path settles instantly, so this
 * page shows the real outcome: paid (and delivered), still waiting for the
 * gateway, or failed.
 */
export default async function PaymentResultPage({
  searchParams: searchParamsPromise,
  surface = 'public',
}: {
  searchParams: Promise<{ invoice?: string; order?: string; failed?: string; reason?: string; locale?: string | string[] }>
  surface?: CheckoutSurface
}) {
  const searchParams = await searchParamsPromise
  const [siteLocale, theme, session] = await Promise.all([getServerLocale(), getServerTheme(), getServerSession(authOptions)])
  const requestedLocale = surface === 'public' ? await activePaymentResultLocale(searchParams.locale) : undefined

  const navPages = await db.page
    .findMany({ where: { status: 'PUBLISHED', showInNav: true }, orderBy: { sortOrder: 'asc' }, select: { slug: true, title: true, titleEn: true } })
    .catch(() => [])

  const viewerId = Number((session as any)?.user?.id || 0)
  const isAdmin = (session as any)?.user?.role === 'ADMIN' && await invoiceStaffAccess(new Headers(await headers()))

  const { invoiceNumber, orderId, href: resultHref } = paymentResultTarget({ ...searchParams, locale: requestedLocale })

  const invoice = invoiceNumber
    ? await db.invoice.findUnique({
        where: { number: invoiceNumber },
        include: { order: true, plan: { select: { name: true } }, product: { select: { name: true } } },
      })
    : orderId
      ? await db.invoice.findFirst({ where: { orderId }, include: { order: true, plan: { select: { name: true } }, product: { select: { name: true } } } })
      : null

  const allowed = Boolean(invoice && viewerId && (invoice.userId === viewerId || isAdmin))
  const view = allowed && invoice ? invoice : null
  if (view?.userId === viewerId && surface === 'public' && isCloudWalletTopup(view, viewerId)) redirect(checkoutPath(resultHref, 'cloud'))
  if (view?.userId === viewerId && surface === 'public' && storedCheckoutSurface(view.order?.meta) !== 'public') redirect(checkoutPath(resultHref, storedCheckoutSurface(view.order?.meta)))

  const storedLocale = surface === 'public' && view?.userId === viewerId ? storedPaymentResultLocale(view.order?.meta) : undefined
  const preferredLocale = requestedLocale ?? await activePaymentResultLocale(storedLocale)
  const locale = preferredLocale || siteLocale
  const copy = paymentResultCopy(locale)
  const isFa = locale === 'fa'
  const languages = surface === 'public' ? await paymentResultLanguages() : []

  const subscription = view?.orderId
    ? await db.subscription.findFirst({ where: { orderId: view.orderId }, select: { id: true, username: true, expiresAt: true } })
    : null

  const fulfillment = view?.orderId ? await db.fulfillmentJob.findFirst({ where: { orderId: view.orderId }, orderBy: { id: 'desc' }, select: { status: true } }) : null
  const productDelivery = view?.productId && view.orderId ? await db.productDelivery.findUnique({ where: { orderId: view.orderId }, select: { status: true } }) : null
  const topup = view?.kind === 'WALLET_TOPUP' && view.userId !== null ? await db.walletTx.findFirst({ where: { invoiceId: view.id, userId: view.userId, type: 'TOPUP', status: 'DONE' }, select: { status: true } }) : null

  const state = view ? paymentResultState(view.status, view.order?.status, searchParams.failed === '1') : 'pending'
  const paid = state === 'paid'
  const failed = state === 'failed'
  const refunded = state === 'refunded'
  const delivered = Boolean(view?.productId ? productDelivery?.status === 'DELIVERED' : subscription || fulfillment?.status === 'DONE' || (view?.kind === 'WALLET_TOPUP' && topup?.status === 'DONE') || (paid && !view?.orderId && view?.kind !== 'WALLET_TOPUP'))

  const title = !viewerId ? copy.signInTitle : !view ? copy.notFoundTitle : refunded ? copy.refundedTitle
    : failed ? copy.failedTitle : paid ? copy.paidTitle : copy.pendingTitle
  const body = !viewerId ? copy.signInBody : !view ? copy.notFoundBody : refunded ? copy.refundedBody
    : failed ? copy.failedBody : paid && !delivered ? (view.productId ? copy.storePreparing : copy.otherPreparing)
    : paid ? copy.paidBody : copy.pendingBody
  const icon = refunded ? '↩' : failed ? '⚠️' : paid ? '✅' : '⏳'
  // Paid content (an article or a download): straight back to the item once access is granted.
  let orderMeta: Record<string, unknown> = {}
  try { orderMeta = JSON.parse(view?.order?.meta || '{}') } catch { /* ignore */ }
  const vipHref = surface === 'public' && view?.userId === viewerId && orderMeta.kind === 'membership' && paid
    ? membershipAccountPath(locale === 'en' ? 'en' : 'fa') : ''
  const contentPath = (orderMeta.kind === 'content' || orderMeta.kind === 'form') && typeof orderMeta.contentPath === 'string' && orderMeta.contentPath.startsWith('/') ? orderMeta.contentPath : ''

  const serviceOrder = surface !== 'public' && ['hosting', 'hosting-renewal', 'hosting-addon', 'domain', 'domain-renewal'].includes(String(orderMeta.kind))
  const serviceHref = serviceOrder ? checkoutPath(typeof orderMeta.contentPath === 'string' && /^\/dashboard\/(?:services|domains)\/[1-9]\d*$/.test(orderMeta.contentPath) ? orderMeta.contentPath : '/dashboard/services', surface) : ''

  const numberLanguage = isFa ? 'fa-IR' : locale === 'en' ? 'en-US' : languageTag(locale)
  const money = (n: number) => formatAmount(n, view?.currency || BASE_CURRENCY, numberLanguage)
  const fmt = (d: Date | null | undefined) => (d ? new Date(d).toLocaleDateString(numberLanguage) : '—')

  const Surface = surface !== 'public' ? 'section' : 'main'
  return (
    <>
      {surface === 'public' && <SiteHeader theme={theme} navPages={navPages} />}
      <Surface className="container flex justify-center py-20" lang={preferredLocale ? languageTag(preferredLocale) : undefined} dir={preferredLocale ? directionOfLanguage(preferredLocale) : undefined}>
        <div className="card text-center max-w-xl w-full py-10">
          <div className="text-5xl mb-4">{icon}</div>
          <h1 className="h2">{title}</h1>
          <p className="muted mt-3 leading-7">{surface !== 'public' && paid ? (isFa ? 'پرداخت سفارش شما ثبت و تأیید شد. وضعیت آماده‌سازی، تحویل یا انجام درخواست را از گزینهٔ پیگیری زیر ببینید.' : 'Your order payment is confirmed. Use the tracking option below to check preparation, delivery or request progress.') : body}</p>
          {failed && searchParams.reason && <p className="error-text mt-3 leading-7" role="alert" dir="auto">{String(searchParams.reason).replace(/[<>]/g, '').slice(0, 240)}</p>}

          {view && (
            <div className="result-rows">
              <div className="result-row">
                <span className="muted">{copy.invoice}</span>
                <span className="num" dir="ltr">{view.number}</span>
              </div>
              <div className="result-row">
                <span className="muted">{copy.amount}</span>
                <span className="num">{money(view.total)}</span>
              </div>
              {view.walletApplied > 0 && (
                <div className="result-row">
                  <span className="muted">{copy.walletCreditApplied}</span>
                  <span className="num success-text">−{money(view.walletApplied)}</span>
                </div>
              )}
              {view.status === 'PAID' && view.walletApplied > 0 && (
                <div className="result-row">
                  <span className="muted">{copy.paidFromWallet}</span>
                  <span className="num">{money(view.walletApplied)}</span>
                </div>
              )}
              {subscription && (
                <div className="result-row">
                  <span className="muted">{copy.expires}</span>
                  <span className="num">{fmt(subscription.expiresAt)}</span>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-center gap-3 mt-6 flex-wrap">
            {!viewerId && <Link href={authEntryHref('/login', resultHref)} className="btn btn-primary">{copy.login}</Link>}
            {contentPath && orderMeta.kind !== 'form' && paid && delivered && <Link href={contentPath} className="btn btn-primary">{copy.openPurchase}</Link>}
            <Link href={vipHref || serviceHref || (subscription ? `/dashboard/subscriptions/${subscription.id}` : orderMeta.kind === 'form' ? '/dashboard/requests' : contentPath ? '/dashboard/purchases' : '/dashboard/invoices')} className={contentPath && paid ? 'btn btn-ghost' : 'btn btn-primary'}>{vipHref ? copy.membership : serviceHref ? copy.service : subscription ? copy.subscription : orderMeta.kind === 'form' ? copy.requests : contentPath ? copy.purchases : copy.account}</Link>
            {view && <Link href={checkoutPath(`/invoice/${view.number}`, surface)} className="btn btn-ghost">{copy.viewInvoice}</Link>}
            {view?.productId && view.orderId && <Link href={storeCheckoutLanguagePath(`/dashboard/orders/${view.orderId}`, locale)} className="btn btn-ghost">{copy.trackOrder}</Link>}
            {view && paid && !delivered && <Link href={checkoutPath(paymentResultTarget({ invoice: view.number, locale: preferredLocale }).href, surface)} className="btn btn-ghost">{copy.checkAgain}</Link>}
            {view && !paid && view.status === 'UNPAID' && <Link href={checkoutPath(`/invoice/${view.number}`, surface)} className="btn btn-ghost">{failed ? copy.tryAgain : copy.resumePayment}</Link>}
            {failed && (!view || view.status !== 'UNPAID') && <Link href={view?.kind === 'WALLET_TOPUP' ? checkoutPath('/dashboard/wallet', surface) : await isModuleEnabled('vpn') ? '/plans' : '/dashboard/invoices'} className="btn btn-ghost">{copy.tryAgain}</Link>}
          </div>
          {surface === 'public' && <div className="mt-4 inline-flex">
            <QueryLanguageMenu current={locale} languages={languages} canonicalPath={resultHref} explicitSource />
          </div>}
        </div>
      </Surface>
      {surface === 'public' && <SiteFooter navPages={navPages} />}
    </>
  )
}
