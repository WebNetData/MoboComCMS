import { createHash, randomBytes } from 'node:crypto'
import { db } from '@/platform/database/prisma'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { AutomationError, renderMessage, type Facts } from '@/modules/automation/domain/automation'
import { BASE_CURRENCY } from '@/shared/money/base'

export async function issuePersonalDiscount(input: {
  userId: number
  ruleId: number
  subjectKey: string
  actionIndex: number
  occurrence: string
  params: Record<string, string>
  facts: Facts
}) {
  const { userId, ruleId, subjectKey, actionIndex, occurrence, params, facts } = input
  const issueKey = createHash('sha256').update(JSON.stringify([ruleId, subjectKey, actionIndex, occurrence, userId])).digest('hex')
  return db.$transaction(async tx => {
    if (!await tx.user.findFirst({ where: { id: userId, status: 'ACTIVE', erasedAt: null }, select: { id: true } })) {
      throw new AutomationError('حساب دریافت‌کننده فعال نیست')
    }
    const now = new Date()
    const expiresAt = new Date(now.getTime() + Number(params.days) * 86_400_000)
    const code = `MC${randomBytes(8).toString('hex').toUpperCase()}`
    const created = await tx.promotion.createMany({
      data: [{
        code, recipientUserId: userId, automationIssueKey: issueKey,
        kind: 'PERCENT', percentBps: Math.round(Number(params.percent) * 100), currency: BASE_CURRENCY,
        maxUses: 1, perUserLimit: 1, startsAt: now, endsAt: expiresAt,
      }],
      skipDuplicates: true,
    })
    if (!created.count) {
      const previous = await tx.promotion.findUnique({ where: { automationIssueKey: issueKey }, select: { recipientUserId: true } })
      if (previous?.recipientUserId === userId) return 'کد تخفیف قبلاً صادر شده'
      throw new AutomationError('صدور کد تخفیف انجام نشد')
    }
    const withCode = { ...facts, code }
    const message = renderMessage(params.text, withCode).slice(0, 500)
    await createInboxEvent({
      userId, kind: 'AUTOMATION', dedupeKey: `auto:discount:${issueKey}`,
      titleFa: renderMessage(params.title || 'کد تخفیف شما', withCode).slice(0, 200),
      titleEn: 'Your personal discount',
      bodyFa: message.includes(code) ? message : `${message.slice(0, 499 - code.length)} ${code}`,
      bodyEn: `Use discount code ${code} when you check out.`,
      href: '/cart',
      expiresAt,
    }, tx)
    return 'کد تخفیف صادر شد'
  })
}
