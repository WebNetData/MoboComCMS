import type { HostingProvider, Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { isModuleEnabled } from '@/extensions/server/modules'
import { storedNameservers } from '@/modules/hosting/domain/nameserver-state'
import { withDomainLock, waitingNameserver } from '@/modules/hosting/server/domain-nameservers'
import { jokerNameserversSupported } from '@/modules/hosting/server/drivers/joker-nameservers'
import { HostingRefusal } from '@/modules/hosting/server/services'
import { assertNoCloudOperation } from './intents'
import { audit, binding, config, decode, encode, schedule, uid, type Snapshot } from './common'

export function canQueueNameservers(
  domain: { id: number; userId: number; name: string; status: string },
  provider: HostingProvider | null,
  registered: { providerId: number; snapshot: string } | null,
) {
  if (domain.status !== 'ACTIVE' || !jokerNameserversSupported(domain.name) || !provider?.active || provider.driver !== 'JOKER'
      || config(provider.config).autoOperations !== true || registered?.providerId !== provider.id) return false
  try {
    const prior = decode(registered.snapshot)
    return prior.ownerId === domain.userId && prior.binding === binding(provider)
      && prior.input.domainId === domain.id && prior.input.name === domain.name && prior.input.action === 'REGISTER'
  } catch {
    return false
  }
}

export const registrationProof = {
  where: { command: 'REGISTER', status: 'DONE' },
  select: { providerId: true, snapshot: true },
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  take: 1,
} satisfies Prisma.HostingOperationFindManyArgs

/** Staff send a persisted request through the existing Cloud operation and queue. */
export async function queueNameserverOperation(actionId: number, actorId: number) {
  const initial = await db.domainAction.findFirst({ where: { id: actionId, kind: 'NAMESERVERS' }, select: { domainId: true } })
  if (!initial) throw new HostingRefusal('درخواست نیم‌سرور پیدا نشد', 404)
  return withDomainLock(initial.domainId, async tx => {
    const row = await tx.domainAction.findFirst({
      where: { id: actionId, domainId: initial.domainId, ...waitingNameserver },
      include: {
        nameserverOperation: { select: { id: true, status: true } },
        domain: { include: { tld: { include: { registrar: true } }, cloudOperations: registrationProof } },
      },
    })
    if (!row || !await isModuleEnabled('hosting', tx)) throw new HostingRefusal('درخواست تغییر کرده است؛ صفحه را تازه کنید', 409)
    if (row.nameserverOperation) return row.nameserverOperation
    const { domain } = row
    const provider = domain.tld.registrar
    const target = storedNameservers(row.nameserverTarget)
    if (!provider || !target.length || !canQueueNameservers(domain, provider, domain.cloudOperations[0] ?? null)) {
      throw new HostingRefusal('ارسال به ثبت‌کننده برای این دامنه در دسترس نیست', 409)
    }
    await assertNoCloudOperation(undefined, domain.id, tx)
    const id = uid()
    const cfg = config(provider.config)
    const snap: Snapshot = {
      input: {
        operationId: id, action: 'SET_NAMESERVERS', namespace: id, resourceName: domain.name,
        name: domain.name, domainId: domain.id, resourceId: domain.name, nameservers: target,
        config: { expectedNameservers: domain.nameserversUncertain ? [] : storedNameservers(domain.nameservers) },
      },
      connection: {
        driver: provider.driver, url: provider.url, username: provider.username,
        secret: decryptPanelCredential(provider.secret), config: cfg,
      },
      binding: binding(provider), ownerId: domain.userId, expected: domain.status, actor: 'STAFF', actorId,
    }
    const operation = await tx.hostingOperation.create({
      data: {
        id, key: 'nameservers:' + actionId, providerId: provider.id, domainId: domain.id,
        nameserverActionId: row.id, command: 'SET_NAMESERVERS', snapshot: encode(snap),
      },
    })
    await schedule(tx, id, operation.version)
    await audit(tx, id, 'queued')
    return { id, status: operation.status }
  })
}
