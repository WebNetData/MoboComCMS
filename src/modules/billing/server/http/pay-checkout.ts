import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { readJsonObject } from '@/platform/http/read-json'
import { rateLimitStrict, clientIp } from '@/platform/http/rate-limit'
import { apiOk } from '@/modules/public-api/server/v1'
import { TransferError } from '@/modules/billing/domain/card-transfer'
import { PayError } from '@/modules/billing/domain/pay'
import { requestPayPayerOtp, verifyPayPayerOtp, payPayerCookie, payPayerChallengeCookie, startPayGateway, submitPayReceipt, payReceiptImage } from '@/modules/billing/server/pay'
import { payHttpFailure } from './pay'
import { scopeBalePayerCookie } from '@/modules/billing/server/pay'
import { claimCustomerPayment, customerPayments } from '@/modules/billing/server/pay'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { issuePayReceiptCode, verifyPayReceiptCode } from '@/modules/billing/server/pay'
import { requestPayRefund } from '../pay/refunds'
import { customerPayInvoiceMessages } from '../pay/invoice-messages'
import { recordCheckoutOpening } from '../pay/checkout-presentation'

export async function payCheckoutAction(req: NextRequest, context: { params: Promise<{ id: string; action: string }> }) {
  try {
    const { id, action } = await context.params
    if (action === 'opened' && req.method === 'POST') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      if (!(await rateLimitStrict('pay:checkout-opened:' + clientIp(req.headers), 45, 60000)).ok)
        throw new PayError('درخواست زیاد است', 429)
      await recordCheckoutOpening(id)
      return apiOk({ accepted: true })
    }
    if (!(await rateLimitStrict('pay:checkout-action:' + clientIp(req.headers), 90, 60000)).ok) throw new PayError('درخواست زیاد است', 429)
    const options = { httpOnly: true, secure: process.env.NODE_ENV === 'production' || req.nextUrl.protocol === 'https:', sameSite: 'lax' as const, path: `/api/pay/checkout/${id}` }
    if (action === 'otp' && req.method === 'POST') {
      const { challengeToken, ...result } = await requestPayPayerOtp(req, id, await readJsonObject(req, 3000))
      const response = NextResponse.json({ ok: true, data: result })
      response.cookies.set(payPayerChallengeCookie(id), challengeToken, { ...options, maxAge: result.expiresIn })
      return response
    }
    if (action === 'otp' && req.method === 'PUT') {
      const { token, expiresAt, phoneLast4 } = await verifyPayPayerOtp(req, id, await readJsonObject(req, 2000))
      const response = NextResponse.json({ ok: true, data: { verified: true, phoneLast4 } })
      response.cookies.set(payPayerCookie(id), token, { ...options, expires: expiresAt })
      response.cookies.set(payPayerChallengeCookie(id), '', { ...options, maxAge: 0 })
      return response
    }
    if (action === 'gateway' && req.method === 'POST') {
      const result = await startPayGateway(req, id, await readJsonObject(req, 2000)), response = apiOk(result)
      if (['MOBOCOM_PAY','CARD_TRANSFER'].includes(result.provider) && result.paymentUrl) {
        const collectionId = new URL(result.paymentUrl).pathname.match(/^\/pay\/bank\/([A-Za-z0-9_-]{32})$/)?.[1]
        if (collectionId) scopeBalePayerCookie(req, response, id, collectionId)
      }
      return response
    }
    if (action === 'receipt' && req.method === 'POST') return apiOk(await submitPayReceipt(req, id), 201)
    if (action === 'account' && req.method === 'POST') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.headers.get('host'))) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      return apiOk(await claimCustomerPayment(req, id))
    }
    if (action === 'receipt-verification' && req.method === 'POST') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.headers.get('host'))) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      return apiOk(await issuePayReceiptCode(req, id))
    }
    if (action === 'receipt-image' && req.method === 'GET') return await payReceiptImage(req, Number(req.nextUrl.searchParams.get('receiptId')), id)
    throw new PayError('پیدا نشد', 404)
  } catch (error) { return payHttpFailure(error instanceof TransferError ? new PayError(error.message, error.status) : error) }
}
export async function getPayReceiptVerification(req: NextRequest) {
  try {
    if (!(await rateLimitStrict('pay:receipt-verification:' + clientIp(req.headers), 30, 60_000)).ok)
      throw new PayError('درخواست زیاد است', 429)
    return apiOk(await verifyPayReceiptCode(req.nextUrl.searchParams.get('code') ?? ''))
  } catch (error) { return payHttpFailure(error) }
}
export async function getCustomerPayInvoices(req: NextRequest) {
  try {
    const payment = req.nextUrl.searchParams.get('messagesFor')
    if (payment !== null) {
      if (!(await rateLimitStrict('pay:invoice-messages:' + clientIp(req.headers), 100, 60000)).ok)
        throw new PayError('درخواست زیاد است', 429)
      return apiOk(await customerPayInvoiceMessages(req, payment))
    }
    return apiOk(await customerPayments(req))
  }
  catch (error) { return payHttpFailure(error) }
}
export async function postCustomerPayRefund(req: NextRequest) {
  try {
    const origin = req.headers.get('origin')
    if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
    if (!(await rateLimitStrict('pay:refund-request:' + clientIp(req.headers), 20, 60_000)).ok)
      throw new PayError('درخواست زیاد است', 429)
    return apiOk(await requestPayRefund(req, await readJsonObject(req, 4096)))
  } catch (error) { return payHttpFailure(error) }
}
export async function payReceiptImageHttp(req: NextRequest, context: { params: Promise<{ receiptId: string }> }) {
  try { return await payReceiptImage(req, Number((await context.params).receiptId)) }
  catch (error) { return payHttpFailure(error) }
}
