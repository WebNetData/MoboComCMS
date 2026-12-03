import { db } from '@/platform/database/prisma'
import type { Prisma } from '@prisma/client'
import { parcelWeight, type CarrierSettings } from '@/modules/shipping/domain/carriers'
import { parseGeoPoint } from '@/modules/shipping/domain/delivery-areas'
import { chooseCarrierQuote, quoteCarrierOptions, type PricedQuote } from '@/modules/shipping/server/carrier-quotes'
import { getCarrierSettings, carrierSettingsRevision } from './settings'
import { freezeReadyFirstDispatch, type PhysicalDispatchLine } from '@/modules/shipping/domain/physical-dispatch-plan'
import { physicalShippingSubtotal } from '@/modules/shipping/domain/physical-subtotal'
import { ShippingError } from '@/modules/shipping/domain/shipping'

export type LineWeight = { productId: number | null; quantity: number }
export type PriceQuote = PricedQuote
type Reader = Pick<Prisma.TransactionClient, 'product' | 'setting'>
export async function parcelRequirements(lines: LineWeight[], settings: CarrierSettings, reader: Reader = db) {
  const ids = [...new Set(lines.flatMap(line => line.productId ? [line.productId] : []))]
  const products = await reader.product.findMany({ where: { id: { in: ids } }, select: { id: true, weightGrams: true, kind: true, shippingFragile: true, shippingBulky: true } })
  const physical = lines.flatMap(line => { const product = products.find(p => p.id === line.productId); return product?.kind === 'PHYSICAL' ? [{ ...line, product }] : [] })
  return { weightGrams: parcelWeight(physical.map(line => ({ quantity: line.quantity, weightGrams: line.product.weightGrams || 0 })), settings), fragile: physical.some(line => line.product.shippingFragile), bulky: physical.some(line => line.product.shippingBulky) }
}
export async function linesWeight(lines: LineWeight[], settings: CarrierSettings) { return (await parcelRequirements(lines, settings)).weightGrams }
type Input = { lines: LineWeight[]; dest: { province: string; city: string; lat?: unknown; lng?: unknown }; itemMinor: bigint; currency: string; memberFree?: boolean }
export async function quoteOptions(input: Input, tx?: Prisma.TransactionClient) {
  // Keep the accepted tariff stable until this checkout commits; Admin updates wait.
  if (tx && /^postgres/.test(process.env.DATABASE_URL || '')) {
    // Materialize the legacy default so first-time configuration cannot slip past an absent-row lock.
    await tx.$executeRaw`INSERT INTO "Setting" ("key", "value") VALUES ('shipping.carriers.v1', '{}') ON CONFLICT ("key") DO NOTHING`
    await tx.$queryRaw`SELECT "key" FROM "Setting" WHERE "key" = 'shipping.carriers.v1' FOR SHARE`
  }
  const settings = await getCarrierSettings(tx)
  const requirements = await parcelRequirements(input.lines, settings, tx || db)
  // Saved order snapshots historically encode coordinates as decimal strings.
  const coordinate = (value: unknown) => typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : value
  return { ...quoteCarrierOptions(settings, { ...input, ...requirements, destGeo: parseGeoPoint({ lat: coordinate(input.dest.lat), lng: coordinate(input.dest.lng) }) }), revision: carrierSettingsRevision(settings) }
}
export async function checkoutCarrier(input: Input & { carrierId?: unknown }, tx?: Prisma.TransactionClient): Promise<(PriceQuote & { weightGrams: number; quoteRevision: string }) | null> {
  const priced = await quoteOptions(input, tx)
  if (!priced.enabled) return null
  return { ...chooseCarrierQuote(priced.options, input.carrierId), weightGrams: priced.weightGrams, quoteRevision: priced.revision }
}

type ReadyFirstQuoteInput = Omit<Input, 'lines' | 'itemMinor'> & {
  lines: readonly (PhysicalDispatchLine & LineWeight & { totalMinor: bigint })[]
  discountMinor: bigint
  carrierId: string
  expectedRevision: string
}

export async function quoteReadyFirstDispatch(input: ReadyFirstQuoteInput, tx?: Prisma.TransactionClient) {
  const plan = freezeReadyFirstDispatch(input.lines)
  const groups = []
  for (const group of plan.groups) {
    const included = (line: PhysicalDispatchLine) => group.lines.includes(line.line)
    const quote = await checkoutCarrier({
      carrierId: input.carrierId, dest: input.dest, currency: input.currency, memberFree: input.memberFree,
      lines: input.lines.filter(included), itemMinor: physicalShippingSubtotal(input.lines, input.discountMinor, included),
    }, tx)
    if (!quote || quote.scheduled || quote.collect || quote.quoteRevision !== input.expectedRevision) {
      throw new ShippingError('تعرفه یا روش ارسال برای دو بسته در دسترس نیست', 409, 'DISPATCH_CHOICE_UNAVAILABLE')
    }
    groups.push({ ...group, feeMinor: quote.feeMinor.toString(), eta: quote.eta, weightGrams: quote.weightGrams })
  }
  return { plan, groups, feeMinor: groups.reduce((sum, group) => sum + BigInt(group.feeMinor), 0n) }
}
