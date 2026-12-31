import type { Locale } from '@/i18n/dictionaries'

export function membershipAccountPath(locale: Locale, query = new URLSearchParams()) {
  const params = new URLSearchParams(query)
  if (locale === 'en') params.set('locale', 'en')
  const search = params.toString()
  return search ? '/vip/account?' + search : '/vip/account'
}

/** A fragment alone cannot route a visitor past a custom VIP landing on the server. */
export function membershipPlansPath(locale: Locale) {
  return (locale === 'en' ? '/en/vip' : '/vip') + '?plans=1#plans'
}

export function membershipPricingRequest(params: { plan?: unknown; plans?: unknown }) {
  const selectedPlanId = membershipPlanSelection(params.plan)
  return { selectedPlanId, showPricing: selectedPlanId !== null || params.plans === '1' }
}

export function membershipPlanSelection(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value)) return null
  const id = Number(value)
  return id <= 2147483647 ? id : null
}

const englishErrors = new Map([
  ['MEMBERSHIP_DISABLED', 'VIP membership is currently unavailable.'],
  ['MEMBERSHIP_PLAN_NOT_FOUND', 'This membership plan is no longer available.'],
  ['PLAN_ENDED', 'Enrollment for this plan has closed.'],
  ['PLAN_FULL', 'This membership plan has reached capacity.'],
  ['GIFT_NOT_FOR_GROUPS', 'Group plans cannot be purchased as gifts.'],
  ['GIFT_EMAIL', 'Enter a valid recipient email address.'],
  ['GIFT_NO_TRIAL', 'Trials cannot be purchased as gifts.'],
  ['GIFT_INVALID', 'This gift code is invalid.'],
  ['GIFT_USED', 'This gift code has already been used.'],
  ['GIFT_PLAN_GONE', 'This gift plan is no longer available. Contact support.'],
  ['ALREADY_LIFETIME', 'Your lifetime membership does not need renewal.'],
  ['NO_TRIAL', 'This plan does not have a trial.'],
  ['TRIAL_FOR_NEW', 'Trials are available to people without active membership.'],
  ['TRIAL_USED', 'You have already used a trial for this tier.'],
  ['TRIAL_IS_PAID', 'This trial requires payment.'],
  ['MEMBERSHIP_FREE_TRIAL', 'Start this free trial without a payment.'],
  ['OFFER_TOO_LOW', 'Enter an amount that meets the minimum for this plan.'],
  ['CREDIT_COVERS_PRICE', 'Your membership credit is more than this plan costs. Choose a longer plan.'],
  ['INSUFFICIENT_FUNDS', 'Your wallet balance is too low.'],
  ['NO_GATEWAY', 'There is no payment gateway for this currency.'],
  ['GATEWAY_CURRENCY_MISMATCH', 'Choose a gateway that supports this currency.'],
  ['NO_MEMBERSHIP', 'You do not have an active membership.'],
  ['NO_PLAN', 'Choose a renewal plan for this membership.'],
])

export function membershipEnglishError(code: unknown, fallback: string) {
  if (typeof code !== 'string') return fallback
  if (code.startsWith('PROMOTION_')) return 'The discount code is invalid or no longer available.'
  return englishErrors.get(code) || fallback
}
