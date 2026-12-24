import { recordMilestone } from '@/modules/automation/server/milestones'
import type { HostingOperation, Prisma } from '@prisma/client'
import { encryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { termEnd } from '@/modules/hosting/domain/services'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { isStaffMaintenanceCommand, type CloudOperationResult } from '@/modules/hosting/server/drivers/operations'
import { unchangedUnpaidTerm, type Snapshot } from './common'
import { sameNameservers, storedNameservers } from '@/modules/hosting/domain/nameserver-state'
import { cancelWaitingServiceActions } from '../termination-actions'

const operationNoticeBodies = {
  SNAPSHOT: { fa: 'تصویر بازیابی سرویس ساخته شد.', en: 'A recovery image was created for your service.' },
  ENABLE_BACKUP: { fa: 'پشتیبان‌گیری خودکار سرویس فعال شد.', en: 'Automatic backups are enabled for your service.' },
  SYNC_PLAN: { fa: 'طرح ارتقایافته روی سرویس اعمال شد.', en: 'The upgraded plan was applied to your service.' },
  RESTORE_BACKUP: {
    fa: 'بازیابی سرویس تأیید شد. برای دسترسی، اعتبار ورود را بررسی یا بازنشانی کنید.',
    en: 'Service recovery was confirmed. Check or reset your sign-in credentials to regain access.',
  },
} as const

const defaultOperationNoticeBody = {
  fa: 'نتیجهٔ قطعی سامانه دریافت و وضعیت سرویس شما به‌روز شد.',
  en: 'The provider confirmed the operation, and its status is up to date.',
}

/** Persist only confirmed effects. Money/order/wallet are never re-applied here. */
export async function applyOperationResult(
  tx: Prisma.TransactionClient,
  row: HostingOperation,
  s: Snapshot,
  r: CloudOperationResult,
) {
  await tx.$queryRawUnsafe("SELECT set_config('mobocom.cloud_operation',$1,true)", row.id)
  const now = new Date(),
    data = r.data || {}
  if (row.command === 'SET_NAMESERVERS') {
    const target = s.input.nameservers
    if (!row.domainId || !row.nameserverActionId || !target?.length || !data.nameservers
        || r.resourceId !== s.input.name || !sameNameservers(data.nameservers, target)) return false
    const action = await tx.domainAction.findFirst({
      where: {
        id: row.nameserverActionId, domainId: row.domainId, kind: 'NAMESERVERS', status: 'WAITING',
        domain: { userId: s.ownerId, name: s.input.name, status: s.expected, tld: { registrarId: row.providerId } },
      },
      select: { nameserverTarget: true },
    })
    if (!action || !sameNameservers(storedNameservers(action.nameserverTarget), target)) return false
    const updated = await tx.domain.updateMany({
      where: { id: row.domainId, userId: s.ownerId, name: s.input.name, status: s.expected, tld: { registrarId: row.providerId } },
      data: { nameservers: JSON.stringify(target), nameserversUncertain: false },
    })
    if (!updated.count) return false
    const finished = await tx.domainAction.updateMany({
      where: { id: row.nameserverActionId, status: 'WAITING', nameserverTarget: action.nameserverTarget },
      data: { status: 'DONE', finishedAt: now },
    })
    if (!finished.count) throw Error('Nameserver request changed')
    await createInboxEvent({
      userId: s.ownerId, kind: 'HOSTING', dedupeKey: 'cloud-result:' + row.id,
      titleFa: 'نیم‌سرورها در ثبت‌کننده اعمال شدند', titleEn: 'Registrar nameservers updated',
      bodyFa: `ثبت‌کننده تغییر نیم‌سرورهای ${s.input.name} را تأیید کرد.`,
      bodyEn: `The registrar confirmed the nameserver change for ${s.input.name}.`,
      href: '/cloud/dashboard/domains/' + row.domainId, channels: [],
    }, tx)
    return true
  }
  if (row.serviceId) {
    const service = await tx.hostingService.findUniqueOrThrow({ where: { id: row.serviceId } })
    const expected = row.command === 'CREATE' ? 'PROVISIONING' : s.expected
    if (
      service.status !== expected || service.userId !== s.ownerId || service.providerId !== row.providerId ||
      !(await unchangedUnpaidTerm(tx, row, s, service.nextDueAt))
    ) return false
    const patch: Prisma.HostingServiceUpdateManyMutationInput = {}
    if (row.command === 'CREATE') {
      if (!r.resourceId || !s.input.password) return false
      Object.assign(patch, {
        status: 'ACTIVE',
        externalId: r.resourceId,
        loginUser: data.username || s.input.username || 'root',
        loginSecret: encryptPanelCredential(data.password || s.input.password),
        ipv4: data.ipv4 || '',
        ipv6: data.ipv6 || '',
        panelUrl: data.panelUrl || '',
        startedAt: now,
        nextDueAt: service.cycle === 'HOURLY' ? null : termEnd(now, service.cycle),
        chargedUntil: service.cycle === 'HOURLY' ? now : null,
        powerState: data.powerState || 'RUNNING',
      })
    } else if (row.command === 'SUSPEND') Object.assign(patch, { status: 'SUSPENDED', suspendedAt: now })
    else if (row.command === 'UNSUSPEND')
      Object.assign(patch, {
        status: 'ACTIVE',
        suspendedAt: null,
        chargedUntil: service.cycle === 'HOURLY' ? now : service.chargedUntil,
      })
    else if (row.command === 'TERMINATE') Object.assign(patch, { status: 'TERMINATED', terminatedAt: now })
    if (isStaffMaintenanceCommand(row.command)) {
      if (service.externalId !== s.input.resourceId || service.hostname !== s.input.name) return false
      patch.updatedAt = now
    }
    if (row.command === 'SNAPSHOT' && s.connection.driver === 'CPANEL' &&
        (r.code !== 'WHM_BACKUP_CONFIRMED' || r.resourceId !== s.input.resourceId ||
          !r.reference || r.reference !== row.reference)) return false
    if (row.command === 'RESTORE_BACKUP') {
      if (r.code !== 'RESTORE_CONFIRMED' || r.resourceId !== s.input.resourceId) return false
      if (s.connection.driver === 'CPANEL') {
        if (service.cycle === 'HOURLY' || data.powerState || !r.reference || r.reference !== row.reference) return false
      } else if (!data.powerState) return false
      if (s.connection.driver === 'PROXMOX' && data.powerState !== 'STOPPED') return false
      if (s.connection.driver === 'HETZNER_CLOUD' && (s.input.restoreKeepStopped === true) !== (service.cycle === 'HOURLY')) return false
      if (service.cycle === 'HOURLY' && (service.powerState !== 'STOPPED' || data.powerState !== 'STOPPED')) return false
      patch.loginSecret = ''
    }
    if (data.powerState) patch.powerState = data.powerState
    const changed = await tx.hostingService.updateMany({
      where: {
        id: service.id, status: expected, updatedAt: service.updatedAt,
        userId: s.ownerId, providerId: row.providerId, nextDueAt: service.nextDueAt,
      },
      data: patch,
    })
    if (!changed.count) return false
    if (row.command === 'TERMINATE') await cancelWaitingServiceActions(tx, service.id, now)
    if (isStaffMaintenanceCommand(row.command))
      await recordMilestone(tx, {
        name: 'cloud.maintained',
        id: row.id,
        facts: { command: row.command, driver: s.connection.driver },
      })
    // Staff may authorize a retry of an unpaid suspension. Its cause is still automatic.
    // The operation audit records the staff actor separately.
    const automaticSuspension = row.command === 'SUSPEND' && (s.initiatedBy ?? s.actor) === 'SYSTEM'
    await tx.hostingAction.create({
      data: {
        serviceId: service.id,
        actor: automaticSuspension ? 'SYSTEM' : s.actor,
        actorId: automaticSuspension ? null : s.actorId,
        kind: row.command === 'CREATE' ? 'PROVISION' : row.command,
        status: 'DONE',
        idempotencyKey: 'cloud-result:' + row.id,
        detail: 'نتیجهٔ قطعی سامانه ثبت شد',
        finishedAt: now,
      },
    })
  } else if (row.domainId) {
    const domain = await tx.domain.findUniqueOrThrow({ where: { id: row.domainId } }),
      expiry = new Date(data.expiresAt || '')
    if (
      domain.userId !== s.ownerId ||
      domain.status !== s.expected ||
      !Number.isFinite(expiry.getTime()) ||
      expiry <= now
    )
      return false
    if (row.command === 'RENEW' && domain.expiresAt?.toISOString() !== s.expectedDue) return false
    if (row.command === 'RENEW' && expiry < new Date(String(s.input.config.targetExpiry))) return false
    const changed = await tx.domain.updateMany({
      where: { id: domain.id, status: s.expected, expiresAt: domain.expiresAt },
      data: {
        status: 'ACTIVE',
        expiresAt: expiry,
        ...(row.command === 'REGISTER'
          ? {
              registeredAt: now,
              authCode: '',
              nameservers: JSON.stringify(data.nameservers || s.input.config.nameservers || []),
            }
          : {}),
      },
    })
    if (!changed.count) return false
    await tx.domainAction.updateMany({
      where: {
        domainId: domain.id,
        status: 'WAITING',
        ...(row.command === 'RENEW' ? { idempotencyKey: 'renew:order:' + row.orderId } : { kind: 'REGISTER' }),
      },
      data: { status: 'DONE', finishedAt: now },
    })
    await tx.domainAction.create({
      data: {
        domainId: domain.id,
        actor: 'SYSTEM',
        kind: row.command,
        status: 'DONE',
        idempotencyKey: 'cloud-result:' + row.id,
        detail: 'نتیجهٔ قطعی ثبت‌کننده دریافت شد',
        finishedAt: now,
      },
    })
  }
  const command = row.command
  const body = Object.hasOwn(operationNoticeBodies, command)
    ? operationNoticeBodies[command as keyof typeof operationNoticeBodies]
    : defaultOperationNoticeBody
  await createInboxEvent(
    {
      userId: s.ownerId,
      kind: 'HOSTING',
      dedupeKey: 'cloud-result:' + row.id,
      titleFa: 'عملیات سرویس ابری تکمیل شد',
      titleEn: 'Cloud operation completed',
      bodyFa: body.fa,
      bodyEn: body.en,
      href: row.serviceId ? '/cloud/dashboard/services/' + row.serviceId : '/cloud/dashboard/domains',
      channels: [],
    },
    tx,
  )
  return true
}
