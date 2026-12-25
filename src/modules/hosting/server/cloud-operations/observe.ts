import { resolveNs } from 'node:dns/promises'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { userOpensSection } from '@/modules/account/server/section-access'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { hostingDriver } from '../drivers/registry'
import { hasCloudOperations, type ResourceReading } from '../drivers/operations'
import { cleanResourceMetrics, includedTraffic } from '@/modules/hosting/domain/resource-usage'
import { proxmoxArchiveId, recoveryBindingSupported } from '@/modules/hosting/domain/recovery'
import { confirmedProxmoxSnapshots, confirmedWhmBackups } from './recovery'
import { binding, config, decode, hash, refusal } from './common'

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

type ObservationReader = Pick<Prisma.TransactionClient, 'hostingService' | 'hostingOperation' | 'accessRestriction'>
type ResourceBinding = { hostname: string; externalId: string }

function observationScope(userId: number, operationId: string, provider: Parameters<typeof binding>[0], service: ResourceBinding) {
  return hash([userId, operationId, binding(provider), service.hostname, service.externalId])
}

export async function memberObservationOperation(userId: number, serviceId: number, reader: ObservationReader = db) {
  if (!await userOpensSection('hosting', userId, true) || await sectionClosedFor('hosting', userId)) return null
  if (await globalAuthenticationDenied(userId, new Date(), reader)) return null
  const service = await reader.hostingService.findFirst({
    where: {
      id: serviceId, userId, status: { in: ['ACTIVE', 'SUSPENDED'] }, externalId: { not: '' },
      user: { status: 'ACTIVE', erasedAt: null },
    },
    select: { hostname: true, externalId: true, provider: true, product: { select: { bandwidthMbps: true } } },
  })
  const provider = service?.provider
  if (!service || !provider?.active) return null
  const settings = config(provider.config)
  if (settings.autoOperations !== true || !hasCloudOperations(hostingDriver({
    driver: provider.driver, url: '', username: '', secret: '', config: settings,
  }))) return null

  const operation = await reader.hostingOperation.findFirst({
    where: {
      serviceId, providerId: provider.id, domainId: null, command: 'CREATE', status: 'DONE',
      service: { userId, providerId: provider.id, status: { in: ['ACTIVE', 'SUSPENDED'] }, externalId: { not: '' } },
    },
    select: { id: true, version: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  })
  if (!operation) return null
  const trafficPeriod = provider.driver === 'PROXMOX' ? 'uptime' : provider.driver === 'HETZNER_CLOUD' ? 'billing'
    : provider.driver === 'CPANEL' ? 'calendar' : null
  return {
    ...operation,
    trafficPeriod,
    portMbps: trafficPeriod === 'uptime' && service.product.bandwidthMbps > 0 ? service.product.bandwidthMbps : null,
    scope: observationScope(userId, operation.id, provider, service),
  } as const
}

async function probeResource(
  id: string,
  version: number,
  member?: { userId: number; serviceId: number; scope?: string; metricsOnly?: boolean },
  recoverySnapshotPage?: number,
) {
  if (!id || id.length > 128 || !Number.isSafeInteger(version) || !(await isModuleEnabled('hosting')))
    refusal('درخواست پایش معتبر نیست')
  const row = await db.hostingOperation.findUniqueOrThrow({
    where: { id },
    include: { provider: true, service: true, domain: { include: { tld: true } } },
  })
  const { service, domain, provider } = row
  if (recoverySnapshotPage && (!service || domain || service.status !== 'ACTIVE' ||
      !recoveryBindingSupported(provider.driver, service.externalId, service.cycle, service.powerState, provider.username)))
    refusal('نسخهٔ بازیابی برای این سرویس در دسترس نیست')
  if (member && (!service || domain || service.id !== member.serviceId || service.userId !== member.userId
    || (member.scope && observationScope(member.userId, id, provider, service) !== member.scope)
    || await globalAuthenticationDenied(member.userId)
    || !await userOpensSection('hosting', member.userId, true) || await sectionClosedFor('hosting', member.userId)))
    refusal('مالکیت سرویس تأیید نشد')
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
  const input = { ...snap.input, observe: true, metricsOnly: member?.metricsOnly === true, recoverySnapshotPage }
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
  if (recoverySnapshotPage && !driver.staffCapabilities?.includes('rebuild')) refusal('بازیابی این اتصال پشتیبانی نمی‌شود')
  const result = await driver.inspectOperation(input, '').catch(() => null)
  if (result?.state !== 'DONE') return refusal('ارائه‌دهنده وضعیت منبع را تأیید نکرد')
  return { result, input, domain, snap, provider }
}

export async function serviceRecoveryInventory(serviceId: number, snapshotPage = 1) {
  const created = await db.hostingOperation.findFirst({
    where: { serviceId, command: 'CREATE', status: 'DONE' },
    orderBy: { createdAt: 'asc' }, select: { id: true, version: true },
  })
  if (!created) return refusal('مالکیت سرویس روی سامانه تأیید نشده است')
  const { result, input, snap, provider } = await probeResource(created.id, created.version, undefined, snapshotPage)
  if (!result.recovery) return refusal('ارائه‌دهنده نسخه‌های بازیابی را تأیید نکرد')
  if (provider.driver === 'CPANEL' && input.resourceId) {
    const { backups, hasOlder } = await confirmedWhmBackups(db, {
      serviceId, providerId: provider.id, ownerId: snap.ownerId, binding: snap.binding,
      resourceId: input.resourceId, hostname: input.name, namespace: input.namespace,
    }, snapshotPage)
    return { serviceId, ...result.recovery, hasOlderSnapshots: hasOlder,
      images: backups.map(backup => ({ id: backup.id, kind: 'backup' as const, createdAt: backup.updatedAt.toISOString() })) }
  }
  const { images } = result.recovery
  const confirmed = provider.driver === 'PROXMOX' && input.resourceId ? await confirmedProxmoxSnapshots(db, {
    serviceId, providerId: provider.id, ownerId: snap.ownerId, binding: snap.binding,
    resourceId: input.resourceId, hostname: input.name,
  }, images.map(image => image.id)) : null
  return { serviceId, ...result.recovery, images: confirmed
    ? images.filter(image => confirmed.has(image.id) || (image.kind === 'backup' && proxmoxArchiveId(image.id)))
    : images }
}

export async function observeResource(
  id: string,
  version: number,
  member?: { userId: number; serviceId: number; scope?: string; metricsOnly?: boolean },
) {
  const { result, input, domain, provider } = await probeResource(id, version, member)
  if (!result.reading) return refusal('ارائه‌دهنده وضعیت منبع را تأیید نکرد')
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
  // Alerts use the measured percentage. Chart values are rounded by cleanResourceMetrics.
  const capacityPercent = member?.metricsOnly
    ? { ...result.reading.capacityPercent, cpu: result.reading.metrics?.cpuPercent }
    : undefined
  const traffic = result.reading.includedTraffic
  const observedAt = new Date().toISOString()
  const accountTraffic = provider.driver === 'CPANEL' && result.reading.accountTraffic?.period === observedAt.slice(0, 7)
    ? result.reading.accountTraffic : undefined
  return {
    reading, metrics: cleanResourceMetrics({ ...result.reading.metrics, accountTrafficBytes: accountTraffic?.usedBytes }), capacityPercent,
    includedTraffic: provider.driver === 'HETZNER_CLOUD' && traffic ? includedTraffic(traffic.sentBytes, traffic.includedBytes) : undefined,
    accountTraffic,
    observedAt,
  }
}
