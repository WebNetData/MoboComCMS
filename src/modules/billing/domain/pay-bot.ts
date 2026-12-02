import { PayError, type PayPaymentStatus } from './pay'
import type { PayRoutingRule } from './pay-routing'
import { uniqueSmsJson } from './pay-sms-json'
import { normalizeMobile } from '@/modules/sms/domain/sms'

export const BOT_ACK_POLICIES = ['JSON_OK', 'JSON_SUCCESS', 'JSON_STATUS_TRUE', 'HTTP_2XX'] as const
export type BotAckPolicy = typeof BOT_ACK_POLICIES[number]
export type BotDeliveryStatus = 'WAITING' | 'QUEUED' | 'SENDING' | 'SENT' | 'UNKNOWN' | 'BLOCKED'
export interface PayBotIntegrationView {
  id: string; terminalId: string; active: boolean; version: number; callbackUrl: string
  ackPolicy: string; responseMode: string; keyPrefix: string; hasCallbackToken: boolean; routingRules: PayRoutingRule[]; routingVersion: number
  statusRecovery: boolean
  walletProfile?: string; walletReady?: boolean
}
export interface PayBotDeliveryView {
  deliveryAction?: string
  id: string; paymentId: string; externalId: string; terminalName: string; status: BotDeliveryStatus
  attempts: number; version: number; lastCode: string; httpStatus: number | null; updatedAt: string
  paymentStatus: PayPaymentStatus
  statusRecovery?: boolean
  canCheckStatus?: boolean
}
export interface BotPaymentInput {
  orderId: string; amountRial: string; userId: string; type: 'purchase' | 'renewal' | 'balance_increase'
  paymentCount?: number; membershipDays?: number
  customerName?: string; username?: string; phone?: string
}
const own = (input: Record<string, unknown>, allowed: string[]) => Object.keys(input).every(key => allowed.includes(key))

function decimalInteger(value: unknown, minimum: number, maximum = Number.MAX_SAFE_INTEGER): number | undefined {
  const number = typeof value === 'string' && /^(?:0|[1-9][0-9]{0,15}|-1)$/.test(value) ? Number(value) : value
  if (typeof number === 'number' && Number.isSafeInteger(number) && number >= minimum && number <= maximum) return number
}

function optionalInteger(value: unknown, minimum: number, field: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  const number = decimalInteger(value, minimum)
  if (number === undefined) throw new PayError(`مقدار ${field} باید یک عدد صحیح معتبر باشد`)
  return number
}

/** Only merchant-authenticated claims, never bank evidence or a canonical human identity. */
export function parseBotPayment(input: Record<string, unknown>): BotPaymentInput {
  if (!own(input, ['api_key','amount','order_id','user_id','username','first_name','phone_number','type','payment_count','register','membership_days','balance'])) throw new PayError('فیلد درخواست پرداخت پشتیبانی نمی‌شود')
  const amount = decimalInteger(input.amount, 1, 900_000_000_000_000)
  if (amount === undefined) throw new PayError('مبلغ باید عدد صحیح و معتبر به تومان باشد')
  if (typeof input.order_id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(input.order_id)) throw new PayError('شناسهٔ سفارش معتبر نیست')
  const userId = decimalInteger(input.user_id, 1)
  if (userId === undefined) throw new PayError('شناسهٔ کاربر ربات معتبر نیست')
  const { type } = input
  if (type !== 'purchase' && type !== 'renewal' && type !== 'balance_increase') throw new PayError('نوع سفارش پشتیبانی نمی‌شود')
  const paymentCount = optionalInteger(input.payment_count, 0, 'payment_count')
  const membershipDays = optionalInteger(input.membership_days, -1, 'membership_days')
  optionalInteger(input.register, 0, 'register')
  optionalInteger(input.balance, 0, 'balance')
  if (input.username != null && (typeof input.username !== 'string' || !/^[A-Za-z0-9_]{0,64}$/.test(input.username))) throw new PayError('نام کاربری ربات معتبر نیست')
  if (input.first_name != null && (typeof input.first_name !== 'string' || input.first_name.length > 160 || /[\u0000-\u001f]/.test(input.first_name))) throw new PayError('نام سفارش معتبر نیست')
  const customerName = typeof input.first_name === 'string' ? input.first_name.trim() : ''
  const username = typeof input.username === 'string' ? input.username : ''
  const phone = typeof input.phone_number === 'string' && input.phone_number.length <= 30 ? normalizeMobile(input.phone_number) : ''
  if (input.phone_number != null && input.phone_number !== '' && !phone) throw new PayError('شمارهٔ موبایل ارسال‌شده از ربات معتبر نیست')
  return { orderId: input.order_id, amountRial: (BigInt(amount) * 10n).toString(), userId: String(userId), type, paymentCount, membershipDays,
    ...(customerName && { customerName }), ...(username && { username }), ...(phone && { phone }) }
}

export function botCallbackUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > 500) throw new PayError('نشانی API ربات معتبر نیست')
  let url: URL
  try { url = new URL(value) } catch { throw new PayError('نشانی API ربات معتبر نیست') }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search || (url.port && url.port !== '443') || url.pathname !== '/api/payment') throw new PayError('نشانی تأیید ربات باید HTTPS و مسیر /api/payment باشد')
  return url.toString()
}

/** Explicit operator-selected compatibility profile; not a claim about an unknown bot. */
export function botAcknowledged(policy: string, status: number, body: string): boolean {
  if (status < 200 || status >= 300) return false
  let value: unknown
  try { value = JSON.parse(body) } catch { return policy === 'HTTP_2XX' }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return policy === 'HTTP_2XX'
  const data = value as Record<string, unknown>
  if (data.ok === false || data.success === false || data.status === false || data.status === 'error' || data.status === 'failed') return false
  if (policy === 'HTTP_2XX') return true
  return policy === 'JSON_OK' ? data.ok === true : policy === 'JSON_SUCCESS' ? data.status === 'success' : policy === 'JSON_STATUS_TRUE' ? data.status === true : false
}

export function isBotDeliveryId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
}

/** Recovery needs the destination's explicit proof for this order and delivery. */
export function botStatusDelivered(status: number, body: string, orderId: string, deliveryId: string): boolean {
  if (!Number.isInteger(status) || status < 200 || status >= 300 || !isBotDeliveryId(deliveryId)) return false
  try {
    const data = uniqueSmsJson(body)
    return Object.keys(data).length === 3 &&
      Object.hasOwn(data, 'order_id') && data.order_id === orderId &&
      Object.hasOwn(data, 'delivery_id') && data.delivery_id === deliveryId &&
      Object.hasOwn(data, 'status') && data.status === 'delivered'
  } catch {
    return false
  }
}
