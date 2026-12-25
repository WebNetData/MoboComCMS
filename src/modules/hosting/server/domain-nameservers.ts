import { Resolver } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { manualNameserverEnglish, manualNameserverNotice } from '@/modules/notifications/domain/cloud-nameserver-notice-copy'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { normalizeNameservers } from '@/modules/hosting/domain/domains'
import { comparableNameservers, sameNameservers, storedNameservers, type DomainDnsState, type NameserverObservation } from '@/modules/hosting/domain/nameserver-state'
import { assertNoCloudOperation } from '@/modules/hosting/server/cloud-operations'
import { transaction } from '@/modules/hosting/server/cloud-operations/common'
import { HostingRefusal } from '@/modules/hosting/server/services'

export const waitingNameserver = { kind: 'NAMESERVERS', status: 'WAITING' } as const
const requestSelect = {
  id: true, nameserverTarget: true, createdAt: true, nameserverOperation: { select: { status: true } },
} satisfies Prisma.DomainActionSelect

type DomainDnsRow = { nameservers: string; nameserversUncertain: boolean }
type RequestRow = Prisma.DomainActionGetPayload<{ select: typeof requestSelect }>
type DomainReader = Pick<Prisma.TransactionClient, 'domainAction'>
const activeStates = ['ACTIVE', 'EXPIRED']
const isPostgres = () => /^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? '')

export function domainDnsState(domain: DomainDnsRow, pending: RequestRow | null): DomainDnsState {
  return {
    recorded: domain.nameserversUncertain ? null : storedNameservers(domain.nameservers),
    pending: pending ? {
      id: pending.id, nameservers: storedNameservers(pending.nameserverTarget), createdAt: pending.createdAt.toISOString(),
      ...(pending.nameserverOperation ? { registrarStatus: pending.nameserverOperation.status } : {}),
    } : null,
  }
}

export function currentNameserverRequest(domainId: number, reader: DomainReader = db) {
  return reader.domainAction.findFirst({
    where: { domainId, ...waitingNameserver }, select: requestSelect, orderBy: { id: 'desc' },
  })
}

export function withDomainLock<T>(domainId: number, run: (tx: Prisma.TransactionClient) => Promise<T>) {
  if (!isPostgres()) return transaction(run)
  return db.$transaction(async tx => {
    // Check the request after taking the lock so a concurrent confirmation sees the committed state.
    await tx.$queryRaw`SELECT "id" FROM "Domain" WHERE "id" = ${domainId} FOR UPDATE`
    return run(tx)
  }, { isolationLevel: 'ReadCommitted' })
}

export async function requestNameservers(userId: number, domainId: number, value: unknown) {
  return withDomainLock(domainId, async tx => {
    const domain = await tx.domain.findFirst({ where: { id: domainId, userId } })
    if (!domain) throw new HostingRefusal('دامنه پیدا نشد', 404)
    if (!activeStates.includes(domain.status)) throw new HostingRefusal('این دامنه هنوز فعال نشده است', 409)
    if (!(typeof value === 'string' && value.length <= 1600)
        && !(Array.isArray(value) && value.length <= 6 && value.every(item => typeof item === 'string' && item.length <= 254))) {
      throw new HostingRefusal('فهرست نیم‌سرورها معتبر نیست', 400)
    }
    const nameservers = normalizeNameservers(value)
    if (nameservers.some(host => isIP(host))) throw new HostingRefusal('نام میزبان نیم‌سرور را وارد کنید', 400)
    const previous = await currentNameserverRequest(domainId, tx)
    if (previous && sameNameservers(storedNameservers(previous.nameserverTarget), nameservers)) {
      return { nameservers, requestId: previous.id }
    }
    const operation = previous ? await tx.hostingOperation.findUnique({
      where: { nameserverActionId: previous.id }, select: { status: true },
    }) : null
    if (operation && !['DONE', 'FAILED'].includes(operation.status)) {
      throw new HostingRefusal('درخواست قبلی هنوز در ثبت‌کننده تعیین تکلیف نشده است', 409)
    }
    if (previous) {
      await tx.domainAction.updateMany({
        where: { id: previous.id, ...waitingNameserver }, data: { status: 'SUPERSEDED', finishedAt: new Date() },
      })
    } else if (!domain.nameserversUncertain && sameNameservers(storedNameservers(domain.nameservers), nameservers)) {
      return { nameservers, requestId: null }
    }
    const created = await tx.domainAction.create({ data: {
      domainId, actorId: userId, actor: 'CUSTOMER', ...waitingNameserver,
      detail: `تغییر نیم‌سرورها به ${nameservers.join('، ')}`, nameserverTarget: JSON.stringify(nameservers),
    } })
    return { nameservers, requestId: created.id }
  })
}

export async function completeNameserverRequest(
  actionId: number, domainId: number, actorId: number, note: string,
  audit?: (tx: Prisma.TransactionClient) => Promise<unknown>,
) {
  return withDomainLock(domainId, async tx => {
    const action = await tx.domainAction.findFirst({
      where: { id: actionId, domainId, ...waitingNameserver },
      include: { domain: { select: { name: true, userId: true, status: true } } },
    })
    if (!action) throw new HostingRefusal('درخواست نیم‌سرور تغییر کرده است؛ صفحه را تازه کنید', 409)
    await assertNoCloudOperation(undefined, domainId, tx)
    const target = storedNameservers(action.nameserverTarget)
    if (!target.length || !activeStates.includes(action.domain.status)) throw new HostingRefusal('درخواست نیم‌سرور معتبر نیست', 409)
    const now = new Date()
    const applied = await tx.domainAction.updateMany({
      where: { id: actionId, ...waitingNameserver },
      data: { status: 'DONE', actorId, finishedAt: now },
    })
    if (applied.count !== 1) throw new HostingRefusal('درخواست نیم‌سرور تغییر کرده است؛ صفحه را تازه کنید', 409)
    await tx.domain.update({ where: { id: domainId }, data: { nameservers: JSON.stringify(target), nameserversUncertain: false } })
    const text = note.trim().slice(0, 500)
    if (text) await tx.domainAction.create({ data: { domainId, actorId, actor: 'STAFF', kind: 'NOTE', detail: text, finishedAt: now } })
    await createInboxEvent({
      userId: action.domain.userId, kind: manualNameserverNotice.kind, dedupeKey: `domain:${domainId}:task:${actionId}`,
      titleFa: manualNameserverNotice.title, ...manualNameserverEnglish(action.domain.name),
      bodyFa: `کارشناس اعمال نیم‌سرورهای ${action.domain.name} را تأیید کرد.`,
      href: manualNameserverNotice.path + domainId, channels: [],
    }, tx)
    if (audit) await audit(tx)
    return { id: actionId }
  })
}

const dnsName = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i

export async function resolveNameservers(name: string) {
  const resolver = new Resolver({ timeout: 1500, tries: 1 })
  const timer = setTimeout(() => resolver.cancel(), 2500)
  try {
    return await resolver.resolveNs(name + '.')
  } finally {
    clearTimeout(timer)
  }
}

export async function observeDomainNameservers(userId: number, domainId: number): Promise<NameserverObservation> {
  const where = { id: domainId, userId, status: { in: activeStates } }
  const domain = await db.domain.findFirst({ where, select: { id: true, name: true, nameservers: true, nameserversUncertain: true } })
  if (!domain || domain.name.length > 253 || !dnsName.test(domain.name)) throw new HostingRefusal('دامنهٔ قابل استعلام پیدا نشد', 404)
  const nameservers = comparableNameservers(await resolveNameservers(domain.name).catch(() => []))
    .filter(name => name.length <= 253 && dnsName.test(name)).slice(0, 32)
  if (!nameservers.length) throw new HostingRefusal('پاسخ نیم‌سرورهای دامنه دریافت نشد', 503)
  const current = await db.domain.findFirst({ where: { ...where, name: domain.name } })
  if (!current) throw new HostingRefusal('دامنهٔ قابل استعلام پیدا نشد', 404)
  const state = domainDnsState(current, await currentNameserverRequest(domainId))
  const pending = state.pending?.nameservers
  const expected = pending?.length ? pending : state.recorded
  return {
    nameservers, comparedWith: expected?.length ? (pending?.length ? 'pending' : 'recorded') : null,
    matches: expected?.length ? sameNameservers(nameservers, expected) : null, checkedAt: new Date().toISOString(),
  }
}
