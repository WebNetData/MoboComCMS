import { PayError } from '@/modules/billing/domain/pay'
import { smsConnection } from '@/modules/billing/domain/pay-sms-heartbeat'
import { payAudit, payTransaction, type PayActor } from '../context'
import { authenticateSmsSource } from './authority'
import { sourceOperator } from './admin'

export async function configureSmsHeartbeat(actor: PayActor, input: Record<string, unknown>) {
  const { sourceId, sourceVersion, configVersion, intervalSeconds } = input
  if (Object.keys(input).length !== 4 || typeof sourceId !== 'string' || !/^[a-f0-9-]{36}$/.test(sourceId) ||
      !Number.isSafeInteger(sourceVersion) || Number(sourceVersion) < 1 || !Number.isSafeInteger(configVersion) || Number(configVersion) < 0 ||
      intervalSeconds !== null && (!Number.isSafeInteger(intervalSeconds) || Number(intervalSeconds) < 60 || Number(intervalSeconds) > 3600))
    throw new PayError('تنظیمات پایش اتصال معتبر نیست', 422, 'SMS_HEARTBEAT_INVALID')
  return payTransaction(async tx => {
    const fullAccess = await sourceOperator(actor, tx)
    const source = await tx.paySmsSource.findUnique({ where: { id: sourceId } })
    if (!source || source.ownerUserId !== actor.id && !fullAccess) throw new PayError('منبع برای ویرایش در دسترس نیست', 403)
    if (source.version !== sourceVersion || source.heartbeatConfigVersion !== configVersion) throw new PayError('تنظیمات منبع تغییر کرده است؛ فهرست را تازه کنید', 409, 'SMS_HEARTBEAT_CHANGED')
    if (source.heartbeatIntervalSeconds === intervalSeconds) return smsConnection(source, new Date(), true)
    const claim = await tx.paySmsSource.updateMany({
      where: { id: source.id, version: source.version, heartbeatConfigVersion: source.heartbeatConfigVersion, ownerUserId: source.ownerUserId },
      data: { heartbeatIntervalSeconds: intervalSeconds as number | null, heartbeatConfigVersion: { increment: 1 }, heartbeatAt: null, heartbeatSequence: null, heartbeatSourceVersion: null },
    })
    if (claim.count !== 1) throw new PayError('تنظیمات منبع هم‌زمان تغییر کرد', 409, 'SMS_HEARTBEAT_CHANGED')
    await payAudit(tx, actor, 'sms-heartbeat.configure', source.id, { intervalSeconds, configVersion: source.heartbeatConfigVersion + 1 })
    return smsConnection(await tx.paySmsSource.findUniqueOrThrow({ where: { id: source.id } }), new Date(), true)
  })
}

export async function receiveSmsHeartbeat(id: string, bearer: string, input: Record<string, unknown>) {
  const { version, sourceVersion, configVersion, sequence, sentAt } = input
  if (Object.keys(input).length !== 5 || version !== 1 || !Number.isSafeInteger(sourceVersion) || Number(sourceVersion) < 1 ||
      !Number.isSafeInteger(configVersion) || Number(configVersion) < 1 || !Number.isSafeInteger(sequence) || Number(sequence) < 1 ||
      typeof sentAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(sentAt) || !Number.isFinite(Date.parse(sentAt)))
    throw new PayError('ساختار پیام سلامت معتبر نیست', 422, 'SMS_HEARTBEAT_INVALID')
  return payTransaction(async tx => {
    const { source } = await authenticateSmsSource(tx, id, bearer)
    if (source.heartbeatIntervalSeconds === null) throw new PayError('پایش دوره‌ای این منبع فعال نیست', 409, 'SMS_HEARTBEAT_DISABLED')
    if (source.version !== sourceVersion || source.heartbeatConfigVersion !== configVersion) throw new PayError('نسخهٔ پایش منبع تغییر کرده است', 409, 'SMS_HEARTBEAT_CHANGED')
    const now = new Date(), sent = Date.parse(sentAt)
    if (sent > +now + 60000 || sent < +now - 300000) throw new PayError('زمان پیام سلامت معتبر نیست', 422, 'SMS_HEARTBEAT_TIME')
    const currentSequence = source.heartbeatSourceVersion === source.version ? source.heartbeatSequence : null
    const next = BigInt(Number(sequence))
    if (currentSequence !== null && next < currentSequence) throw new PayError('پیام سلامت قدیمی است', 409, 'SMS_HEARTBEAT_REPLAY')
    if (currentSequence === next) return { received: true, duplicate: true, serverReceivedAt: source.heartbeatAt!.toISOString(), financialApproval: false }
    if (source.heartbeatSourceVersion === source.version && source.heartbeatAt && +now < +source.heartbeatAt)
      throw new PayError('ساعت سرور از آخرین مشاهده عقب‌تر است؛ پس از اصلاح زمان همان پیام را دوباره بفرستید', 503, 'SMS_HEARTBEAT_CLOCK')
    const claim = await tx.paySmsSource.updateMany({
      where: { id, version: source.version, heartbeatConfigVersion: source.heartbeatConfigVersion, heartbeatSequence: source.heartbeatSequence, heartbeatSourceVersion: source.heartbeatSourceVersion },
      data: { heartbeatSequence: next, heartbeatSourceVersion: source.version, heartbeatAt: now },
    })
    if (claim.count !== 1) throw new PayError('پیام سلامت هم‌زمان تغییر کرد؛ همان پیام را دوباره بفرستید', 409, 'SMS_HEARTBEAT_CHANGED')
    return { received: true, duplicate: false, serverReceivedAt: now.toISOString(), financialApproval: false }
  })
}
