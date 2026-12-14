import { resolveNs } from 'node:dns/promises'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { hostingDriver } from '../drivers/registry'
import { hasCloudOperations, type ResourceReading } from '../drivers/operations'
import { binding, config, decode, refusal } from './common'

function clean(reading: ResourceReading) {
  const result: Record<string, string | number | boolean> = {}
  for (const key of ['status', 'plan', 'diskUsed', 'diskLimit', 'reverseDns', 'expiresAt'] as const) {
    const value = reading[key]
    if (typeof value === 'string' && value.length <= 253 && !/[\u0000-\u001f<>]/.test(value)) result[key] = value
  }
  for (const key of ['cpu', 'memoryMB', 'uptimeSeconds', 'snapshots'] as const) {
    const value = reading[key]
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) result[key] = value
  }
  if (typeof reading.automaticBackup === 'boolean') result.automaticBackup = reading.automaticBackup
  if (!result.status) refusal('پاسخ پایش معتبر نبود')
  return result
}

export async function observeResource(id: string, version: number) {
  if (!id || id.length > 128 || !Number.isSafeInteger(version) || !(await isModuleEnabled('hosting')))
    refusal('درخواست پایش معتبر نیست')
  const row = await db.hostingOperation.findUniqueOrThrow({
    where: { id },
    include: { provider: true, service: true, domain: { include: { tld: true } } },
  })
  const { service, domain, provider } = row
  if (
    row.version !== version ||
    row.status !== 'DONE' ||
    !['CREATE', 'REGISTER', 'RENEW'].includes(row.command) ||
    !provider.active ||
    config(provider.config).autoOperations !== true
  )
    refusal('عملیات یا اتصال فعال نیست')
  const snap = decode(row.snapshot)
  if (
    binding(provider) !== snap.binding ||
    snap.input.operationId !== row.id ||
    snap.connection.driver !== provider.driver
  )
    refusal('مشخصات اتصال تغییر کرده است')
  const input = { ...snap.input, observe: true }
  if (service && !domain && row.command === 'CREATE') {
    if (
      service.userId !== snap.ownerId ||
      service.providerId !== row.providerId ||
      service.id !== input.serviceId ||
      service.hostname !== input.name ||
      !service.externalId ||
      !['ACTIVE', 'SUSPENDED'].includes(service.status)
    )
      refusal('مالکیت سرویس تأیید نشد')
    input.resourceId = service.externalId
  } else if (domain && !service && row.command !== 'CREATE') {
    if (
      domain.userId !== snap.ownerId ||
      domain.tld.registrarId !== row.providerId ||
      domain.name !== input.name ||
      domain.id !== input.domainId ||
      provider.driver !== 'JOKER'
    )
      refusal('مالکیت دامنه تأیید نشد')
  } else refusal('منبع معتبر نیست')
  const owner = await db.user.findUnique({ where: { id: snap.ownerId }, select: { status: true, erasedAt: true } })
  if (!owner || owner.status !== 'ACTIVE' || owner.erasedAt) refusal('مالک سرویس فعال نیست')
  const driver = hostingDriver(snap.connection)
  if (!hasCloudOperations(driver)) return refusal('پایش این اتصال پشتیبانی نمی‌شود')
  const result = await driver.inspectOperation(input, '').catch(() => null)
  if (result?.state !== 'DONE' || !result.reading) return refusal('ارائه‌دهنده وضعیت منبع را تأیید نکرد')
  const reading = clean(result.reading)
  if (domain) {
    const names = await resolveNs(domain.name).catch(() => [])
    if (names.length) {
      reading.nameservers = names.sort().join(' · ')
      const expected = input.config.nameservers
      if (Array.isArray(expected) && expected.length)
        reading.dnsMatch =
          names
            .map((x) => x.toLowerCase())
            .sort()
            .join(',') ===
          expected
            .map((x) => String(x).toLowerCase().replace(/\.$/, ''))
            .sort()
            .join(',')
    }
  }
  return { reading, observedAt: new Date().toISOString() }
}
