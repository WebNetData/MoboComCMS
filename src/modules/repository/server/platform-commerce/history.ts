import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { RepoError } from '@/modules/repository/domain/repository'
import { parsePlatformHistoryQuery, type PlatformHistory } from '@/modules/repository/domain/platform-history'
import { serializePlatformReceipt, platformUser } from './views'

export async function getPlatformHistory(req: NextRequest, query: unknown): Promise<PlatformHistory> {
  if (!req) throw new RepoError('ابتدا وارد حساب خود شوید', 401)
  return db.$transaction(async tx => {
    const user = await platformUser(req, tx)
    let page: number
    try {
      page = parsePlatformHistoryQuery(query).page
    } catch {
      throw new RepoError('پارامترهای درخواست نامعتبر است', 422)
    }
    const where = { userId: user.id }
    const [total, rows] = await Promise.all([
      tx.repoPlatformPurchase.count({ where }),
      tx.repoPlatformPurchase.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * 25,
        take: 25,
        select: {
          id: true,
          requestId: true,
          operation: true,
          licenseId: true,
          months: true,
          priceMinor: true,
          currency: true,
          entitlementUntil: true,
          createdAt: true,
        },
      }),
    ])
    return { rows: rows.map(row => serializePlatformReceipt(row, false)), total, page, pageSize: 25 }
  }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 })
}
