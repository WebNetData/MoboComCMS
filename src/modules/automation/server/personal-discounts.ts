import { createHash, randomBytes } from 'node:crypto'
import { db } from '@/platform/database/prisma'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { AutomationError, renderMessage, type Facts, type Rule } from '@/modules/automation/domain/automation'
import { automationRecipeCopy } from '@/modules/automation/domain/notice-copy'
import { BASE_CURRENCY } from '@/shared/money/base'

export async function issuePersonalDiscount(input: {
  userId: number
  ruleId: number
  subjectKey: string
  actionIndex: number
  occurrence: string
  params: Record<string, string>
  facts: Facts
  trigger?: Rule['trigger']
}) {
  const { userId, ruleId, subjectKey, actionIndex, occurrence, params, facts, trigger } = input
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
    const withVisibleCode = (body: string) => {
      const message = body.slice(0, 500)
      return message.includes(code) ? message : `${message.slice(0, 499 - code.length)} ${code}`
    }
    const english = trigger ? automationRecipeCopy(trigger, { type: 'discount_user', params }, withCode) : null
    await createInboxEvent({
      userId, kind: 'AUTOMATION', dedupeKey: `auto:discount:${issueKey}`,
      titleFa: renderMessage(params.title || 'کد تخفیف شما', withCode).slice(0, 200),
      titleEn: english ? english.title.slice(0, 200) || 'Your discount code' : '',
      bodyFa: withVisibleCode(renderMessage(params.text, withCode)),
      bodyEn: english ? withVisibleCode(english.text) : '',
      href: '/cart',
      expiresAt,
    }, tx)
    return 'کد تخفیف صادر شد'
  })
}
