import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { StoreError } from '@/modules/store/domain/store'
import { MAX_SERVICE_DESTINATIONS, validateServiceDestination } from '@/modules/store/domain/service-destinations'

const select = { id: true, version: true, label: true, email: true, account: true, region: true } as const
const active = { status: 'ACTIVE', erasedAt: null } as const
const conflict = () => new StoreError('این مقصد تغییر کرده است؛ فهرست را تازه کنید', 409, 'DESTINATION_CHANGED')

async function activeOwner(tx: Prisma.TransactionClient, userId: number, lock = false) {
  // The canonical erasure transaction takes this same User row lock. No write can
  // recreate personal destinations after account erasure, or race the quota.
  if (lock && !process.env.DATABASE_URL?.startsWith('file:')) {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${userId} FOR UPDATE`
  }
  if (!await tx.user.findFirst({ where: { id: userId, ...active }, select: { id: true } })) {
    throw new StoreError('ابتدا وارد حساب فعال خود شوید', 401, 'ACCOUNT_UNAVAILABLE')
  }
}

export async function serviceDestinations(userId: number) {
  await activeOwner(db, userId)
  return db.storeServiceDestination.findMany({ where: { userId, user: { is: active } }, select, orderBy: { id: 'desc' }, take: MAX_SERVICE_DESTINATIONS })
}

export async function saveServiceDestination(userId: number, input: unknown, existing?: { id: number; version: number }) {
  let destination: ReturnType<typeof validateServiceDestination>
  try { destination = validateServiceDestination(input) }
  catch (error) { throw new StoreError(error instanceof Error ? error.message : 'اطلاعات مقصد معتبر نیست') }
  return db.$transaction(async tx => {
    await activeOwner(tx, userId, true)
    if (existing) {
      const claimed = await tx.storeServiceDestination.updateMany({ where: { id: existing.id, userId, version: existing.version }, data: { ...destination, version: { increment: 1 } } })
      if (claimed.count !== 1) throw conflict()
      return tx.storeServiceDestination.findUniqueOrThrow({ where: { id: existing.id }, select })
    }
    if (await tx.storeServiceDestination.count({ where: { userId } }) >= MAX_SERVICE_DESTINATIONS) throw new StoreError('حداکثر ۲۵ مقصد قابل ذخیره است', 409, 'DESTINATION_LIMIT')
    return tx.storeServiceDestination.create({ data: { userId, ...destination }, select })
  })
}

export async function deleteServiceDestination(userId: number, existing: { id: number; version: number }) {
  await db.$transaction(async tx => {
    await activeOwner(tx, userId, true)
    const claimed = await tx.storeServiceDestination.deleteMany({ where: { id: existing.id, userId, version: existing.version } })
    if (claimed.count !== 1) throw conflict()
  })
}
