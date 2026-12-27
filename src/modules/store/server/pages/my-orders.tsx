import Link from '@/components/AppLink'
import { ReorderPanel } from '@/components/store/ReorderPanel'
import { ORDER_OPERATIONS_LABEL } from '@/modules/store/domain/order-events'
import DeliveryChangePanel from '@/components/store/DeliveryChangePanel'
import ShipmentConsolidationPanel from '@/components/store/ShipmentConsolidationPanel'
import { physicalGiftCopy } from '@/modules/store/domain/physical-gift-copy'
import { consolidationEventCopy } from '@/modules/shipping/domain/consolidation-copy'
import { notFound, redirect } from 'next/navigation'
import { getViewer } from '@/modules/membership/server/membership'
import { CUSTOMER_TABS, customerOrder, customerOrders, customerServiceOrders, type CustomerTab } from '@/modules/store/server/orders'
import { FULFILMENT_LABEL, TRACKING_STEPS, isFulfilmentStatus, trackingIndex } from '@/modules/store/domain/store'
import { StoreIcon } from '@/components/store/StoreIcons'
import { Money } from '@/components/store/Storefront'
import ReturnPanel from '@/components/store/ReturnPanel'
import RateSellers from '@/components/marketplace/RateSellers'
import CustomerQueueStatus from '@/components/store/expert-operations/CustomerQueueStatus'
import OrderEscalations from '@/components/store/expert-operations/OrderEscalations'
import OrderPauseRequests from '@/components/store/expert-operations/OrderPauseRequests'
import OrderInputAmendments from '@/components/store/OrderInputAmendments'
import OrderLineDeliveries from '@/components/store/OrderLineDeliveries'
import FulfillmentQuality from '@/components/store/FulfillmentQuality'
import PreorderNotice from '@/components/store/PreorderNotice'
import { orderShipment } from '@/modules/shipping/server/carriers'
import { buyerCodes } from '@/modules/store/server/digital-codes'
import { orderFileProducts } from '@/modules/store/server/product-files'
import ProductDownloads from '@/components/store/ProductDownloads'
import CopyText from '@/components/software/CopyText'
import { buyerDelivery, type BuyerDelivery } from '@/modules/store/server/staff-delivery'
import ServiceOrderTracker from '@/components/site/ServiceOrderTracker'
import type { ServiceOrderTracker as Tracker } from '@/modules/support/domain/service-order-tracker'
import { customerStoreServiceOrders } from '@/modules/store/server/customer-service-orders'
import OrderConversation from '@/components/store/OrderConversation'
import ShipmentPackages, { type ShipmentPackageView } from '@/components/store/ShipmentPackages'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'
import { buyerFulfillmentQuality } from '@/modules/store/server/fulfillment-quality'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { customerOrderActions } from '@/modules/store/server/customer-actions'
import { serviceCompletionReport } from '@/modules/store/server/completion-report'
import { BuyerActionPanel, BuyerActionSummary, DownloadCompletionReport } from '@/components/store/CustomerOrderControls'
import { DepositStatus } from '@/components/store/DepositStatus'
import { storeDepositSummary } from '@/modules/store/server/deposit-plan'
import ServicesPanel from '@/components/store/expert-operations/ServicesPanel'
import { customerReturnInfo } from '@/modules/store/server/returns'
import { customerOrderJourney } from '@/modules/store/domain/customer-order-journey'
import { customerOrderJourneyCopy } from '@/modules/store/domain/customer-order-journey-copy'
import { customerFulfilmentCopy, customerOrderCopy } from '@/modules/store/domain/customer-order-copy'
import { customerOrderListCopy } from '@/modules/store/domain/customer-order-list-copy'
import { activePaymentResultLocale, paymentResultLanguages } from '@/modules/billing/server/payment-result-languages'
import { paymentResultCopy } from '@/modules/billing/domain/payment-result-copy'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import QueryLanguageMenu from '@/components/site/QueryLanguageMenu'

const fa = (value: number) => value.toLocaleString('fa-IR')
/** «۳ ساعت پیش» from a moment, at the largest unit that is at least one. */
const relative = new Intl.RelativeTimeFormat('fa', { numeric: 'auto' })
const ago = (from: Date, now = Date.now()) => {
  const minutes = Math.max(1, Math.round((now - from.getTime()) / 60_000)), format = relative
  return minutes < 60 ? format.format(-minutes, 'minute') : minutes < 48 * 60 ? format.format(-Math.round(minutes / 60), 'hour') : format.format(-Math.round(minutes / 1440), 'day')
}

/**
 * A virtual order in a specialist's hands (owner 2026-11-12): where it is — paid, taken, delivered — and when the shop
 * says it usually arrives. Past that time the buyer is told the team knows (the worker has flagged it to them).
 */
function HandoffCard({ delivery, tracker }: { delivery: BuyerDelivery; tracker: Tracker | undefined }) {
  const steps = [{ label: 'پرداخت شد', done: true }, { label: delivery.assigned ? 'کارشناس سفارش را برداشته' : 'در صف کارشناس', done: delivery.assigned }, { label: 'تحویل', done: false }]
  const current = steps.findIndex((step) => !step.done)
  const late = delivery.hours > 0 && Date.now() - delivery.paidAt.getTime() > delivery.hours * 3_600_000
  return <section className="sx-my-card sx-handoff" aria-label="وضعیت آماده‌سازی سفارش">
    <div className="sx-handoff-head">
      <span className="sx-handoff-icon" aria-hidden="true"><StoreIcon name="clock" size={18} /></span>
      <div>
        <h2>{delivery.assigned ? 'کارشناس در حال آماده‌سازی سفارش شماست' : 'سفارش شما در صف کارشناس است'}</h2>
        <p>{late ? 'آماده‌سازی کمی بیشتر از معمول طول کشیده و کارشناس در جریان است؛ به محض تحویل خبرتان می‌کنیم.' : delivery.hours > 0 ? `معمولاً تا ${fa(delivery.hours)} ساعت پس از پرداخت تحویل می‌شود؛ به محض آماده شدن خبرتان می‌کنیم.` : 'به محض آماده شدن، اطلاعات همین‌جا نشان داده می‌شود و خبرتان می‌کنیم.'}</p>
      </div>
    </div>
    {tracker ? <ServiceOrderTracker tracker={tracker} /> : <ol className="sx-handoff-steps">{steps.map((step, index) => <li key={step.label} className={step.done ? 'is-done' : index === current ? 'is-current' : ''} aria-current={index === current ? 'step' : undefined}>
      <span className="sx-handoff-dot" aria-hidden="true">{step.done ? <StoreIcon name="check" size={12} /> : null}</span>{step.label}
    </li>)}</ol>}
    <small className="sx-handoff-time">پرداخت: {ago(delivery.paidAt)}</small>
  </section>
}
const orderDate = (value: Date | string, time = false, locale: 'fa' | TranslationLocale = 'fa') =>
  new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : locale, { day: 'numeric', month: 'long', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}), timeZone: 'Asia/Tehran' }).format(new Date(value))
const persian = (value: Date | string, time = false) => orderDate(value, time)
const persianDay = (day: string) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
const EVENT_LABEL: Record<string, string> = {
  ...ORDER_OPERATIONS_LABEL,
  PAID: 'پرداخت شد', NOTE: 'پیام فروشگاه', ...FULFILMENT_LABEL, PENDING: 'ثبت سفارش',
  CANCEL_REQUESTED: 'درخواست لغو', RETURN_REQUESTED: 'درخواست مرجوعی', RETURN_APPROVED: 'مرجوعی تأیید شد', RETURN_REJECTED: 'درخواست رد شد',
  RETURN_WITHDRAWN: 'درخواست لغو شد', REFUNDED: 'برگشت وجه به کیف پول',
}

function localizedOrderEventLabels(locale: TranslationLocale): Readonly<Record<string, string>> {
  const copy = customerOrderJourneyCopy(locale)
  return {
    PAID: copy.paid,
    CANCEL_REQUESTED: `${copy.cancelKind} · ${copy.requested}`,
    RETURN_REQUESTED: `${copy.returnKind} · ${copy.requested}`,
    RETURN_APPROVED: copy.approved,
    RETURN_REJECTED: copy.rejected,
    RETURN_WITHDRAWN: copy.withdrawn,
    REFUNDED: copy.refunded,
  }
}

const SERVICE_STATE: Record<string, [string, string]> = { PAID: ['پرداخت‌شده', 'is-ok'], PENDING: ['در انتظار پرداخت', 'is-warn'], CANCELLED: ['لغوشده', ''], FAILED: ['ناموفق', 'is-bad'] }

async function userId(next: string) {
  const viewer = await getViewer()
  if (!viewer.userId) redirect(`/login?next=${encodeURIComponent(next)}`)
  return viewer.userId
}

function stateCopy(state: { key: string; label: string }, refunded: boolean, locale: 'fa' | TranslationLocale) {
  if (locale === 'fa') return state.label
  const copy = customerOrderCopy(locale)
  if (refunded) return copy.refunded
  if (state.key === 'UNPAID') return copy.unpaid
  return isFulfilmentStatus(state.key) ? customerFulfilmentCopy(locale, state.key) : state.label
}

type ServiceOrder = Awaited<ReturnType<typeof customerServiceOrders>>[number]
const serviceRow = (row: ServiceOrder) => {
  const state = SERVICE_STATE[row.status] || SERVICE_STATE.FAILED
  return <li key={row.id} className="sx-svc">
    <span className="sx-svc-icon" aria-hidden="true"><StoreIcon name="receipt" size={18} /></span>
    <div className="sx-svc-main"><b>{row.title}</b>{row.detail && <small className="sx-svc-detail">{row.detail}</small>}<small className="num">کد {fa(row.id)} · {persian(row.createdAt)}</small></div>
    <div className="sx-svc-end"><Money amount={row.total} currency={row.currency} /><span className={`sx-svc-state ${state[1]}`}>{state[0]}</span>{row.invoiceNumber && <Link href={`/invoice/${row.invoiceNumber}`} className="sx-link">{row.status === 'PENDING' ? 'پرداخت' : 'فاکتور'}</Link>}</div>
  </li>
}

/** Where a paid order is on its way, as five short segments with the reached ones filled. The status pill beside it says it in words. */
const progress = (key: string) => {
  if (key === 'UNPAID' || key === 'CANCELLED' || key === 'RETURNED' || !isFulfilmentStatus(key)) return null
  const reached = key === 'DELIVERED' ? TRACKING_STEPS.length : trackingIndex(key) + 1
  return <span className="sx-my-meter" aria-hidden="true">{TRACKING_STEPS.map((step, index) => <i key={step.status} className={index < reached ? 'is-on' : undefined} />)}</span>
}

/** /dashboard/orders — Digikala-style order history with status tabs. */
export async function MyOrdersView({ tab: tabParam, base = '/dashboard/orders', localeParam }: {
  tab?: string; base?: '/dashboard/orders' | '/miniapp/orders'; localeParam?: unknown
}) {
  const locale = await activePaymentResultLocale(localeParam) ?? 'fa'
  const destination = tabParam && CUSTOMER_TABS.some(tab => tab.key === tabParam) ? `${base}?tab=${tabParam}` : base
  const id = await userId(storeCheckoutLanguagePath(destination, locale))
  const copy = customerOrderCopy(locale)
  const list = locale === 'fa' ? null : customerOrderListCopy(locale)
  const localized = { lang: languageTag(locale), dir: directionOfLanguage(locale) }
  const numberLanguage = locale === 'fa' ? 'fa-IR' : localized.lang
  const actionsEnabled = !await buyerStoreAccess(id)
  const tabs = actionsEnabled ? CUSTOMER_TABS : CUSTOMER_TABS.filter(item => item.key !== 'action')
  const tab = (tabs.some(item => item.key === tabParam) ? tabParam : 'current') as CustomerTab
  const [{ orders, counts }, services] = await Promise.all([customerOrders(id, tab, actionsEnabled), tab === 'action' ? [] : customerServiceOrders(id)])
  return <div className="sx-my" dir="rtl">
    <header className="sx-my-head" {...localized}><h1>{list ? copy.orders : 'سفارش‌های من'}</h1><Link href="/products" className="sx-link">{list?.shop ?? 'ادامهٔ خرید'}<StoreIcon name="chevron" size={15} /></Link>
      {base === '/dashboard/orders' && <QueryLanguageMenu current={locale} languages={await paymentResultLanguages()} />}
    </header>
    <nav className="sx-my-tabs" {...localized} aria-label={list?.filter ?? 'وضعیت سفارش‌ها'}>{tabs.map((item) => <Link key={item.key} href={storeCheckoutLanguagePath(`${base}?tab=${item.key}`, locale)} className={item.key === tab ? 'is-active' : ''} aria-current={item.key === tab ? 'page' : undefined}>
      {list?.tabs[item.key] ?? item.label}{counts[item.key] > 0 && <span className="num">{counts[item.key].toLocaleString(numberLanguage)}</span>}
    </Link>)}</nav>
    {orders.length === 0 ? <div className={`sx-empty${services.length ? ' is-small' : ''}`} {...localized}><StoreIcon name="receipt" size={services.length ? 28 : 40} /><b>{tab === 'action' ? list?.emptyAction ?? 'در حال حاضر سفارشی منتظر اقدام شما نیست' : list?.empty ?? 'سفارش فروشگاهی در این بخش ندارید'}</b>{tab !== 'action' && <Link href="/products" className="sx-btn">{list?.shop ?? 'رفتن به فروشگاه'}</Link>}</div>
      : <ul className="sx-my-list">{orders.map((order) => <li key={order.id}>
        <Link href={storeCheckoutLanguagePath(`${base}/${order.id}`, locale)} className="sx-my-order">
          <div className="sx-my-order-top">
            <b className="sx-my-order-title">{order.lines[0]?.name || `سفارش ${fa(order.id)}`}{order.lines.length > 1 && <small> و {fa(order.lines.length - 1)} کالای دیگر</small>}</b>
            <span className={`sx-state is-${order.state.tone}`} {...localized}>{stateCopy(order.state, order.paymentStatus === 'REFUNDED', locale)}</span>
            <StoreIcon name="chevron" size={18} />
          </div>
          {order.needsAction && <BuyerActionSummary />}
          {progress(order.state.key)}
          <dl className="sx-my-order-meta" {...localized}>
            <div><dt>{list ? copy.date : 'تاریخ'}</dt><dd>{orderDate(order.createdAt, false, locale)}</dd></div>
            <div><dt>{list?.number ?? 'کد سفارش'}</dt><dd className="num">{order.id.toLocaleString(numberLanguage)}</dd></div>
            <div><dt>{list ? copy.total : 'مبلغ'}</dt><dd><Money amount={order.total} currency={order.currency} language={numberLanguage} /></dd></div>
          </dl>
          <ul className="sx-my-thumbs" {...localized} aria-label={copy.items}>{order.lines.slice(0, 6).map((line, index) => <li key={line.lineId || index} title={line.name}>{line.image ? <img src={line.image} alt={line.name} loading="lazy" /> : <StoreIcon name="box" size={22} />}{line.quantity > 1 && <span className="num">{line.quantity.toLocaleString(numberLanguage)}</span>}</li>)}{order.lines.length > 6 && <li className="is-more num">+{(order.lines.length - 6).toLocaleString(numberLanguage)}</li>}</ul>
 </Link>
 <Link href={`/dashboard/tickets?order=${order.id}`} className="sx-link" {...localized}>{list?.support ?? 'دربارهٔ این سفارش پشتیبانی می‌خواهم'}</Link>
 </li>)}</ul>}
    {services.length > 0 && <section className="sx-my-services">
      <header><h2>خدمات، درخواست‌ها و اشتراک‌ها</h2><p>سفارش‌هایی که کالای فروشگاه نیستند: پرداخت سایت خارجی، فرم‌های پولی، اشتراک ویژه و پلن‌ها.</p></header>
      <ul className="sx-svc-list">{services.slice(0, 10).map(serviceRow)}</ul>
      {services.length > 10 && <details className="sx-svc-rest"><summary>نمایش {fa(services.length - 10)} سفارش دیگر</summary><ul className="sx-svc-list">{services.slice(10).map(serviceRow)}</ul></details>}
    </section>}
  </div>
}

/** /dashboard/orders/:id — tracking stepper, items, address, delivery time and totals. */
export async function MyOrderView({ id: idParam, base = '/dashboard/orders', localeParam }: {
  id: string; base?: '/dashboard/orders' | '/miniapp/orders'; localeParam?: unknown
}) {
  const id = Number(idParam)
  const locale = await activePaymentResultLocale(localeParam) ?? 'fa'
  const user = await userId(storeCheckoutLanguagePath(`${base}/${idParam}`, locale))
  const order = Number.isSafeInteger(id) && id > 0 ? await customerOrder(user, id) : null
  if (!order) notFound()
  const copy = customerOrderCopy(locale)
  const language = languageTag(locale)
  const direction = directionOfLanguage(locale)
  const numberLanguage = locale === 'fa' ? 'fa-IR' : language
  const localized = { lang: language, dir: direction }
  const labels = paymentResultCopy(locale)
  const giftCopy = physicalGiftCopy(locale)
  const hasPhysical = order.lines.some(line => line.kind === 'PHYSICAL')
  // Codes delivered by the product's own pool are the buyer's as soon as the order is paid; a specialist's hand
  // delivery shows its progress while open and its details once delivered.
  const mixedCart = hasPhysical && order.lines.some(line => line.kind === 'VIRTUAL')
  const canAccessStore = !await buyerStoreAccess(user)
  const showStoreActions = order.invoiceStatus === 'PAID' && canAccessStore
  const hasVirtualLine = order.lines.some(line => line.kind === 'VIRTUAL' && line.lineId > 0)
  const deliveries = mixedCart || showStoreActions && hasVirtualLine
    ? customerOrderLineDeliveries(user, order.id, false).catch(() => undefined)
    : Promise.resolve(undefined)
  const [codes, handoff, serviceOrders, ownedLineDeliveries, actionOrders, report, qualityLines, deposit, shipment, returns] = await Promise.all([
    buyerCodes(user, order.id).catch(() => []), buyerDelivery(user, order.id).catch(() => null),
    customerStoreServiceOrders(user, order.id),
    deliveries,
    showStoreActions ? customerOrderActions(user, order.id) : null,
    showStoreActions ? serviceCompletionReport(user, order.id) : null,
    canAccessStore && order.lines.some(line => line.lineId > 0) ? deliveries.then(rows => buyerFulfillmentQuality(user, order.id, rows)) : [],
    storeDepositSummary(order.id, user),
    orderShipment(order.id, user).catch(() => null),
    hasPhysical && order.state.key !== 'UNPAID' ? customerReturnInfo(user, order.id).catch(() => null) : null,
  ])
  const journey = hasPhysical ? customerOrderJourney({ payment: order.paymentStatus, fulfilment: order.fulfilment, shipment: shipment ?? undefined, pickup: order.pickup?.status, returns: returns ?? undefined }, locale) : null
  const eventLabels = locale === 'fa' ? null : localizedOrderEventLabels(locale)
  const lineDeliveries = ownedLineDeliveries ?? []
  const actions = actionOrders?.get(order.id) || []
  const tracker = serviceOrders[0]?.tracker
  // Older deliveries of code orders repeat the codes as text: the codes card above already shows them.
  const fileProducts = await orderFileProducts(user, order.id)
  const closed = order.fulfilment === 'CANCELLED' || order.fulfilment === 'RETURNED' || order.state.key === 'CANCELLED'
  const step = order.state.key === 'UNPAID' ? -1 : order.fulfilment === 'DELIVERED' ? TRACKING_STEPS.length : trackingIndex(order.fulfilment || 'PENDING')
  const pendingHandoff = handoff && !closed && handoff.status !== 'DELIVERED' && !codes.length ? handoff : null
  const hasLineDelivery = order.lines.some(line => line.kind === 'VIRTUAL' && line.lineId > 0)
  const hasManualConversation = lineDeliveries.some(line => line.kind === 'VIRTUAL' && line.status !== 'RETURNED' && (line.mode === 'MANUAL' || line.mode === 'CODES' && line.staffFallback))
  const activeManualLine = lineDeliveries.some(line => ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status) && (line.mode === 'MANUAL' || line.mode === 'CODES' && line.staffFallback))
  const showConversation = !!handoff || (mixedCart ? hasManualConversation : activeManualLine) || actions.some(action => action.kind !== 'payment')
  const physicalDeliveredVirtualPending = mixedCart && order.fulfilment === 'DELIVERED' && lineDeliveries.some(line => line.kind === 'VIRTUAL' && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status))
  return <div className="sx-my sx-my-detail" dir="rtl">
    <header className="sx-my-head" {...localized}>
      <div><Link href={storeCheckoutLanguagePath(base, locale)} className="sx-link"><StoreIcon name="chevron" size={15} />{copy.orders}</Link><h1>{copy.details} <bdi className="num">{order.id.toLocaleString(numberLanguage)}</bdi></h1></div>
      <span className={`sx-state is-${order.state.tone}`}>{physicalDeliveredVirtualPending ? copy.partial : stateCopy(order.state, order.paymentStatus === 'REFUNDED', locale)}</span>
      {base === '/dashboard/orders' && <QueryLanguageMenu current={locale} languages={await paymentResultLanguages()} />}
    </header>
    {journey && <section className="sx-my-card" {...localized} aria-labelledby="order-journey-title">
      <h2 id="order-journey-title"><StoreIcon name="truck" size={17} />{journey.title}</h2>
      <dl className="sx-my-kv">{journey.steps.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.status}</dd></div>)}</dl>
      <p>{journey.next} {journey.action && <a className="sx-link" href={journey.action}>{journey.actionLabel}</a>}</p>
    </section>}
    <BuyerActionPanel actions={actions} />
    {physicalDeliveredVirtualPending && <p className="sx-alert is-warn" role="status">مرسولهٔ کالای فیزیکی تحویل شده است؛ آماده‌سازی کالای مجازی این سفارش جداگانه ادامه دارد.</p>}
    <dl className="sx-my-facts" {...localized}>
      <div><dt>{copy.date}</dt><dd>{orderDate(order.createdAt, true, locale)}</dd></div>
      <div><dt>{copy.total}</dt><dd><Money amount={order.total} currency={order.currency} language={numberLanguage} /></dd></div>
      {order.invoiceNumber && <div><dt>{labels.invoice}</dt><dd><Link href={`/invoice/${order.invoiceNumber}`} className="sx-link num">{order.invoiceNumber}</Link></dd></div>}
      {order.trackingCode && <div><dt>{copy.trackingCode}</dt><dd className="num" dir="ltr">{order.trackingCode}</dd></div>}
    </dl>
    {order.gift && <section className="sx-my-card" {...localized}>
      <h2>{giftCopy.title}</h2>
      <p>{giftCopy.recipient} <bdi lang="">{order.gift.recipient}</bdi>{order.gift.wrap && ` · ${giftCopy.wrapped}`}</p>
      {order.gift.message && <p dir="auto" lang="">{order.gift.message}</p>}
      {order.invoiceStatus === 'PAID' && <Link className="sx-link" href={storeCheckoutLanguagePath(`/dashboard/orders/${order.id}/gift`, locale)}>{giftCopy.receipt}</Link>}
    </section>}
    {order.pickup&&<section id="order-pickup" className="sx-my-card"><h2>تحویل از فروشگاه</h2><p>{order.pickup.status==='READY'?'سفارش آمادهٔ مراجعه است':order.pickup.status==='COLLECTED'?'سفارش از فروشگاه تحویل گرفته شد':'پس از آماده‌شدن سفارش پیامک ارسال می‌شود'}</p>{order.pickup.code&&<p>کد تحویل: <strong dir="ltr">{order.pickup.code}</strong></p>}</section>}
    {(deposit || order.paymentUrl || hasPhysical && order.state.key === 'UNPAID') && <div id="order-payment">{deposit ? <DepositStatus deposit={deposit} /> : <div className="sx-alert is-warn"><span>این سفارش هنوز پرداخت نشده است.</span>{order.paymentUrl && <a href={order.paymentUrl} className="sx-btn is-primary">پرداخت سفارش</a>}</div>}</div>}
    <ReorderPanel orderId={order.id} locale={locale} />
    <DeliveryChangePanel orderId={order.id} locale={locale} />
    {showStoreActions && order.lines.some(line => line.kind === 'PHYSICAL') && <ShipmentConsolidationPanel orderId={order.id} base={base} locale={locale} />}
    {!hasPhysical && !closed && step >= 0 && <ol className="sx-track" {...localized} aria-label={copy.steps}>{TRACKING_STEPS.map((item, index) => <li key={item.status} className={index < step ? 'is-done' : index === step ? 'is-current' : ''} aria-current={index === step ? 'step' : undefined}>
      <span className="sx-track-dot">{index < step ? <StoreIcon name="check" size={14} /> : (index + 1).toLocaleString(numberLanguage)}</span><b>{locale === 'fa' ? item.label : customerFulfilmentCopy(locale, item.status)}</b>
    </li>)}</ol>}
    {pendingHandoff && <HandoffCard delivery={pendingHandoff} tracker={tracker} />}
    {!pendingHandoff && tracker && <section className="sx-my-card"><h2>پیگیری کارشناس</h2><ServiceOrderTracker tracker={tracker} /></section>}
    {showConversation && <OrderConversation orderId={order.id} locale={locale} {...(handoff ? { presentation: { notices: handoff.notices, card: handoff.card, note: handoff.note } } : {})} />}
    {showConversation && <ServicesPanel orderId={order.id} role="customer" />}
    {report && <DownloadCompletionReport orderId={order.id} />}
    {hasLineDelivery && <CustomerQueueStatus orderId={order.id} />}
    {showStoreActions && hasLineDelivery && (!mixedCart || hasManualConversation) && <OrderEscalations orderId={order.id} locale={locale} role="customer" />}
    {showStoreActions && !closed && hasLineDelivery && (!mixedCart || hasManualConversation) && <OrderPauseRequests orderId={order.id} locale={locale} role="customer" />}
    {hasLineDelivery && <OrderInputAmendments orderId={order.id} locale={locale} />}
    {hasLineDelivery && <OrderLineDeliveries orderId={order.id} locale={locale} lines={order.lines.flatMap((line, index) => line.kind === 'VIRTUAL' && line.lineId > 0 ? [{ lineId: line.lineId, line: index + 1, name: line.name, variantName: line.variantName, quantity: line.quantity, kind: line.kind }] : [])} />}
    {codes.length > 0 && !hasLineDelivery && <section className="sx-my-card sx-my-codes" aria-label="کدهای خریداری‌شده">
      <h2><StoreIcon name="bolt" size={17} />کدهای شما</h2>
      <p className="sx-my-codes-note">این کدها فقط به شما نشان داده می‌شوند؛ آن‌ها را در اختیار دیگران نگذارید.</p>
      {codes.map((line, index) => <div key={index} className="sx-my-code-line">
        <b>{line.name}{line.variantName && <small> · {line.variantName}</small>}</b>
        <ul>{line.codes.map((code) => <li key={code}><CopyText value={code} label="کد" /></li>)}</ul>
      </div>)}
    </section>}
    {!hasLineDelivery && fileProducts.map(({ product, access }) => access && <ProductDownloads key={product.id} access={access} slug={product.slug} title={product.name} anchor={`downloads-${product.id}`} orderId={order.id} locale={locale} />)}
    <FulfillmentQuality orderId={order.id} lines={qualityLines} />
    <div className="sx-my-grid">
      <section className="sx-my-card">
        <h2 {...localized}>{copy.items} <small className="num">({order.lines.reduce((sum, line) => sum + line.quantity, 0).toLocaleString(numberLanguage)})</small></h2>
        <ul className="sx-my-lines">{order.lines.map((line, index) => <li key={index}>
          {line.image ? <img src={line.image} alt="" loading="lazy" /> : <span className="sx-my-ph"><StoreIcon name="box" size={24} /></span>}
          <div>{line.slug ? <Link href={storeCheckoutLanguagePath(`/products/${line.slug}`, locale)}><bdi>{line.name}</bdi></Link> : <b dir="auto">{line.name}</b>}{line.variantName && <small dir="auto">{line.variantName}</small>}<small className="num" {...localized}>{line.quantity.toLocaleString(numberLanguage)}{locale === 'fa' && ' عدد'} × <Money amount={line.unitPrice} currency={order.currency} language={numberLanguage} /></small>{line.preorder && <PreorderNotice terms={line.preorder} />}</div>
          <Money amount={line.total} currency={order.currency} language={numberLanguage} />
          {!!line.deviceIdentifiers.length && <ul aria-label="شناسهٔ دستگاه‌های فروخته‌شده">{line.deviceIdentifiers.map((id, at) => <li key={at} dir="ltr">{[id.serial && `Serial: ${id.serial}`, id.imei && `IMEI: ${id.imei}`].filter(Boolean).join(' · ')}</li>)}</ul>}
          {!!line.warranties?.length && <div className="sx-my-given" aria-label="اطلاعات ضمانت ثبت‌شده">
            {line.warranties.map((warranty: { id: number; unitIndex: number; serial: string; imei: string; warrantyStartsAt: string; warrantyEndsAt: string; provider: string; conditions: string; tickets: { id: number; subject: string; status: string; updatedAt: string }[]; repairs: { id: number; stage: string; status: string; createdAt: string }[] }) => <section key={warranty.id}>
              <b>اطلاعات ضمانت ثبت‌شده · دستگاه {fa(warranty.unitIndex + 1)}</b>
              <dl><div><dt>ارائه‌دهنده</dt><dd>{warranty.provider}</dd></div><div><dt>شروع ضمانت</dt><dd>{persian(warranty.warrantyStartsAt, true)}</dd></div><div><dt>پایان ضمانت</dt><dd>{persian(warranty.warrantyEndsAt, true)}</dd></div></dl>
              <p>{warranty.conditions}</p>
              {(warranty.serial || warranty.imei) && <small dir="ltr">{[warranty.serial && `Serial: ${warranty.serial}`, warranty.imei && `IMEI: ${warranty.imei}`].filter(Boolean).join(' · ')}</small>}
              {warranty.tickets.length > 0 && <ul aria-label="گفتگوهای پشتیبانی این دستگاه">{warranty.tickets.map(ticket => <li key={ticket.id}><Link href={`/dashboard/tickets?ticket=${ticket.id}`}>تیکت #{fa(ticket.id)} · {ticket.subject} · {ticket.status}</Link></li>)}</ul>}
              {warranty.repairs.length > 0 && <ul aria-label="درخواست‌های تعمیر این دستگاه">{warranty.repairs.map(repair => <li key={repair.id}>درخواست تعمیر #{fa(repair.id)} · {repair.stage || repair.status || 'ثبت‌شده'}</li>)}</ul>}
              <Link href={`/dashboard/tickets?warrantyDevice=${warranty.id}`} className="sx-link">ثبت تیکت دربارهٔ این دستگاه</Link>
            </section>)}
          </div>}
          {(line.openAmount || line.inputs.length > 0 || line.inputsErasedAt) && <div className="sx-my-given">
            {line.openAmount && <p>مبلغ پرداخت در سایت مقصد: <b className="num" dir="ltr">{line.openAmount.amount} {line.openAmount.currency}</b></p>}
            {line.inputs.length > 0 && <dl>{line.inputs.map((answer) => <div key={answer.key}><dt>{answer.label}</dt><dd dir="auto">{answer.value}</dd></div>)}</dl>}
            {line.inputs.length > 0 && <small>اطلاعاتی که برای انجام این سفارش دادید. رمزها نمایش داده نمی‌شوند و پس از پایان سفارش همه پاک می‌شود.</small>}
            {!line.inputs.length && line.inputsErasedAt && <small>اطلاعاتی که برای این سفارش داده بودید پاک شده است.</small>}
          </div>}
        </li>)}</ul>
      </section>
      <aside className="sx-my-side">
        {order.address && <section className="sx-my-card" {...localized}><h2><StoreIcon name="pin" size={17} />{copy.address}</h2><p dir="auto">{order.address.address}</p><dl className="sx-my-kv"><div><dt>{copy.recipient}</dt><dd dir="auto">{order.address.recipient}</dd></div><div><dt>{copy.phone}</dt><dd className="num" dir="ltr">{order.address.phone}</dd></div>{order.address.postalCode && <div><dt>{copy.postalCode}</dt><dd className="num" dir="ltr">{order.address.postalCode}</dd></div>}</dl></section>}
        {shipment && shipment.status !== 'CANCELLED' && <section id="order-shipment" className="sx-my-card">
          <h2><StoreIcon name="truck" size={17} />ارسال مرسوله</h2>
          <dl className="sx-my-kv">
            <div><dt>شرکت حمل</dt><dd>{shipment.carrierName}</dd></div>
            <div><dt>وضعیت</dt><dd>{shipment.statusLabel}</dd></div>
            <div><dt>شمارهٔ بارنامه</dt><dd><Link href={`/track/${shipment.waybill}`} className="sx-link num" dir="ltr">{shipment.waybill}</Link></dd></div>
            {shipment.trackingCode && <div><dt>کد رهگیری</dt><dd dir="ltr">{shipment.trackingUrl ? <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="sx-link">{shipment.trackingCode} ↗</a> : shipment.trackingCode}</dd></div>}
          </dl>
          <ShipmentPackages packages={(shipment as typeof shipment & { packages?: ShipmentPackageView[] }).packages || []} />
          {shipment.packages.some(parcel => parcel.status === 'RETURNED' || parcel.status === 'OUT_FOR_DELIVERY' && parcel.attempt?.reason) && <Link className="sx-link" href={`/dashboard/tickets?order=${order.id}`}>هماهنگی مراجعهٔ دوباره یا دریافت کالا با پشتیبانی</Link>}
        </section>}
        {order.schedule && <section className="sx-my-card"><h2><StoreIcon name="calendar" size={17} />زمان ارسال</h2><p>{persianDay(order.schedule.date)}{order.schedule.slot && ` · ساعت ${order.schedule.slot}`}</p></section>}
        <section className="sx-my-card">
          <h2 {...localized}><StoreIcon name="receipt" size={17} />{copy.summary}</h2>
          <dl className="sx-my-kv">
            <div><dt>قیمت کالاها</dt><dd><Money amount={order.listTotal} currency={order.currency} /></dd></div>
            {order.listTotal > order.itemsTotal && <div className="is-save"><dt>تخفیف کالاها</dt><dd>−<Money amount={order.listTotal - order.itemsTotal} currency={order.currency} /></dd></div>}
            {order.discount > 0 && <div className="is-save"><dt>کد تخفیف {order.discountCode && <span dir="ltr">({order.discountCode})</span>}</dt><dd>−<Money amount={order.discount} currency={order.currency} /></dd></div>}
            <div><dt>هزینهٔ ارسال{order.shippingMethod?.carrierName ? ` (${order.shippingMethod.carrierName})` : ''}</dt><dd>{order.shippingMethod?.collect ? <>کرایهٔ حمل هنگام تحویل پرداخت می‌شود{order.shipping > 0 && <small className="sh-free-by">بسته‌بندی/خدمات پرداخت‌شده: <Money amount={order.shipping} currency={order.currency} /></small>}</> : order.shipping > 0 ? <Money amount={order.shipping} currency={order.currency} /> : 'رایگان'}</dd></div>
            {order.walletApplied > 0 && <div><dt>پرداخت از کیف پول</dt><dd><Money amount={order.walletApplied} currency={order.currency} /></dd></div>}
            <div className="is-total"><dt>مبلغ نهایی</dt><dd><Money amount={order.total} currency={order.currency} /></dd></div>
          </dl>
        </section>
      </aside>
    </div>
    {order.state.key !== 'UNPAID' && <div id="order-returns"><ReturnPanel orderId={order.id} initial={returns} base={base} locale={locale} /></div>}
    {order.state.key !== 'UNPAID' && <RateSellers orderId={order.id} />}
    {order.events.length > 0 && <section className="sx-my-card">
      <h2 {...localized}><StoreIcon name="clock" size={17} />{copy.history}</h2>
      <ol className="sx-timeline">{[...order.events].reverse().map(event => {
        const consolidation = locale === 'fa' ? null : consolidationEventCopy(event.status, event.note, locale)
        const eventCopy = consolidation?.label ?? (locale !== 'fa' && isFulfilmentStatus(event.status)
          ? customerFulfilmentCopy(locale, event.status)
          : eventLabels?.[event.status])
        return <li key={event.id}>
          <b lang={eventCopy ? language : 'fa'}>{eventCopy || EVENT_LABEL[event.status] || event.status}</b>
          <time {...localized} dateTime={event.createdAt.toISOString()}>{orderDate(event.createdAt, true, locale)}</time>
          {event.note && (!consolidation?.note || consolidation.note !== eventCopy)
            && <p dir="auto" lang={consolidation?.note ? language : undefined}>{consolidation?.note ?? event.note}</p>}
        </li>
      })}</ol>
    </section>}
  </div>
}
