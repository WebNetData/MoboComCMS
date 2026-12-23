import { isModuleEnabled } from '@/extensions/server/modules'
import type { Prisma } from '@prisma/client'
import { JOKER_DNS_NAMESERVERS, DNS_RECORD_ACTION, type DnsRecordChange, type DnsRecordObservation } from '@/modules/hosting/domain/dns-records'
import { sameNameservers } from '@/modules/hosting/domain/nameserver-state'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { db } from '@/platform/database/prisma'
import { assertNoCloudOperation } from './cloud-operations'
import { binding, config, hash } from './cloud-operations/common'
import { canQueueNameservers, registrationProof } from './cloud-operations/domain-nameserver-intents'
import { normalizeDnsRecordChange, reviewDnsRecordRequest } from './domain-dns-records'
import { resolveNameservers } from './domain-nameservers'
import { observeJokerDnsRecord } from './drivers/joker-operations'
import { HostingRefusal } from './services'

async function pendingBinding(actionId: number, reader: Prisma.TransactionClient = db) {
  if (!await isModuleEnabled('hosting', reader)) throw new HostingRefusal('مدیریت دامنه در دسترس نیست', 404)
  const action = await reader.domainAction.findUnique({
    where: { id: actionId, kind: DNS_RECORD_ACTION },
    include: { domain: { include: { tld: { include: { registrar: true } }, cloudOperations: registrationProof } } },
  })
  if (!action) throw new HostingRefusal('درخواست DNS پیدا نشد', 404)
  const { domain } = action
  const provider = domain.tld.registrar
  const registration = domain.cloudOperations[0]
  if (action.status !== 'WAITING' || action.actor !== 'CUSTOMER' || action.actorId !== domain.userId ||
      !provider || !registration || !canQueueNameservers(domain, provider, registration)) {
    throw new HostingRefusal('استعلام برای این درخواست در دسترس نیست؛ صفحه را تازه کنید', 409)
  }
  let change: DnsRecordChange
  try {
    change = normalizeDnsRecordChange(JSON.parse(action.detail), domain.name)
  } catch {
    throw new HostingRefusal('درخواست DNS معتبر نیست', 409)
  }
  await assertNoCloudOperation(undefined, domain.id, reader)
  const revision = hash([domain.id, domain.userId, domain.name, action.detail, provider.id, binding(provider), registration.snapshot])
  return { name: domain.name, provider, change, revision }
}

async function jokerDelegation(name: string) {
  return sameNameservers(await resolveNameservers(name).catch(() => []), JOKER_DNS_NAMESERVERS)
}

async function checkPendingDnsRecord(actionId: number): Promise<DnsRecordObservation & { revision: string; checkedAt: string }> {
  const { name, provider, change, revision } = await pendingBinding(actionId)
  const delegated = await jokerDelegation(name)
  // Recheck after the DNS lookup, before using any saved connection credentials.
  if ((await pendingBinding(actionId)).revision !== revision) throw new HostingRefusal('درخواست DNS تغییر کرده است؛ صفحه را تازه کنید', 409)
  if (!delegated) return { status: 'unavailable', revision, checkedAt: new Date().toISOString() }
  let status: DnsRecordObservation['status'] = 'unavailable'
  try {
    status = await observeJokerDnsRecord({
      driver: provider.driver, url: provider.url, username: provider.username,
      secret: decryptPanelCredential(provider.secret), config: config(provider.config),
    }, name, change)
  } catch {
    // Provider and credential failures share the unavailable result.
  }
  const stillDelegated = status !== 'unavailable' && await jokerDelegation(name)
  if ((await pendingBinding(actionId)).revision !== revision) throw new HostingRefusal('درخواست DNS تغییر کرده است؛ صفحه را تازه کنید', 409)
  return { status: stillDelegated ? status : 'unavailable', revision, checkedAt: new Date().toISOString() }
}

export async function observePendingDnsRecord(actionId: number): Promise<DnsRecordObservation> {
  const { status } = await checkPendingDnsRecord(actionId)
  return { status }
}

/** Record a fresh matching provider read under the same lock as the ordinary review. */
export async function confirmPendingDnsRecord(actionId: number, note: unknown, audit: (tx: Prisma.TransactionClient) => Promise<unknown>) {
  if (typeof note === 'string' && note.trim().length > 500) throw new HostingRefusal('یادداشت را در حداکثر ۵۰۰ نویسه بنویسید', 400)
  const { status, revision, checkedAt } = await checkPendingDnsRecord(actionId)
  if (status !== 'matches') throw new HostingRefusal('مطابقت رکورد نزد Joker تأیید نشد؛ درخواست همچنان در انتظار است', 409, 'DNS_RECORD_UNVERIFIED')
  return reviewDnsRecordRequest(actionId, 'applied', note, audit, async tx => {
    if ((await pendingBinding(actionId, tx)).revision !== revision) throw new HostingRefusal('درخواست DNS تغییر کرده است؛ صفحه را تازه کنید', 409)
    return { source: 'JOKER', checkedAt }
  })
}
