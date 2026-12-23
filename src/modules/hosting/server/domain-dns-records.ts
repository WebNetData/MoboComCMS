import { isIP } from 'node:net'
import { domainToASCII } from 'node:url'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { DNS_RECORD_ACTION, DNS_RECORD_TYPES, describeDnsChange, type DnsRecordChange, type DnsRecordEvidence, type DnsRecordRequest, type DnsRecordType } from '@/modules/hosting/domain/dns-records'
import { assertNoCloudOperation } from './cloud-operations'
import { withDomainLock } from './domain-nameservers'
import { HostingRefusal } from './services'

const waiting = { kind: DNS_RECORD_ACTION, status: 'WAITING' }
const record = (input: unknown): input is Record<string, unknown> => !!input && typeof input === 'object' && !Array.isArray(input)
const dnsLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const validOwner = /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)*$/
const invalidRecord = (): never => { throw new HostingRefusal('اطلاعات رکورد DNS معتبر نیست', 400, 'DNS_RECORD_INVALID') }
const invalidReview = (): never => { throw new HostingRefusal('درخواست DNS تغییر کرده است؛ صفحه را تازه کنید', 409, 'DNS_RECORD_STALE') }

function normalizeValue(input: unknown, type: DnsRecordType) {
  if (!record(input) || typeof input.value !== 'string' || input.value.length > 255) return invalidRecord()
  const raw = input.value.trim()
  if (!raw || /[\p{Cc}\p{Cf}]/u.test(input.value)) return invalidRecord()
  if (type === 'TXT') {
    if (Buffer.byteLength(input.value) > 255) return invalidRecord()
    return { value: input.value }
  }
  if (type === 'A' || type === 'AAAA') {
    if (raw.includes('%') || isIP(raw) !== (type === 'A' ? 4 : 6)) return invalidRecord()
    return { value: type === 'AAAA' ? new URL(`http://[${raw}]`).hostname.slice(1, -1) : raw }
  }
  const name = domainToASCII(raw.replace(/\.$/, '')).toLowerCase()
  const labels = name.split('.')
  if (/[\s/:@?#%]/.test(raw)
      || name.length > 253 || labels.length < 2 || labels.some(label => !dnsLabel.test(label)) || isIP(name)) return invalidRecord()
  const value = name + '.'
  if (type !== 'MX') return { value }
  const priority = input.priority
  if (typeof priority !== 'number' || !Number.isInteger(priority) || priority < 0 || priority > 65535) return invalidRecord()
  return { value, priority }
}

export function normalizeDnsRecordChange(input: unknown, zone: string): DnsRecordChange {
  if (!record(input)) return invalidRecord()
  const { operation, type } = input
  if (operation !== 'add' && operation !== 'replace' && operation !== 'remove') return invalidRecord()
  if (!DNS_RECORD_TYPES.some(candidate => candidate === type) || typeof input.label !== 'string' || input.label.length > 253) return invalidRecord()
  const recordType = type as DnsRecordType
  const label = input.label.trim().toLowerCase()
  if (label !== '@' && (!validOwner.test(label) || label.length + zone.length + 1 > 253 || label === zone || label.endsWith('.' + zone))) return invalidRecord()
  if (label === '@' && recordType === 'CNAME') return invalidRecord()
  const expected = operation === 'add' ? null : normalizeValue(input.expected, recordType)
  if (operation === 'remove') return { operation, type: recordType, label, expected, proposed: null }
  const ttl = record(input.proposed) ? input.proposed.ttl : null
  if (typeof ttl !== 'number' || !Number.isInteger(ttl) || ttl < 60 || ttl > 86400) return invalidRecord()
  return { operation, type: recordType, label, expected, proposed: { ...normalizeValue(input.proposed, recordType), ttl } }
}

type Action = { id: number; detail: string; createdAt: Date }
function projection(row: Action, zone: string): DnsRecordRequest | null {
  try {
    const stored = JSON.parse(row.detail)
    const evidence = stored.evidence
    const validEvidence = record(evidence) && evidence.source === 'JOKER' && typeof evidence.checkedAt === 'string'
      && Number.isFinite(Date.parse(evidence.checkedAt))
    return {
      id: row.id, change: normalizeDnsRecordChange(stored, zone), createdAt: row.createdAt,
      ...(typeof stored.reviewNote === 'string' ? { reviewNote: stored.reviewNote } : {}),
      ...(validEvidence ? { evidence: { source: 'JOKER' as const, checkedAt: evidence.checkedAt as string } } : {}),
    }
  } catch { return null }
}

export function presentDnsRecordAction(action: Action & { kind: string }, zone: string) {
  if (action.kind !== DNS_RECORD_ACTION) return { detail: action.detail }
  const request = projection(action, zone)
  return request
    ? { detail: describeDnsChange(request.change), dnsRecordChange: request.change, dnsRecordNote: request.reviewNote, dnsRecordEvidence: request.evidence }
    : { detail: 'درخواست رکورد DNS' }
}

export async function pendingDnsRecordRequests(domains: { id: number; name: string }[], ownerId?: number) {
  const byId = new Map(domains.map(({ id, name }) => [id, name]))
  const actions = await db.domainAction.findMany({
    where: { domainId: { in: [...byId.keys()] }, ...waiting, ...(ownerId === undefined ? {} : { actorId: ownerId }) },
    select: { domainId: true, id: true, detail: true, createdAt: true }, orderBy: { id: 'asc' },
  })
  const result = new Map<number, DnsRecordRequest>()
  for (const action of actions) {
    const row = projection(action, byId.get(action.domainId)!)
    if (row) result.set(action.domainId, row)
  }
  return result
}

export function requestDnsRecord(userId: number, domainId: number, input: unknown) {
  return withDomainLock(domainId, async tx => {
    const domain = await tx.domain.findFirst({ where: { id: domainId, userId }, select: { name: true, status: true } })
    if (!domain) throw new HostingRefusal('دامنه پیدا نشد', 404)
    if (domain.status !== 'ACTIVE') throw new HostingRefusal('تغییر رکورد DNS برای دامنهٔ فعال در دسترس است', 409)
    const change = normalizeDnsRecordChange(input, domain.name)
    const detail = JSON.stringify(change)
    const previous = await tx.domainAction.findFirst({ where: { domainId, ...waiting }, select: { id: true, actorId: true, detail: true } })
    if (previous?.actorId === userId && previous.detail === detail) return { requestId: previous.id }
    if (previous) throw new HostingRefusal('ابتدا نتیجهٔ درخواست قبلی DNS را دریافت کنید', 409, 'DNS_RECORD_PENDING')
    const created = await tx.domainAction.create({ data: { domainId, actorId: userId, actor: 'CUSTOMER', ...waiting, detail }, select: { id: true } })
    return { requestId: created.id }
  })
}

export async function reviewDnsRecordRequest(actionId: number, decision: unknown, note: unknown, audit: (tx: Prisma.TransactionClient) => Promise<unknown>,
  verify?: (tx: Prisma.TransactionClient) => Promise<DnsRecordEvidence>) {
  if (decision !== 'applied' && decision !== 'rejected') return invalidRecord()
  const text = typeof note === 'string' ? note.trim() : ''
  if (text.length > 500 || (decision === 'rejected' && !text)) throw new HostingRefusal('دلیل رد را در حداکثر ۵۰۰ نویسه بنویسید', 400)
  const reference = await db.domainAction.findUnique({ where: { id: actionId, kind: DNS_RECORD_ACTION }, select: { domainId: true } })
  if (!reference) throw new HostingRefusal('درخواست DNS پیدا نشد', 404)
  const { domainId } = reference
  return withDomainLock(domainId, async tx => {
    const action = await tx.domainAction.findFirst({
      where: { id: actionId, domainId, ...waiting },
      include: { domain: { select: { name: true, status: true, userId: true } } },
    })
    if (!action) return invalidReview()
    const request = projection(action, action.domain.name)
    if (!request) return invalidReview()
    const applied = decision === 'applied'
    const sameOwner = action.actorId === action.domain.userId
    if (applied && !sameOwner) throw new HostingRefusal('مالکیت دامنه تغییر کرده است؛ این درخواست قابل اعمال نیست', 409)
    if (applied && action.domain.status !== 'ACTIVE') throw new HostingRefusal('دامنهٔ فعال برای تأیید تغییر لازم است', 409)
    if (applied) await assertNoCloudOperation(undefined, domainId, tx)
    const evidence = applied && verify ? await verify(tx) : undefined
    const now = new Date()
    const status = applied ? 'DONE' : 'FAILED'
    const updated = await tx.domainAction.updateMany({ where: { id: actionId, ...waiting }, data: {
      status, finishedAt: now, detail: JSON.stringify({ ...request.change, ...(text ? { reviewNote: text } : {}), ...(evidence ? { evidence } : {}) }),
    } })
    if (updated.count !== 1) return invalidReview()
    if (sameOwner) await createInboxEvent({
      userId: action.domain.userId, kind: 'HOSTING', dedupeKey: `domain:${domainId}:task:${actionId}`,
      titleFa: applied ? 'اعمال رکورد DNS تأیید شد' : 'درخواست رکورد DNS رد شد',
      titleEn: applied ? 'DNS record change recorded' : 'DNS record request rejected',
      bodyFa: `${action.domain.name}${text ? ` · ${text}` : ''}`,
      href: `/dashboard/domains/${domainId}`, channels: [],
    }, tx)
    await audit(tx)
    return { id: actionId, status }
  })
}
