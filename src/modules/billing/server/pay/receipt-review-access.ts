import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { PayError } from '@/modules/billing/domain/pay'

/** Only full-access staff can review receipts when they are a party to the payment. */
export async function canReviewOwnPayReceipt(tx: Prisma.TransactionClient, req: NextRequest, actorId: number) {
  const admin = await requirePerm(req, 'mobocom-pay.manage', tx)
  return Boolean(admin && admin.id === actorId && actorHasFullAccess(admin))
}

export async function assertOwnPayReceiptReview(tx: Prisma.TransactionClient, req: NextRequest, actorId: number) {
  if (!await canReviewOwnPayReceipt(tx, req, actorId)) {
    throw new PayError('بررسی رسید پرداخت خودتان به دسترسی مدیر کل نیاز دارد', 403)
  }
}
