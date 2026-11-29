import type { Prisma } from '@prisma/client'

export const dayMs = 86_400_000
export const automaticSettlement = ['AUTO']
export const reviewedSettlement = ['MANUAL', 'REVIEWED_NOTICE']
export const paidBotUndelivered: Prisma.PayPaymentWhereInput = {
  status: 'PAID', botDelivery: { is: { status: { not: 'SENT' } } },
}

export function merchantBankPayments(methods: string[], now: Date): Prisma.PayBaleCollectionWhereInput {
  return {
    status: 'PAID', paidAt: { gte: new Date(+now - dayMs) },
    settlementMethod: { in: methods }, invoice: { payCollection: { isNot: null } },
  }
}
