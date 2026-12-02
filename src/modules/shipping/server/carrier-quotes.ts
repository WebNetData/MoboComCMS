import { minorToNumber, normalizeCurrency } from '@/shared/money'
import { etaLabel, quotes, rialToMinor, type CarrierSettings, type Quote } from '@/modules/shipping/domain/carriers'
import type { GeoPoint } from '@/modules/shipping/domain/delivery-areas'
import { ShippingError } from '@/modules/shipping/domain/shipping'

export type CarrierQuoteInput = {
  dest: { province: string; city: string }
  destGeo?: GeoPoint | null
  weightGrams: number
  itemMinor: bigint
  currency: string
  fragile?: boolean
  bulky?: boolean
  memberFree?: boolean
  now?: Date
}

export type PricedQuote = Extract<Quote, { ok: true }> & { feeMinor: bigint; fee: number; eta: string }

/** Pure server pricing projection shared by checkout and the quote endpoint. */
export function quoteCarrierOptions(settings: CarrierSettings, input: CarrierQuoteInput) {
  const currency = normalizeCurrency(input.currency, 'IRT')
  const toRial = currency === 'IRR' ? 1n : currency === 'IRT' || currency === 'TMN' ? 10n : 0n
  if (toRial === 0n) return {
    enabled: settings.enabled, weightGrams: input.weightGrams,
    options: settings.carriers.filter(carrier => carrier.enabled).map(carrier => ({
      ok: false as const, carrierId: carrier.id, name: carrier.name,
      reason: 'هزینهٔ ارسال برای واحد پول سفارش قابل محاسبه نیست', reasonCode: 'CURRENCY_UNSUPPORTED' as const,
    })),
  }
  const itemRialBig = input.itemMinor * toRial
  const itemRial = itemRialBig > BigInt(Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : Number(itemRialBig)
  const list = quotes(settings, {
    dest: input.dest, destGeo: input.destGeo, weightGrams: input.weightGrams,
    itemRial, fragile: input.fragile, bulky: input.bulky, now: input.now,
  })
  const options = list.map((item) => {
    if (!item.ok) return item
    const memberWaiver = input.memberFree === true && !item.collect
    const feeMinor = memberWaiver ? 0n : rialToMinor(item.feeRial, currency) ?? 0n
    const { remainingRial, ...quote } = item
    return {
      ...quote,
      ...(memberWaiver ? { free: true, freeBy: item.freeBy || 'ارسال رایگان ویژه اعضا' } : remainingRial !== undefined ? { remainingRial } : {}),
      feeMinor, fee: minorToNumber(feeMinor, currency), eta: etaLabel(item.etaMin, item.etaMax),
    }
  })
  return { enabled: settings.enabled, weightGrams: input.weightGrams, options }
}

export function chooseCarrierQuote(options: ReturnType<typeof quoteCarrierOptions>['options'], carrierId?: unknown): PricedQuote {
  const available = options.filter((item): item is PricedQuote => item.ok)
  if (!available.length) throw new ShippingError('برای این نشانی روش ارسال در دسترس نیست؛ نشانی دیگری انتخاب کنید یا با پشتیبانی تماس بگیرید', 409, 'NO_CARRIER')
  const wanted = String(carrierId || '')
  const chosen = wanted ? available.find((item) => item.carrierId === wanted) : available[0]
  if (!chosen) throw new ShippingError('روش ارسال انتخاب‌شده برای این نشانی در دسترس نیست', 409, 'CARRIER_UNAVAILABLE')
  return chosen
}
