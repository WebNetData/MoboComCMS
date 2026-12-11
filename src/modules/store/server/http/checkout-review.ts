import type { NextRequest } from 'next/server'
import { requireUser } from '@/modules/identity/server/access'
import { moduleGuard } from '@/extensions/server/modules'
import { userOpensSection } from '@/modules/account/server/section-access'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { previewStoreCheckout, type CheckoutCommand } from '@/modules/checkout/server/checkout'
import { cartCheckoutLines, CART_COOKIE } from '@/modules/store/server/cart'
import { quotationByToken, readQuotationLines } from '@/modules/store/server/quotations'
import { StoreError } from '@/modules/store/domain/store'
import { recordStoreProductStages } from '@/modules/analytics/server/store-funnel-collection'

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } })
const idOf = (value: unknown) => Number.isSafeInteger(Number(value)) && Number(value) > 0 && Number(value) <= 2147483647 ? Number(value) : null

/** Same-process V1 quote. Never creates an order or reserves a slot/stock/wallet. */
export async function POST_review(req: NextRequest) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const off = await moduleGuard('store'); if (off) return off
  const user = await requireUser(req); if (!user) return reply({ error: 'ابتدا وارد حساب خود شوید' }, 401)
  if (!await userOpensSection('store', user.id) || await sectionClosedFor('store', user.id)) return reply({ error: 'دسترسی به فروشگاه بسته است' }, 403)
  if (!(await rateLimitStrict(`store:checkout-review:${user.id}`, 60, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try {
    const body = await readJsonObject(req, 16384)
    const command: CheckoutCommand = { userId: user.id, email: user.email, idempotencyKey: `review:user:${user.id}`, siteUrl: req.nextUrl.origin,
      addressId: idOf(body.addressId), carrierId: typeof body.carrierId === 'string' ? body.carrierId.slice(0, 30) : null,
      delivery: body.delivery && typeof body.delivery === 'object' ? { date: String((body.delivery as Record<string, unknown>).date || '').slice(0, 10), slotId: String((body.delivery as Record<string, unknown>).slotId || '').slice(0, 20) } : null,
      gatewayRef: typeof body.gatewayRef === 'string' ? body.gatewayRef.slice(0, 80) : undefined,
      discountCode: typeof body.discountCode === 'string' ? body.discountCode.slice(0, 32) : undefined,
      shippingMode: body.shippingMode === 'PICKUP' ? 'PICKUP' : 'SHIP', gift: body.gift, dispatchChoice: body.dispatchChoice, storeOption: body.storeOption,
      payWith: body.payWith === 'wallet' ? 'wallet' : body.payWith === 'gateway' ? 'gateway' : undefined }
    let previewGuestToken: string | undefined
    if (typeof body.quotationToken === 'string') {
      const row = await quotationByToken(body.quotationToken)
      if (!row || row.userId !== user.id || typeof body.quotationFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(body.quotationFingerprint)) return reply({ error: 'پیش‌فاکتور برای این حساب در دسترس نیست' }, 404)
      command.lines = readQuotationLines(row.lines)
      command.storeQuotation = { id: row.id, fingerprint: String(body.quotationFingerprint) }
    } else if (body.kind === 'product') {
      command.productId = idOf(body.productId); command.variantId = idOf(body.variantId)
      if (!command.productId) return reply({ error: 'محصول معتبر نیست' }, 400)
    } else {
      previewGuestToken = req.cookies.get(CART_COOKIE)?.value
      command.lines = (await cartCheckoutLines({ userId: user.id, token: previewGuestToken || null }, true)).lines
    }
    const result = await previewStoreCheckout(command, previewGuestToken)
    if (!result.ok) return reply({ error: result.message, code: result.code }, result.status)
    const productIds = command.lines?.map(line => line.productId) ?? [command.productId!]
    await Promise.all([
      recordStoreProductStages('review', req.headers, productIds),
      command.carrierId ? recordStoreProductStages('shipping', req.headers, productIds) : undefined,
    ])
    return reply({ review: result.data })
  } catch (error) {
    if (req.signal.aborted) return reply({ error: 'بازبینی بسته شد' }, 499)
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message, ...('code' in error ? { code: error.code } : {}) }, error.status)
    throw error
  }
}
