import type { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { moduleGuard } from '@/extensions/server/modules'
import { requireUser } from '@/modules/identity/server/access'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { toMinor, minorToNumber, normalizeCurrency } from '@/shared/money'
import { db } from '@/platform/database/prisma'
import { ShippingError } from '@/modules/shipping/domain/shipping'
import { CarrierSettingsInputError } from '@/modules/shipping/domain/carriers'
import { CART_COOKIE, cartView } from '@/modules/store/server/cart'
import { adminShipment, adminShipments, createShipment, shipmentsForLabels, getCarrierSettings, carrierSettingsRevision, orderShipment, publicTracking, quoteOptions, saveCarrierSettings, updateShipment, updateShipmentParcel } from '@/modules/shipping/server/carriers'
import { tierStanding } from '@/modules/membership/server/tiers'
import { isMember } from '@/modules/membership/server/membership'
import { quotationByToken, quotationPreview } from '@/modules/store/server/quotations'
import { StoreError } from '@/modules/store/domain/store'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { clientIp, rateLimitHit, rateLimitStrict } from '@/platform/http/rate-limit'
import { RevisionError } from '@/modules/content/server/revisions'
import { promotionCode, promotionDiscount, promotionForMember } from '@/modules/promotions/server/promotions'
import { physicalShippingSubtotal } from '@/modules/shipping/domain/physical-subtotal'
import { simulateShippingPurchase, simulatorProducts } from '@/modules/shipping/server/purchase-simulator'
import { estimateProductDelivery } from '@/modules/shipping/server/product-estimate'
import { recordRedelivery } from '@/modules/shipping/server/carriers'
import { recordStoreProductStages } from '@/modules/analytics/server/store-funnel-collection'

const privateOk = (value: unknown, status = 200) => { const response = ok(value, status); response.headers.set('Cache-Control', 'private, no-store'); return response }
function failure(error: unknown) {
  if (error instanceof CarrierSettingsInputError) return err(error.message, 400, { code: error.code })
  if (error instanceof ShippingError || error instanceof StoreError) return err(error.message, error.status, { code: error.code })
  if (error instanceof JsonBodyError || error instanceof RevisionError) return err(error.message, error.status)
  if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) return err('اطلاعات هم‌زمان تغییر کرد؛ تازه کنید', 409, { code: 'CONFLICT' })
  console.error('[shipping.carriers]', error)
  return err('خطای داخلی؛ دوباره تلاش کنید', 500)
}
const positiveId = (value: unknown) => { const id = Number(value); return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : 0 }
type IdContext = { params: Promise<{ id: string }> }
const sameOrigin = (req: NextRequest) => !!req.headers.get('origin') && originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)
const shipAdmin = (req: NextRequest) => adminGuard(req, 'store', ['orders.manage'])

export async function GET_productEstimate(req: NextRequest) {
  const off = await moduleGuard('store'); if (off) return off
  if (!rateLimitHit(`shipping:estimate:${clientIp(req.headers)}`, 30).ok) return err('کمی بعد تلاش کنید', 429)
  const query = req.nextUrl.searchParams
  const variant = query.get('variant')
  if (variant !== null && !positiveId(variant)) return err('گزینهٔ کالا معتبر نیست', 400)
  try {
    return privateOk(await estimateProductDelivery({
      id: positiveId(query.get('product')), variantId: positiveId(variant) || null,
      province: query.get('province')?.trim() || '', city: query.get('city')?.trim() || '',
    }))
  } catch (error) { return failure(error) }
}

export async function GET_simulatorProducts(req: NextRequest) {
  const guard = await shipAdmin(req); if ('response' in guard) return guard.response
  if (!(await rateLimitStrict(`shipping:simulator-products:${guard.admin.id}`, 60, 60_000)).ok) return err('کمی بعد تلاش کنید', 429)
  try { return privateOk({ products: await simulatorProducts(req.nextUrl.searchParams.get('q') || '') }) }
  catch (error) { return failure(error) }
}

export async function POST_simulatorQuote(req: NextRequest) {
  if (!sameOrigin(req)) return err('درخواست باید از همین سایت ارسال شود', 403)
  const guard = await shipAdmin(req); if ('response' in guard) return guard.response
  if (!(await rateLimitStrict(`shipping:simulator-quote:${guard.admin.id}`, 30, 60_000)).ok) return err('کمی بعد تلاش کنید', 429)
  try { return privateOk(await simulateShippingPurchase(await readJsonObject(req, 4096))) }
  catch (error) { return failure(error) }
}

export async function GET_quotes(req: NextRequest) {
  const off = await moduleGuard('store'); if (off) return off
  const user = await requireUser(req); if (!user) return err('ابتدا وارد حساب خود شوید', 401)
  if (!(await rateLimitStrict(`shipping:quotes:${user.id}`, 120, 60000)).ok) return err('کمی بعد تلاش کنید', 429)
  try {
    const address = await db.userAddress.findFirst({ where: { id: positiveId(req.nextUrl.searchParams.get('addressId')), userId: user.id }, select: { province: true, city: true, lat: true, lng: true } })
    if (!address) return err('آدرس پیدا نشد', 404)
    let cart
    const token = req.nextUrl.searchParams.get('quotation')
    if (token) {
      const row = await quotationByToken(token)
      if (!row || row.userId !== user.id) return err('پیشنهاد برای این حساب در دسترس نیست', 404)
      const preview = await quotationPreview(token)
      if (!preview?.available || !preview.cart) return err(preview?.reason || 'پیشنهاد قابل پرداخت نیست', 409)
      cart = preview.cart
    } else cart = await cartView({ userId: user.id, token: req.cookies.get(CART_COOKIE)?.value || null })
    const currency = normalizeCurrency(cart.currency, 'IRT')
    const lines = cart.lines.map(line => ({ kind: line.kind, totalMinor: toMinor(line.lineTotal, currency) }))
    const subtotal = lines.reduce((sum, line) => sum + line.totalMinor, 0n)
    let discountMinor = token ? subtotal - toMinor(cart.itemsTotal, currency) : 0n
    const code = promotionCode(req.nextUrl.searchParams.get('discountCode'))
    if (!token && !code && 'bundleOffer' in cart && cart.bundleOffer) discountMinor = BigInt(cart.bundleOffer.amountMinor)
    if (code) {
      if (token || !/^[A-Z0-9_-]{3,32}$/.test(code) || cart.lines.some(line => 'openAmount' in line && line.openAmount)) return err('کد تخفیف برای این سبد قابل استفاده نیست', 409)
      const promotion = await promotionForMember(code, user.id)
      if (!promotion || promotion.membersOnly && !await isMember(user.id)) return err('کد تخفیف در دسترس نیست', 409)
      const quoted = promotionDiscount(promotion, { userId: user.id, planId: null, amountMinor: subtotal, currency, clubScope: 'STORE' })
      if (!quoted.ok) return err('کد تخفیف فعال یا قابل استفاده برای این مبلغ نیست', 409, { code: quoted.code })
      if (await db.promotionRedemption.count({ where: { promotionId: promotion.id, userId: user.id, status: { in: ['RESERVED', 'USED'] } } }) >= promotion.perUserLimit) return err('سهم استفاده از این کد تمام شده است', 409)
      discountMinor = quoted.discountMinor
    }
    const physical = cart.lines.filter(line => line.kind === 'PHYSICAL')
    const priced = physical.length ? await quoteOptions({ memberFree: (await tierStanding(user.id))?.freeShipping, lines: physical.map(line => ({ productId: line.productId, quantity: line.quantity })), dest: address, itemMinor: physicalShippingSubtotal(lines, discountMinor), currency }) : { enabled: false, weightGrams: 0, options: [], revision: '' }
    if (physical.length) await recordStoreProductStages('address', req.headers, physical.map(line => line.productId))
    return privateOk({ ...priced, currency, discountMinor: discountMinor.toString(), discount: minorToNumber(discountMinor, currency), itemsTotal: minorToNumber(subtotal - discountMinor, currency), options: priced.options.map(item => item.ok ? { ...item, feeMinor: item.feeMinor.toString() } : item) })
  } catch (error) { return failure(error) }
}

export async function GET_track(req: NextRequest) {
  if (!(await rateLimitStrict(`shipping:track:${req.headers.get('x-real-ip') || 'local'}`, 120, 60000)).ok) return err('کمی بعد تلاش کنید', 429)
  const disabled = await moduleGuard('store'); if (disabled) return disabled
  const found = await publicTracking(req.nextUrl.searchParams.get('code'))
  return found ? privateOk(found) : err('مرسوله‌ای با این کد پیدا نشد', 404)
}
export async function GET_carriers(req: NextRequest) {
  const g = await adminGuard(req, 'store', ['settings.manage', 'orders.manage']); if ('response' in g) return g.response
  try { const settings = await getCarrierSettings(); return privateOk({ settings, revision: carrierSettingsRevision(settings) }) } catch (error) { return failure(error) }
}
export async function PUT_carriers(req: NextRequest) {
  if (!sameOrigin(req)) return err('درخواست باید از همین سایت ارسال شود', 403)
  const g = await adminGuard(req, 'store', ['settings.manage', 'orders.manage']); if ('response' in g) return g.response
  try {
    if (!(await rateLimitStrict(`shipping:settings:${g.admin.id}`, 30, 60000)).ok) return err('کمی بعد تلاش کنید', 429)
    const body = await readJsonObject(req, 250000)
    if (typeof body.revision !== 'string' || !/^[a-f0-9]{64}$/.test(body.revision)) return err('نسخه تنظیمات را دوباره دریافت کنید', 409)
    const settings = await saveCarrierSettings(body.settings, { req, actor: g.admin, expected: body.revision })
    return privateOk({ settings, revision: carrierSettingsRevision(settings) })
  } catch (error) { return failure(error) }
}
export async function GET_shipments(req: NextRequest) {
  const g = await shipAdmin(req); if ('response' in g) return g.response
  const p = req.nextUrl.searchParams, ids = (p.get('ids') || '').split(',').map(positiveId).filter(Boolean)
  return privateOk(ids.length ? { rows: await shipmentsForLabels(ids) } : await adminShipments({
    status: p.get('status') || '', carrier: p.get('carrier') || '', q: p.get('q') || '', page: Number(p.get('page')) || 1,
    tracking: p.get('tracking') || '', days: Number(p.get('days')), sort: p.get('sort') || '', desk: p.get('desk') === '1',
  }))
}
export async function POST_shipments(req: NextRequest) {
  if (!sameOrigin(req)) return err('درخواست باید از همین سایت ارسال شود', 403)
  const g = await shipAdmin(req); if ('response' in g) return g.response
  try {
    if (!(await rateLimitStrict(`shipping:write:${g.admin.id}`, 40, 60000)).ok) return err('کمی بعد تلاش کنید', 429)
    const b = await readJsonObject(req, 32768)
    const consolidation = b.consolidationId === undefined ? undefined : { id: positiveId(b.consolidationId), version: positiveId(b.consolidationVersion) }
    if (consolidation && (!consolidation.id || !consolidation.version)) return err('نسخهٔ درخواست ارسال مشترک معتبر نیست', 400)
    const shipment = await createShipment({ orderId: positiveId(b.orderId), carrier: b.carrier, trackingCode: b.trackingCode, weightGrams: b.weightGrams, parcels: b.parcels, packages: b.packages, costRial: b.costRial, note: b.note, actorId: g.admin.id, audit: { req, actor: g.admin }, consolidation })
    return privateOk(await adminShipment(shipment.id), 201)
  } catch (error) { return failure(error) }
}
export async function GET_shipment(req: NextRequest, { params }: IdContext) {
  const g = await shipAdmin(req); if ('response' in g) return g.response
  const id = positiveId((await params).id), view = req.nextUrl.searchParams.get('order') === '1' ? await orderShipment(id) : await adminShipment(id)
  return view ? privateOk(view) : err('بارنامه پیدا نشد', 404)
}
export async function PATCH_shipment(req: NextRequest, { params }: IdContext) {
  if (!sameOrigin(req)) return err('درخواست باید از همین سایت ارسال شود', 403)
  const g = await shipAdmin(req); if ('response' in g) return g.response
  try {
    if (!(await rateLimitStrict(`shipping:write:${g.admin.id}`, 40, 60000)).ok) return err('کمی بعد تلاش کنید', 429)
    const id = positiveId((await params).id), b = await readJsonObject(req, 16384)
    if (b.action === 'failure' || b.action === 'reschedule') await recordRedelivery(id, positiveId(b.parcelId), b, { req, actor: g.admin })
    else if (b.parcelId !== undefined) await updateShipmentParcel({ shipmentId: id, parcelId: positiveId(b.parcelId), version: b.version, status: b.status, trackingCode: b.trackingCode, note: b.note, location: b.location, actorId: g.admin.id, audit: { req, actor: g.admin } })
    else await updateShipment({ id, status: b.status, trackingCode: b.trackingCode, note: b.note, location: b.location, costRial: b.costRial, actorId: g.admin.id, audit: { req, actor: g.admin } })
    return privateOk(await adminShipment(id))
  } catch (error) { return failure(error) }
}
