'use client'

import { formatCurrency, BASE_CURRENCY } from '@/shared/money/client'
import { currentStoreCampaign } from '@/modules/analytics/ui/store-campaign'
import { walletDisplayBalance } from '@/modules/wallet/domain/units'
import { newIdempotencyKey } from '@/shared/security/idempotency'
import { CHECKOUT_RESULT_LOCALE_HEADER, type PaymentResultLocale } from '@/modules/billing/domain/payment-result'

export interface CheckoutResult {
  ok: boolean
  unresolved: boolean
  paid: boolean
  paymentUrl: string
  invoiceUrl: string
  invoiceNumber: string
  orderId: number | null
  subscriptionId: number | null
  username: string
  suggestion: string
  walletApplied: number
  amountDue: number
  needed: number
  balance: number
  currency: string
  fulfillmentPending: boolean
  code: string
  message: string
  status: number
  gatewayLabel: string
  providerAmount: number | null
  providerCurrency: string
}

export interface CheckoutGatewayChoice {
  ref: string
  id: number | null
  name: string
  label: string
  provider: string
  fiat: string
  acceptedCurrencies: string[]
  feePercent: number
  minAmount: number
  isDefault: boolean
}

type CheckoutPayload = { expectedReview?: string; shippingMode?: 'SHIP'|'PICKUP'; surface?: 'dashboard' | 'cloud'; domainOrder?: { name: string; years: number; transfer?: boolean; handle?: string; authCode?: string; jokerContact?:string }; domainRenew?: { domainId: number; years: number }; hostingAddon?: { serviceId: number; kind: 'TRAFFIC' | 'UPGRADE'; packs?: number; productId?: number }; hostingRenewServiceId?: number; hostingRenewalDueAt?: string; hostingProductId?: number; hostingCycle?: string; hostingName?: string; expectedQuote?: { amountMinor: string; currency: string }; formSubmissionId?: number; contentKey?: string; membershipPlanId?: number; membershipTrial?: boolean; membershipOffer?: string; membershipGift?: { email: string; message: string }; planId?: number; offerId?: number; productId?: number; variantId?: number; addressId?: number; delivery?: { date: string; slotId: string }; shippingAddress?: { recipient: string; phone: string; country: string; city: string; postalCode: string; address: string }; payWith?: 'wallet' | 'gateway'; username?: string; gatewayRef?: string; discountCode?: string }

function storageKey(payload: CheckoutPayload) {
  return `happ.checkout.idempotency.${payload.domainOrder ? `domain.${payload.domainOrder.name}.${payload.domainOrder.years}.${payload.domainOrder.transfer ? 't' : 'r'}` : payload.domainRenew ? `domain-renew.${payload.domainRenew.domainId}.${payload.domainRenew.years}` : payload.hostingAddon ? `hosting-addon.${payload.hostingAddon.serviceId}.${payload.hostingAddon.kind}.${payload.hostingAddon.packs || payload.hostingAddon.productId || ''}` : payload.hostingRenewServiceId ? `hosting-renew.${payload.hostingRenewServiceId}.${payload.hostingRenewalDueAt || ''}` : payload.hostingProductId ? `hosting.${payload.hostingProductId}.${payload.hostingCycle || ''}.${payload.hostingName || ''}` : payload.formSubmissionId ? `form.${payload.formSubmissionId}` : payload.contentKey ? `content.${payload.contentKey}` : payload.membershipPlanId ? `vip.${payload.membershipPlanId}.${payload.membershipTrial ? 'trial' : ''}.${payload.membershipGift ? `gift.${payload.membershipGift.email}` : ''}.${payload.membershipOffer || ''}.${payload.discountCode || ''}` : payload.offerId ? `offer.${payload.offerId}` : payload.planId ? `plan.${payload.planId}` : `product.${payload.productId}.${payload.variantId || 0}`}.${String(payload.discountCode || '').trim().toUpperCase()}`
}

const pendingCheckoutKeys = new Map<string, string>()
const unresolvedCheckoutKeys = new Set<string>()
function idempotencyKey(payload: CheckoutPayload) {
  const key = storageKey(payload)
  let value = pendingCheckoutKeys.get(key) || ''
  if (!value) try {
    value = sessionStorage.getItem(key) || ''
    if (value) unresolvedCheckoutKeys.add(key)
  } catch { /* private mode */ }
  if (!value) value = newIdempotencyKey('web')
  pendingCheckoutKeys.set(key, value)
  try { sessionStorage.setItem(key, value) } catch { /* the in-memory key still fences retries */ }
  return value
}

export async function startCheckout(payload: CheckoutPayload, resultLocale?: PaymentResultLocale): Promise<CheckoutResult> {
  const key = idempotencyKey(payload)
  const attemptKey = storageKey(payload)
  const alreadyUnresolved = unresolvedCheckoutKeys.has(attemptKey)
  unresolvedCheckoutKeys.add(attemptKey)
  let res: Response
  try {
    res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, ...(resultLocale && resultLocale !== 'fa' ? { [CHECKOUT_RESULT_LOCALE_HEADER]: resultLocale } : {}) },
      body: JSON.stringify({ ...payload, checkoutCampaign: currentStoreCampaign() }),
    })
  } catch (error) {
    // Keep the key: the server may have committed before the connection died.
    throw error
  }
  const data = await res.json().catch(() => null)
  // FrenzyEx v1 has no idempotency-key header. If the network result is
  // ambiguous, preserve the same client key so a retry replays the existing
  // local order instead of creating a second remote checkout.
  const validSuccess = res.ok && Number.isSafeInteger(data?.orderId) && data.orderId > 0
  const definitiveFailure = !alreadyUnresolved && res.status >= 400 && res.status < 500 && String(data?.code || '') !== 'GATEWAY_AMBIGUOUS'
  if (validSuccess || definitiveFailure) {
    unresolvedCheckoutKeys.delete(attemptKey)
    pendingCheckoutKeys.delete(storageKey(payload))
    try { sessionStorage.removeItem(storageKey(payload)) } catch {}
  }

  return {
    ok: validSuccess,
    unresolved: !validSuccess && !definitiveFailure,
    paid: Boolean(data?.paid),
    paymentUrl: String(data?.paymentUrl || ''),
    invoiceUrl: String(data?.invoiceUrl || ''),
    invoiceNumber: String(data?.invoiceNumber || ''),
    orderId: data?.orderId ?? null,
    subscriptionId: data?.subscriptionId ?? null,
    username: String(data?.username || ''),
    suggestion: String(data?.suggestion || ''),
    walletApplied: Number(data?.walletApplied) || 0,
    amountDue: Number(data?.amountDue) || 0,
    needed: Number(data?.needed) || 0,
    balance: Number(data?.balance) || 0,
    currency: String(data?.currency || BASE_CURRENCY),
    fulfillmentPending: Boolean(data?.fulfillmentPending),
    code: res.ok && !validSuccess ? 'CHECKOUT_RESPONSE_INVALID' : String(data?.code || ''),
    message: res.ok && !validSuccess ? 'وضعیت سفارش مشخص نشد؛ نتیجهٔ درخواست قبلی را دوباره بررسی کنید.' : String(data?.error || ''),
    status: res.status,
    gatewayLabel: String(data?.gatewayLabel || ''),
    providerAmount: data?.providerAmount == null ? null : Number(data.providerAmount),
    providerCurrency: String(data?.providerCurrency || ''),
  }
}

export async function fetchCheckoutGateways(currency?: string): Promise<CheckoutGatewayChoice[]> {
  const query = currency ? `?currency=${encodeURIComponent(currency)}` : ''
  const res = await fetch(`/api/payment/gateways${query}`, { cache: 'no-store' })
  if (!res.ok) return []
  const data = await res.json().catch(() => null)
  return Array.isArray(data?.gateways) ? data.gateways : []
}

export interface WalletBalanceDto { currency: string; balance: number }

export async function fetchWalletBalances(): Promise<WalletBalanceDto[]> {
  const res = await fetch('/api/me')
  if (!res.ok) return []
  const data = await res.json().catch(() => null)
  return Array.isArray(data?.walletBalances) ? data.walletBalances : []
}

export async function fetchWalletBalance(currency = BASE_CURRENCY): Promise<number> {
  const balances = await fetchWalletBalances()
  return walletDisplayBalance(Object.fromEntries(balances.map((item) => [item.currency, item.balance])), currency)
}

export const money = (n: number, currency = BASE_CURRENCY, locale = 'en-US') => formatCurrency(n, currency, locale)
