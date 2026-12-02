'use client'

import { useEffect, useState } from 'react'

export type CarrierOption =
  | { ok: true; carrierId: string; name: string; kind: string; zone: string; fee: number; feeRial?: number; feeMinor: string; eta: string; scheduled: boolean; free: boolean; note: string; freeBy?: string; collect?: boolean; areaId?: string; areaLabel?: string; remainingRial?: number }
  | { ok: false; carrierId: string; name: string; reason: string; reasonCode?: string }
type Quote = { addressId: number; context: string; options: CarrierOption[]; weightGrams: number; revision: string; discount: number; itemsTotal: number; discountMinor: string }

/** Quotes belong to the selected address and destination; late replies cannot change its price. */
export function useCarrierQuotes(addressId: number, enabled: boolean, context = '', quotationToken = '', discountCode = '') {
  const [quote, setQuote] = useState<Quote | null>(null)
  const [failure, setFailure] = useState<{ addressId: number; context: string; message: string } | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setQuote(null); setFailure(null)
    if (!enabled || !addressId) return
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(`/api/shipping/quotes?addressId=${addressId}${quotationToken ? `&quotation=${encodeURIComponent(quotationToken)}` : ''}${discountCode ? `&discountCode=${encodeURIComponent(discountCode)}` : ''}`, { cache: 'no-store', signal: controller.signal })
        const body = await response.json()
        if (!response.ok || !Array.isArray(body?.options) || !Number.isFinite(body.weightGrams) || typeof body.revision !== 'string' || !Number.isFinite(body.itemsTotal) || !Number.isFinite(body.discount) || typeof body.discountMinor !== 'string' || body.options.some((o: CarrierOption) => !o || typeof o.ok !== 'boolean' || typeof o.carrierId !== 'string')) throw new Error('QUOTES_UNAVAILABLE')
        if (!controller.signal.aborted) setQuote({ addressId, context, options: body.options, weightGrams: body.weightGrams, revision: body.revision, discount: body.discount, itemsTotal: body.itemsTotal, discountMinor: body.discountMinor })
      } catch {
        if (!controller.signal.aborted) setFailure({ addressId, context, message: 'هزینهٔ ارسال دریافت نشد. دوباره تلاش کنید یا آدرس دیگری انتخاب کنید.' })
      }
    }
    const timer = window.setTimeout(() => { void load() }, discountCode ? 250 : 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [addressId, context, enabled, attempt, quotationToken, discountCode])

  const active = enabled && !!addressId
  return {
    carriers: active && quote?.addressId === addressId && quote.context === context ? quote : null,
    error: active && failure?.addressId === addressId && failure.context === context ? failure.message : '',
    retry: () => { setFailure(null); setQuote(null); setAttempt(value => value + 1) },
  }
}
