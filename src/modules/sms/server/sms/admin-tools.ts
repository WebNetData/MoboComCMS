import { db } from '@/platform/database/prisma'
import { eventPatternParams, normalizeMobile, renderTemplate, smsEvent } from '@/modules/sms/domain/sms'
import { notificationOffered } from '@/modules/notifications/domain/event-modules'
import { getModuleStates } from '@/extensions/server/modules'
import { runtimeOwnsBackgroundWork } from '@/modules/operations/server/runtime'
import { inspectPattern } from '@/modules/sms/server/ippanel'
import { apiKeyOf, getSmsConfig, isReady, publicSmsConfig } from './settings'
import { sendSmsResult } from './delivery'
import { SmsError } from './error'

/** Local evidence only: no provider calls, queue execution or customer payloads. */
export async function smsDiagnostics() {
  const where = { OR: [{ kind: { in: ['forms.stage-sms', 'sms.broadcast'] } }, { kind: 'notification.deliver', dedupeKey: { endsWith: ':sms' } }] }
  const [pending, failed, oldest, lease] = await Promise.all([
    db.backgroundJob.count({ where: { ...where, status: { in: ['QUEUED', 'RUNNING'] } } }),
    db.backgroundJob.count({ where: { ...where, status: 'FAILED' } }),
    db.backgroundJob.findFirst({ where: { ...where, status: { in: ['QUEUED', 'RUNNING'] } }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    db.setting.findUnique({ where: { key: 'lease.jobs.queue' }, select: { value: true } }),
  ])
  const expiry = lease?.value ? new Date(lease.value).getTime() : NaN
  return {
    jobs: { pending, failed, oldestPendingAt: oldest?.createdAt.toISOString() ?? null },
    runtime: {
      status: process.env.BACKGROUND_JOBS === 'false' ? 'EXTERNAL_REQUIRED' : runtimeOwnsBackgroundWork() ? 'INTERNAL_CONFIGURED' : 'INACTIVE',
      lastHeartbeatAt: null,
      // The scheduler's existing 55-second lease proves a claim, never successful delivery.
      lastQueueClaimAt: Number.isFinite(expiry) ? new Date(expiry - 55_000).toISOString() : null,
    },
  }
}

export async function savedSmsEvent(eventId: unknown, revision: unknown) {
  const def = typeof eventId === 'string' ? smsEvent(eventId) : undefined
  if (!def) throw new SmsError('رویداد پیامک را انتخاب کنید')
  const config = await getSmsConfig()
  if (typeof revision !== 'string' || publicSmsConfig(config).revision !== revision) throw new SmsError('تنظیمات تغییر کرده است؛ ابتدا تنظیمات فعلی را دریافت و ذخیره کنید', 409)
  const states = await getModuleStates()
  if (!notificationOffered(def.id, states) || ['STORE_RECEIPT', 'STORE_PICKUP_READY'].includes(def.id) && states.instore === false) throw new SmsError('ماژول رویداد غیرفعال است')
  return { def, config, setting: config.events[def.id] }
}

export async function inspectSmsEvent(eventId: unknown, revision: unknown) {
  const { config, setting } = await savedSmsEvent(eventId, revision)
  const key = apiKeyOf(config)
  if (!key || !setting.pattern) throw new SmsError('کلید API و کد پترن رویداد را ابتدا ذخیره کنید')
  const result = await inspectPattern(key, setting.pattern)
  if (!result.ok) throw new SmsError(result.error, 502)
  return { code: result.code, status: result.status, parameters: result.parameters }
}

/** The test uses synthetic content through the same rendering and provider path, with no business side effects. */
export async function testSmsEvent(input: { event: unknown; phone: unknown; revision: unknown; confirm: unknown; attemptId: unknown }, adminId: number, beforeSend: () => Promise<unknown>) {
  if (input.confirm !== true || typeof input.attemptId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.attemptId)) throw new SmsError('ارسال یک پیامک نمونه به شمارهٔ آزمایش را صریحاً تأیید کنید')
  const phone = normalizeMobile(input.phone)
  if (!phone) throw new SmsError('شمارهٔ آزمایش معتبر نیست')
  const { def, setting, config } = await savedSmsEvent(input.event, input.revision)
  if (!setting.enabled || !isReady(config)) throw new SmsError('رویداد و تنظیمات عمومی پیامک باید فعال و ذخیره شده باشند')
  const values: Record<string, string> = { name: 'مشتری نمونه', brand: 'موبوکام', title: 'پیام آزمایشی', body: 'این پیام برای آزمون تنظیمات ارسال شده است.', link: 'https://example.com', form: 'تعمیر آزمایشی', stage: 'پذیرش', message: 'دستگاه نمونه پذیرش شد.', invoice: 'TEST', amount: '۱۰۰۰ ریال', subject: 'آزمون پیامک', order: 'TEST', hours: '۲۴', kind: 'آزمایشی' }
  await beforeSend()
  return sendSmsResult({ phone, event: `TEST_${def.id}`, text: renderTemplate(setting.text, values), pattern: setting.pattern || undefined, params: eventPatternParams(def, setting, values), deliveryKey: `sms-event-test:${adminId}:${input.attemptId}` }, config)
}
