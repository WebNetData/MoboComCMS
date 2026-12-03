import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { getRawToken, requirePerm } from '@/modules/identity/server/access'
import { lockProductPricing } from '@/modules/catalog/server/price-history'
import { MAX_SALE_PAUSES, parseSalePauseChange, readSalePauses, SalePauseError } from '@/modules/catalog/domain/sale-pauses'

const bound = (productId: number) => ({ id: productId, sellerId: null, kind: 'VIRTUAL', digitalMode: 'MANUAL' })
const revision = (stored: string) => createHash('sha256').update(stored).digest('hex')

async function view(tx: Pick<Prisma.TransactionClient, 'product'>, productId: number) {
  const product = await tx.product.findFirst({
    where: bound(productId),
    select: {
      onlineSalePauses: true,
      variants: { orderBy: [{ active: 'desc' }, { id: 'asc' }], select: { id: true, name: true, active: true }, take: MAX_SALE_PAUSES },
    },
  })
  if (!product) return { supported: false as const }
  return {
    supported: true as const,
    revision: revision(product.onlineSalePauses),
    rules: readSalePauses(product.onlineSalePauses),
    variants: product.variants.slice(0, MAX_SALE_PAUSES - 1),
  }
}

export async function inspectSalePauses(productId: number) {
  return view(db, productId)
}

export async function changeSalePause(req: NextRequest, productId: number, input: Record<string, unknown>) {
  const token = await getRawToken(req)
  const actorId = Number(token?.uid)
  return db.$transaction(async tx => {
    if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '') && Number.isSafeInteger(actorId) && actorId > 0) {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${actorId} FOR UPDATE`
    }
    const actor = await requirePerm(req, 'cms.products', tx)
    if (!actor) throw new SalePauseError('دسترسی مجاز نیست', 403)
    await lockProductPricing(tx, productId)
    const current = await tx.product.findFirst({ where: bound(productId), select: { onlineSalePauses: true } })
    if (!current) throw new SalePauseError('این خدمت برای تنظیم توقف فروش در دسترس نیست', 404)
    const change = parseSalePauseChange(input, Date.now())
    if (revision(current.onlineSalePauses) !== change.expected) {
      throw new SalePauseError('وضعیت فروش تغییر کرد. صفحه را تازه کنید.', 409)
    }
    if (change.variantId !== null && change.pause && !await tx.productVariant.findFirst({ where: { id: change.variantId, productId }, select: { id: true } })) {
      throw new SalePauseError('طرح متعلق به این محصول نیست', 404)
    }
    const rules = readSalePauses(current.onlineSalePauses).filter(row => row.variantId !== change.variantId)
    if (change.pause) rules.push(change.pause)
    if (rules.length > MAX_SALE_PAUSES) throw new SalePauseError('سقف تنظیمات توقف فروش این محصول پر است', 409)
    rules.sort((left, right) => (left.variantId ?? 0) - (right.variantId ?? 0))
    const stored = JSON.stringify(rules)
    if (stored !== current.onlineSalePauses) {
      const changed = await tx.product.updateMany({ where: { ...bound(productId), onlineSalePauses: current.onlineSalePauses }, data: { onlineSalePauses: stored } })
      if (changed.count !== 1) throw new SalePauseError('وضعیت فروش هم‌زمان تغییر کرد', 409)
      await auditAdminStrict({
        req, actor, action: change.pause ? 'catalog.product.sales.pause' : 'catalog.product.sales.resume',
        targetType: 'product', targetId: productId, metadata: { variantId: change.variantId, until: change.pause?.until ?? null },
      }, tx)
    }
    return view(tx, productId)
  })
}
