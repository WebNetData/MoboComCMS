import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { restoreValues, type Snapshot } from '@/modules/content/domain/revisions'
import { adoptEditorStock } from './locations'
import { RevisionError, type RestoreCommit } from '@/modules/content/server/revisions'
import { replaceProductRelationships } from '@/modules/catalog/server/product-relationships'
import { parseProductRelationships } from '@/modules/catalog/domain/product-relationships'
import { assertPreorderDelivery, productInput } from '@/modules/catalog/server/product-input'
import { replaceDeviceCompatibility } from './device-compatibility'

// Catalogue content only. Restoring a description must never rewind stock, money, orders or seller ownership.
const FIELDS = ['id', 'updatedAt', 'slug', 'name', 'nameEn', 'description', 'shortDescription', 'image', 'gallery', 'categoryId', 'brandId', 'warranty', 'faqs', 'specifications', 'purchaseInfo', 'seoTitle', 'seoDescription', 'weightGrams', 'shippingFragile', 'shippingBulky', 'featured', 'active'] as const
const CONDITION_FIELDS = ['condition', 'conditionGrade', 'conditionNotes', 'healthReport'] as const
export async function productRevisionState(id: number, tx: Prisma.TransactionClient = db): Promise<Record<string, unknown> | null> {
  const row = await tx.product.findUnique({ where: { id } })
  if (!row) return null
  const relationships = await tx.productRelationship.findMany({ where: { productId: id }, orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { kind: true, targetId: true } })
  const deviceCompatibility = await tx.productDeviceCompatibility.findMany({ where: { productId: id }, orderBy: [{ deviceModel: 'asc' }, { id: 'asc' }], select: { deviceModel: true, status: true, note: true, source: true } })
  return { ...Object.fromEntries(FIELDS.map(key => [key, row[key]])), ...Object.fromEntries(CONDITION_FIELDS.map(key => [key, row[key]])), __relations: JSON.stringify({ version: 2, relationships, deviceCompatibility }) }
}

export async function restoreProductRevision(id: number, snapshot: Snapshot, commit?: RestoreCommit) {
  return db.$transaction(async tx => {
    const before = await productRevisionState(id, tx)
    if (!before) throw new RevisionError('محصول پیدا نشد', 404)
    const data = restoreValues(snapshot, before), raw = data.__relations
    delete data.__relations
    const claimed = await tx.product.updateMany({ where: { id, updatedAt: before.updatedAt as Date }, data: { updatedAt: new Date() } })
    if (!claimed.count) throw new RevisionError('محصول هم‌زمان تغییر کرده است', 409)
    if (raw !== undefined) {
      const relations = JSON.parse(String(raw))
      if (relations.version !== 1 && relations.version !== 2) throw new RevisionError('نسخهٔ روابط محصول معتبر نیست', 422)
      await replaceProductRelationships(tx, id, parseProductRelationships(relations.relationships, id))
      if (relations.version === 2) await replaceDeviceCompatibility(tx, id, relations.deviceCompatibility)
    }
    const current = await tx.product.findUniqueOrThrow({ where: { id } }), validated = await productInput(data, current)
    const allowed = new Set<string>([...FIELDS.filter(key => key !== 'id' && key !== 'updatedAt'), ...CONDITION_FIELDS])
    const updated = await tx.product.update({ where: { id }, data: Object.fromEntries(Object.entries(validated.data).filter(([key]) => allowed.has(key))) })
    assertPreorderDelivery(updated)
    // A restored snapshot carries an old sellable count; location-tracked items keep their real units.
    await adoptEditorStock(tx, id)
    const after = (await productRevisionState(id, tx))!
    await commit?.(tx, before, after)
    return { before, after }
  }, { isolationLevel: 'Serializable', timeout: 30_000 })
}
