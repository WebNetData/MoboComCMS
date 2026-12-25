// Domains: the price list of extensions, search, ordering through checkout, staff registration at the registry,
// renewal, name servers and the yearly lifecycle. Until a registrar driver exists, registry work is a staff task.
import { domainToASCII, domainToUnicode } from 'node:url'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { logEvent } from '@/platform/observability/logger'
import { getModuleSettings, isModuleEnabled } from '@/extensions/server/modules'
import { createInboxEvent, type InboxEvent } from '@/modules/notifications/server/inbox'
import { domainCancellationNoticeSource } from '@/modules/notifications/domain/domain-order-notice-copy'
import { domainTransferNoticeSource } from '@/modules/notifications/domain/domain-transfer-notice-copy'
import { encryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { legacyNumber, normalizeCurrency } from '@/shared/money'
import { HostingError } from '@/modules/hosting/domain/catalog'
import {
  cleanDomainInput, domainSettings, domainStep, matchSuffix, normalizeHandle, normalizeNameservers, normalizeSuffix, parseYears, renewedExpiry, validLabel,
  type Availability,
} from '@/modules/hosting/domain/domains'
import { checkDomain } from '@/modules/hosting/server/domain-check'
import { HostingRefusal } from '@/modules/hosting/server/services'
import { assertNoCloudOperation,cloudManaged,queueDomainOperation } from '@/modules/hosting/server/cloud-operations'
import { completeNameserverRequest, currentNameserverRequest, domainDnsState, waitingNameserver, withDomainLock } from '@/modules/hosting/server/domain-nameservers'
import { pendingDnsRecordRequests, presentDnsRecordAction } from '@/modules/hosting/server/domain-dns-records'
import { hasTransferCode, openTransferCode, sealTransferCode, validTransferCode } from '@/modules/hosting/server/domain-transfer-code'
import { DNS_RECORD_ACTION } from '@/modules/hosting/domain/dns-records'
import { walletRenewalFailureActionPrefix, walletRenewalFailureDetail } from '@/modules/hosting/domain/service-history'
import { renewalWalletReasonLabels } from '@/modules/hosting/domain/workspace'
import { canQueueNameservers, registrationProof } from '@/modules/hosting/server/cloud-operations/domain-nameserver-intents'
import { transaction as cloudTransaction } from '@/modules/hosting/server/cloud-operations/common'
export { requestNameservers } from '@/modules/hosting/server/domain-nameservers'

const parseMeta = (value: string): Record<string, unknown> => { try { return JSON.parse(value || '{}') } catch { return {} } }
const parseList = (value: string): string[] => { try { const list = JSON.parse(value); return Array.isArray(list) ? list.map(String) : [] } catch { return [] } }
const unicode = (name: string) => domainToUnicode(name) || name
const domainDateEn = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Tehran' })
type DomainNotice = Required<Pick<InboxEvent, 'titleFa' | 'titleEn' | 'bodyFa' | 'bodyEn'>>
const createDomainNotice = (userId: number, domainId: number, key: string, copy: DomainNotice, tx?: Prisma.TransactionClient) =>
  createInboxEvent({ userId, kind: 'HOSTING', dedupeKey: `domain:${domainId}:${key}`, ...copy, href: `/dashboard/domains/${domainId}` }, tx)

const notify = (userId: number, domainId: number, key: string, copy: DomainNotice) =>
  createDomainNotice(userId, domainId, key, copy)
    .then(() => 1).catch((error) => { logEvent('error', 'domain.notify_failed', { domainId, key, error }); return 0 })

/** Any script in, ASCII (punycode) out: «فروشگاه.ایران» works as well as shop.ir. */
function toAscii(value: unknown): string {
  const cleaned = cleanDomainInput(value)
  if (!cleaned) return ''
  const ascii = /^[\x00-\x7f]*$/.test(cleaned) ? cleaned : domainToASCII(cleaned)
  return ascii.toLowerCase()
}

// ============ Price list (staff) ============

export async function adminTlds() {
  const rows = await db.domainTld.findMany({ orderBy: [{ sort: 'asc' }, { suffix: 'asc' }], include: { _count: { select: { domains: true } }, registrar: { select: { name: true } } } })
  return rows.map(({ registerMinor, renewMinor, transferMinor, _count, ...row }) => ({ ...row, registerMinor: registerMinor.toString(), renewMinor: renewMinor.toString(), transferMinor: transferMinor.toString(), domains: _count.domains }))
}

const money = (value: unknown, positive: boolean) => {
  const text = String(value ?? '').trim()
  if (!/^\d{1,15}$/.test(text)) throw new HostingError('مبلغ باید عددی صحیح باشد')
  const amount = BigInt(text)
  if (positive && amount <= 0n) throw new HostingError('قیمت ثبت و تمدید باید بیشتر از صفر باشد')
  return amount
}

export async function saveTld(raw: Record<string, unknown>) {
  const suffix = normalizeSuffix(raw.suffix)
  const years = parseYears(raw.years)
  if (!years.length) throw new HostingError('دست‌کم یک مدت ثبت (سال) وارد کنید')
  const registrarId = Number(raw.registrarId) > 0 ? Number(raw.registrarId) : null
  if (registrarId && (await db.hostingProvider.findUnique({ where: { id: registrarId }, select: { family: true } }))?.family !== 'REGISTRAR') throw new HostingError('سامانهٔ انتخاب‌شده ثبت‌کنندهٔ دامنه نیست')
  const data = {
    suffix, registrarId, years: years.join(','), registerMinor: money(raw.registerMinor, true), renewMinor: money(raw.renewMinor, true), transferMinor: money(raw.transferMinor ?? '0', false),
    needsHandle: raw.needsHandle === true || (raw.needsHandle === undefined && (suffix === 'ir' || suffix.endsWith('.ir'))),
    active: raw.active !== false, featured: raw.featured === true, sort: Math.max(0, Math.min(100_000, Math.trunc(Number(raw.sort) || 0))),
  }
  try {
    const id = Number(raw.id) || 0
    return id ? await db.domainTld.update({ where: { id }, data, select: { id: true } }) : await db.domainTld.create({ data, select: { id: true } })
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2002') throw new HostingError('این پسوند قبلاً تعریف شده است')
    throw error
  }
}

export async function deleteTld(id: number) {
  const row = await db.domainTld.findUnique({ where: { id }, select: { _count: { select: { domains: true } } } })
  if (!row) return false
  if (row._count.domains) throw new HostingError('این پسوند دامنهٔ ثبت‌شده دارد؛ غیرفعالش کنید')
  await db.domainTld.delete({ where: { id } })
  return true
}

// ============ Search (public) ============

export type DomainResult = { name: string; display: string; suffix: string; state: Availability; register: number; renew: number; transfer: number; years: number[]; needsHandle: boolean; needsJokerContact?:boolean }

/**
 * What a visitor typed, checked on its own extension and on the featured ones: "shop" is tried as shop.ir, shop.com…;
 * "shop.co.ir" first on co.ir. A name already ordered here counts as taken.
 */
export async function searchDomains(query: unknown): Promise<{ query: string; results: DomainResult[]; error?: string }> {
  const ascii = toAscii(query)
  if (!ascii) return { query: '', results: [] }
  const tlds = await db.domainTld.findMany({ where: { active: true }, orderBy: [{ featured: 'desc' }, { sort: 'asc' }] })
  const suffix = matchSuffix(ascii, tlds.map((tld) => tld.suffix))
  const label = suffix ? ascii.slice(0, -(suffix.length + 1)) : ascii.split('.')[0]
  if (!label || label.includes('.')) return { query: ascii, results: [], error: 'فقط نام دامنه را بنویسید، بدون زیردامنه' }
  const picked = [...(suffix ? tlds.filter((tld) => tld.suffix === suffix) : []), ...tlds.filter((tld) => tld.featured && tld.suffix !== suffix)].slice(0, 8)
  if (!picked.length && tlds.length) picked.push(...tlds.slice(0, 6))
  const valid = picked.filter((tld) => validLabel(label, tld.suffix))
  if (!valid.length) return { query: ascii, results: [], error: label.length < 3 ? 'نام دامنه دست‌کم سه حرف باشد' : 'نام دامنه فقط حروف، عدد و خط تیره است' }
  const names = valid.map((tld) => `${label}.${tld.suffix}`)
  const ordered = new Set((await db.domain.findMany({ where: { name: { in: names }, status: { not: 'CANCELLED' } }, select: { name: true } })).map((row) => row.name))
  const states = await Promise.all(names.map((name) => (ordered.has(name) ? Promise.resolve('taken' as const) : checkDomain(name))))
  const jokerIds=new Set((await db.hostingProvider.findMany({where:{driver:'JOKER',active:true},select:{id:true,config:true}})).filter(p=>parseMeta(p.config).autoOperations===true).map(p=>p.id))
  return {
    query: ascii,
    results: valid.map((tld, i) => ({ name: names[i], display: unicode(names[i]), suffix: tld.suffix, state: states[i], register: Number(tld.registerMinor), renew: Number(tld.renewMinor), transfer: Number(tld.transferMinor), years: parseYears(tld.years), needsHandle: tld.needsHandle,needsJokerContact:jokerIds.has(tld.registrarId||0) })),
  }
}

export async function publicTlds() {
  const rows = await db.domainTld.findMany({ where: { active: true }, orderBy: [{ featured: 'desc' }, { sort: 'asc' }, { suffix: 'asc' }] })
  return rows.map((row) => ({ suffix: row.suffix, register: Number(row.registerMinor), renew: Number(row.renewMinor), transfer: Number(row.transferMinor), years: parseYears(row.years), needsHandle: row.needsHandle, featured: row.featured }))
}

// ============ Ordering ============

export type DomainOrderRequest = { name: unknown; years: unknown; transfer?: boolean; handle?: unknown; authCode?: unknown; jokerContact?:unknown }

/** Registration or transfer in, priced from the list; checkout freezes it on the order. */
export async function domainOrderQuote(request: DomainOrderRequest) {
  const name = toAscii(request.name)
  const tlds = await db.domainTld.findMany({ where: { active: true } })
  const suffix = matchSuffix(name, tlds.map((tld) => tld.suffix))
  const tld = tlds.find((row) => row.suffix === suffix)
  if (!tld || !suffix) throw new HostingRefusal('این پسوند دامنه فروخته نمی‌شود', 400, 'DOMAIN_SUFFIX')
  const label = name.slice(0, -(suffix.length + 1))
  if (label.includes('.') || !validLabel(label, suffix)) throw new HostingRefusal('نام دامنه معتبر نیست', 400, 'DOMAIN_NAME')
  const transfer = request.transfer === true
  if(!transfer&&await cloudManaged(tld.registrarId)){
    if(!/^[A-Za-z0-9-]{3,64}$/.test(String(request.jokerContact||'')))throw new HostingRefusal('شناسهٔ تماس صاحب امتیاز Joker لازم است؛ از حساب خود در Joker دریافت کنید')
    if(!/^[a-z0-9-]+\.(com|net|org|info|biz)$/.test(name))throw new HostingRefusal('این پسوند به اطلاعات تخصصی ثبت‌کننده نیاز دارد؛ فعلاً سفارش خودکار آن فعال نیست')
  }
  const years = transfer ? 1 : Math.trunc(Number(request.years))
  if (!transfer && !parseYears(tld.years).includes(years)) throw new HostingRefusal('این مدت برای این پسوند نیست', 400, 'DOMAIN_YEARS')
  if (transfer && tld.transferMinor <= 0n) throw new HostingRefusal('انتقال این پسوند پذیرفته نمی‌شود', 400, 'DOMAIN_NO_TRANSFER')
  const handle = tld.needsHandle ? normalizeHandle(request.handle) : ''
  const authCode = String(request.authCode ?? '').trim().slice(0, 200)
  if (transfer && !tld.needsHandle && authCode.length < 4) throw new HostingRefusal('کد انتقال (Auth code) دامنه را وارد کنید', 400, 'DOMAIN_AUTHCODE')
  if (await db.domain.findFirst({ where: { name, status: { not: 'CANCELLED' } }, select: { id: true } })) throw new HostingRefusal('این دامنه قبلاً در این سایت سفارش داده شده است', 409, 'DOMAIN_ALREADY_ORDERED')
  const state = await checkDomain(name)
  if (!transfer && state === 'taken') throw new HostingRefusal('این دامنه قبلاً ثبت شده است؛ اگر مال شماست، انتقال دهید', 409, 'DOMAIN_TAKEN')
  if (transfer && state === 'available') throw new HostingRefusal('این دامنه هنوز ثبت نشده است؛ آن را ثبت کنید', 409, 'DOMAIN_NOT_REGISTERED')
  return {
    currency: tld.currency,
    amountMinor: transfer ? tld.transferMinor : tld.registerMinor * BigInt(years),
    label: `${transfer ? 'انتقال' : 'ثبت'} دامنهٔ ${unicode(name)}${transfer ? '' : ` · ${years.toLocaleString('fa-IR')} سال`}`,
    meta: { kind: 'domain', name, tldId: tld.id, years, action: transfer ? 'TRANSFER' : 'REGISTER', handle,jokerContact:String(request.jokerContact||'').slice(0,64),authCode: authCode ? encryptPanelCredential(authCode) : '', renewMinor: tld.renewMinor.toString(), availability: state, productName: unicode(name), contentPath: '/dashboard/services' },
  }
}

/** After payment: the domain row (once per order, one live row per name) and a registry task for staff. */
export async function fulfillDomainOrder(orderId: number) {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true, userId: true, status: true, meta: true, currency: true } })
  if (!order || order.status !== 'PAID' || order.userId === null) throw new Error('domain order is not paid or has no buyer')
  const buyerId = order.userId
  const meta = parseMeta(order.meta)
  if (meta.kind !== 'domain') throw new Error('not a domain order')
  let domain = await db.domain.findUnique({ where: { orderId } })
  if (!domain) {
    try {
      domain = await db.$transaction(async (tx) => {
        const created = await tx.domain.create({ data: {
          userId: buyerId, tldId: Number(meta.tldId), name: String(meta.name), kind: String(meta.action) === 'TRANSFER' ? 'TRANSFER' : 'REGISTER', years: Number(meta.years) || 1,
          renewMinor: BigInt(String(meta.renewMinor)), currency: order.currency, orderId, handle: String(meta.handle || ''), authCode: String(meta.authCode || ''),
        } })
        await tx.domainAction.create({ data: { domainId: created.id, actor: 'SYSTEM', kind: created.kind, status: 'WAITING', idempotencyKey: `order:${orderId}`, detail: `${created.kind === 'TRANSFER' ? 'انتقال' : 'ثبت'} در رجیستری${meta.availability === 'unknown' ? ' (وضعیت آزاد بودن بررسی نشد)' : ''}` } })
        return created
      })
    } catch (error) {
      if ((error as { code?: string })?.code !== 'P2002') throw error
      const existing = await db.domain.findUnique({ where: { orderId } })
      if (existing) domain = existing
      else {
        // The name was taken by another order between quote and payment: the money goes back.
        await refundOrder(order.id, order.userId, `دامنهٔ ${unicode(String(meta.name))} همزمان سفارش داده شد`)
        return null
      }
    }
  }
  await notify(order.userId, domain.id, 'received', {
    titleFa: 'سفارش دامنه ثبت شد',
    titleEn: 'Domain order received',
    bodyFa: `${unicode(domain.name)} در حال ${domain.kind === 'TRANSFER' ? 'انتقال' : 'ثبت'} است. پس از تکمیل اطلاع می‌دهیم.`,
    bodyEn: `The ${domain.kind === 'TRANSFER' ? 'transfer' : 'registration'} of ${unicode(domain.name)} is in progress. We'll let you know when it's complete.`,
  })
  const registrar=(await db.domainTld.findUnique({where:{id:domain.tldId}}))?.registrarId
  if(domain.kind==='REGISTER'&&await cloudManaged(registrar||null))await queueDomainOperation(domain.id,orderId,'REGISTER')
  return domain.id
}

async function refundOrder(orderId: number, userId: number, reason: string, tx?: Prisma.TransactionClient) {
  const order = await (tx ?? db).order.findUniqueOrThrow({ where: { id: orderId, userId }, select: { totalMinor: true, currency: true, invoice: { select: { id: true } } } })
  const refund = await moveWallet({ userId, amount: legacyNumber(order.totalMinor, normalizeCurrency(order.currency)), currency: order.currency, type: 'REFUND', description: reason, orderId, invoiceId: order.invoice?.id ?? null, idempotencyKey: `domain-refund:${orderId}` }, tx)
  if (!refund.ok) throw new Error(`domain refund failed: ${refund.message || ''}`)
}

// ============ Staff ============

export async function adminDomains(filter: { status?: string; q?: string; page?: number }) {
  const page = Math.max(1, Math.trunc(Number(filter.page) || 1)), take = 30
  const q = toAscii(filter.q).slice(0, 80) || String(filter.q || '').trim().slice(0, 80)
  const where = {
    ...(filter.status && ['PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED'].includes(filter.status) ? { status: filter.status } : {}),
    ...(filter.status === 'TASKS' ? { actions: { some: { status: 'WAITING' } } } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { user: { email: { contains: q, mode: 'insensitive' as const } } }, { handle: { contains: q } }] } : {}),
  }
  const [rows, total, tasks] = await Promise.all([
    db.domain.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * take, take, include: {
      user: { select: { email: true, name: true } }, actions: { orderBy: { id: 'desc' }, take: 10 },
      tld: { include: { registrar: true } }, cloudOperations: registrationProof,
    } }),
    db.domain.count({ where }),
    db.domainAction.count({ where: { status: 'WAITING' } }),
  ])
  const [pending, pendingRecords] = await Promise.all([db.domainAction.findMany({
    where: { domainId: { in: rows.map(row => row.id) }, ...waitingNameserver },
    select: { domainId: true, id: true, nameserverTarget: true, createdAt: true, nameserverOperation: { select: { id: true, status: true } } },
    orderBy: { id: 'asc' },
  }), pendingDnsRecordRequests(rows)])
  const byDomain = new Map(pending.map(action => [action.domainId, action]))
  return { page, pages: Math.max(1, Math.ceil(total / take)), total, tasks, domains: rows.map(({ renewMinor, authCode, nameservers, nameserversUncertain, tld, cloudOperations, ...row }) => ({
    ...row, display: unicode(row.name), renewMinor: renewMinor.toString(), hasAuthCode: Boolean(authCode), nameservers: parseList(nameservers),
    actions: row.actions.map(action => ({ ...action, ...publicDomainActionDetail(action, row.name) })),
    pendingDnsRecord: pendingRecords.get(row.id) ?? null,
    dns: domainDnsState({ nameservers, nameserversUncertain }, byDomain.get(row.id) ?? null),
    nameserverAutomation: byDomain.get(row.id)?.nameserverOperation ?? null,
    canQueueNameservers: byDomain.has(row.id) && canQueueNameservers(row, tld.registrar, cloudOperations[0] ?? null),
    canObserveDnsRecord: pendingRecords.has(row.id) && canQueueNameservers(row, tld.registrar, cloudOperations[0] ?? null),
  })) }
}

/** Staff finished the registration or transfer at the registry: the domain is active until the given date. */
export async function completeDomainRegistration(domainId: number, input: { expiresAt?: unknown; nameservers?: unknown }, actorId: number) {
  const now = new Date()
  const { domain, expiresAt } = await cloudTransaction(async tx => {
    await assertNoCloudOperation(undefined, domainId, tx)
    const domain = await tx.domain.findUnique({ where: { id: domainId } })
    if (!domain) throw new HostingRefusal('دامنه پیدا نشد', 404)
    if (domain.status !== 'PENDING') throw new HostingRefusal('این دامنه در انتظار ثبت نیست', 409)
    const given = input.expiresAt ? new Date(String(input.expiresAt)) : null
    if (given && (Number.isNaN(given.getTime()) || given <= now)) throw new HostingRefusal('تاریخ انقضا باید در آینده باشد')
    const expiresAt = given || renewedExpiry(now, domain.years)
    const nameservers = input.nameservers ? normalizeNameservers(input.nameservers) : null
    const claimed = await tx.domain.updateMany({
      where: { id: domain.id, status: 'PENDING' },
      data: { status: 'ACTIVE', registeredAt: now, expiresAt, ...(nameservers ? { nameservers: JSON.stringify(nameservers) } : {}), authCode: '' },
    })
    if (claimed.count !== 1) throw new HostingRefusal('وضعیت دامنه همزمان تغییر کرد', 409)
    await tx.domainAction.updateMany({
      where: { domainId: domain.id, kind: { in: ['REGISTER', 'TRANSFER'] }, status: 'WAITING' },
      data: { status: 'DONE', actorId, finishedAt: now },
    })
    return { domain, expiresAt }
  })
  await notify(domain.userId, domain.id, 'active', {
    titleFa: 'دامنهٔ شما فعال شد',
    titleEn: 'Your domain is active',
    bodyFa: `${unicode(domain.name)} ثبت شد و تا ${new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(expiresAt)} اعتبار دارد.`,
    bodyEn: `${unicode(domain.name)} is active and valid until ${domainDateEn.format(expiresAt)}.`,
  })
  return { id: domain.id, expiresAt }
}

/** Staff could not register it (taken, refused by the registry): the order is cancelled and the money returned. */
export async function cancelDomainOrder(domainId: number, reason: string, actorId: number) {
  const text = String(reason || '').trim().slice(0, 300)
  const finishedAt = new Date()
  const domain = await cloudTransaction(async tx => {
    await assertNoCloudOperation(undefined, domainId, tx)
    const domain = await tx.domain.findUnique({ where: { id: domainId } })
    if (!domain) throw new HostingRefusal('دامنه پیدا نشد', 404)
    if (domain.status !== 'PENDING') throw new HostingRefusal('فقط سفارشی که هنوز ثبت نشده لغو می‌شود', 409)
    const claimed = await tx.domain.updateMany({ where: { id: domain.id, status: 'PENDING' }, data: { status: 'CANCELLED', authCode: '' } })
    if (claimed.count !== 1) throw new HostingRefusal('وضعیت دامنه همزمان تغییر کرد', 409)
    if (domain.orderId) await refundOrder(domain.orderId, domain.userId, `برگشت سفارش دامنهٔ ${unicode(domain.name)}`, tx)
    await tx.domainAction.updateMany({ where: { domainId: domain.id, status: 'WAITING' }, data: { status: 'FAILED', finishedAt } })
    await tx.domainAction.create({ data: { domainId: domain.id, actorId, actor: 'STAFF', kind: 'CANCEL', detail: text || 'ثبت نشد', finishedAt } })
    return domain
  })
  await notify(domain.userId, domain.id, 'cancelled',
    domainCancellationNoticeSource(unicode(domain.name), text, Boolean(domain.orderId)))
  return { id: domain.id }
}

/** A registry task (renewal, name servers, transfer code) done by staff. */
export async function completeDomainTask(
  actionId: number, actorId: number, note = '', audit?: (tx: Prisma.TransactionClient) => Promise<unknown>,
) {
  const action = await db.domainAction.findUnique({ where: { id: actionId }, include: { domain: { select: { id: true, userId: true, name: true } } } })
  if (!action || !['RENEW', 'NAMESERVERS', 'AUTHCODE'].includes(action.kind)) throw new HostingRefusal('کار پیدا نشد', 404)
  if (action.kind === 'NAMESERVERS') return completeNameserverRequest(action.id, action.domainId, actorId, note, audit)
  const transfer = action.kind === 'AUTHCODE'
  const input = String(note || '').trim()
  if (transfer && input && !validTransferCode(input)) throw new HostingRefusal('کد انتقال باید بین ۴ و ۲۰۰ نویسه و در یک خط باشد', 400)
  const text = transfer ? '' : input.slice(0, 500)
  const finish = async (tx: Prisma.TransactionClient) => {
    if (transfer) await ownLive(action.domain.userId, action.domainId, tx)
    if (transfer && action.actorId !== action.domain.userId) throw new HostingRefusal('درخواست برای مالک فعلی ثبت نشده است', 409)
    await assertNoCloudOperation(undefined, action.domainId, tx)
    const sealed = transfer && input ? sealTransferCode(input, { userId: action.domain.userId, domainId: action.domainId, actionId }) : undefined
    if (sealed === null) throw new HostingRefusal('ذخیرهٔ امن کد انتقال در دسترس نیست', 503)
    const done = await tx.domainAction.updateMany({ where: { id: action.id, status: 'WAITING' }, data: {
      status: 'DONE', actorId, finishedAt: new Date(), ...(sealed && { detail: sealed }),
    } })
    if (done.count !== 1) throw new HostingRefusal('این کار قبلاً انجام شده است', 409)
    if (text) await tx.domainAction.create({ data: { domainId: action.domainId, actorId, actor: 'STAFF', kind: 'NOTE', detail: text, finishedAt: new Date() } })
    if (audit) await audit(tx)
    const name = unicode(action.domain.name)
    const copy = transfer ? domainTransferNoticeSource(name, Boolean(sealed)) : {
      titleFa: 'درخواست دامنه انجام شد',
      titleEn: 'Domain request completed',
      bodyFa: `${action.detail} برای ${name} انجام شد.${text ? ` ${text}` : ''}`,
      bodyEn: `Your request for ${name} has been completed. View the domain details for more information.`,
    }
    await createDomainNotice(action.domain.userId, action.domainId, `task:${action.id}`, copy, tx)
  }
  if (transfer) await withDomainLock(action.domainId, finish)
  else await db.$transaction(finish)
  return { id: action.id }
}

// ============ Renewal ============

export async function domainRenewQuote(userId: number, domainId: number, yearsInput: unknown, reader: Pick<Prisma.TransactionClient, 'domain' | 'hostingOperation'> = db) {
  await assertNoCloudOperation(undefined, domainId, reader)
  const domain = await reader.domain.findFirst({ where: { id: domainId, userId }, include: { tld: { select: { years: true } } } })
  if (!domain) throw new HostingRefusal('دامنه پیدا نشد', 404, 'DOMAIN_NOT_FOUND')
  if (!['ACTIVE', 'EXPIRED'].includes(domain.status) || !domain.expiresAt) throw new HostingRefusal('این دامنه قابل تمدید نیست', 409, 'DOMAIN_NOT_RENEWABLE')
  const years = Math.trunc(Number(yearsInput))
  if (!parseYears(domain.tld.years).includes(years)) throw new HostingRefusal('این مدت برای این پسوند نیست', 400, 'DOMAIN_YEARS')
  return {
    currency: domain.currency, amountMinor: domain.renewMinor * BigInt(years), label: `تمدید دامنهٔ ${unicode(domain.name)} · ${years.toLocaleString('fa-IR')} سال`,
    meta: { kind: 'domain-renewal', domainId: domain.id, years, expiresAt: domain.expiresAt.toISOString(), productName: unicode(domain.name), contentPath: `/dashboard/domains/${domain.id}` },
  }
}

async function lockRenewalDomain(tx: Prisma.TransactionClient, userId: number, domainId: number) {
  if (!process.env.DATABASE_URL?.startsWith('file:')) {
    await tx.$queryRaw`SELECT id FROM "Domain" WHERE id = ${domainId} AND "userId" = ${userId} FOR UPDATE`
  }
}

/** Recheck the scheduled term and its consent inside the transaction that pays for it. */
export async function claimAutomaticDomainRenewal(tx: Prisma.TransactionClient, userId: number, domainId: number, years: unknown, term: string, priceMinor: bigint, currency: string) {
  if (!await isModuleEnabled('hosting', tx)) throw new HostingRefusal('تمدید دامنه غیرفعال است', 403, 'HOSTING_DISABLED')
  await lockRenewalDomain(tx, userId, domainId)
  const consent = await tx.domain.findFirst({
    where: { id: domainId, userId, autoRenew: true, expiresAt: new Date(term) }, select: { id: true },
  })
  if (!consent) throw new HostingRefusal('تمدید خودکار خاموش شده یا انقضای دامنه تغییر کرده است.', 409, 'AUTOMATIC_RENEWAL_CHANGED')
  const quote = await domainRenewQuote(userId, domainId, years, tx)
  if (quote.amountMinor !== priceMinor || normalizeCurrency(quote.currency) !== currency) {
    throw new HostingRefusal('مبلغ تمدید دامنه تغییر کرده است.', 409, 'AUTOMATIC_RENEWAL_CHANGED')
  }
}

/** A paid renewal moves the expiry by its years once per order and asks staff to renew at the registry. */
export async function applyDomainRenewal(orderId: number) {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true, userId: true, status: true, meta: true } })
  if (!order || order.status !== 'PAID') throw new Error('domain renewal order is not paid')
  const meta = parseMeta(order.meta)
  if (meta.kind !== 'domain-renewal') throw new Error('not a domain renewal order')
  const key = `renew:order:${order.id}`
  if (await db.domainAction.findUnique({ where: { idempotencyKey: key } })) return { repeated: true }
  const domain = await db.domain.findUnique({ where: { id: Number(meta.domainId) } })
  if (!domain || domain.userId !== order.userId) throw new Error('domain of a renewal is missing or not the buyer\'s')
  if (domain.status === 'CANCELLED' || !domain.expiresAt) {
    const userId = domain.userId
    return db.$transaction(async tx => {
      await lockRenewalDomain(tx, userId, domain.id)
      if (await tx.domainAction.findUnique({ where: { idempotencyKey: key } })) return { repeated: true }
      const current = await tx.domain.findFirst({
        where: { id: domain.id, userId }, select: { status: true, expiresAt: true, name: true },
      })
      if (!current || (current.status !== 'CANCELLED' && current.expiresAt)) {
        throw new Error('domain changed before renewal refund; retry')
      }
      await refundOrder(order.id, userId, `برگشت تمدید ${unicode(current.name)}`, tx)
      await tx.domainAction.create({
        data: { domainId: domain.id, actor: 'SYSTEM', kind: 'RENEW', status: 'FAILED', idempotencyKey: key, detail: 'دامنه فعال نبود؛ مبلغ برگشت', finishedAt: new Date() },
      })
      return { refunded: true }
    })
  }
  const years = Number(meta.years) || 1
  const registrar=(await db.domainTld.findUnique({where:{id:domain.tldId}}))?.registrarId
  if(await cloudManaged(registrar||null)){
    await queueDomainOperation(domain.id,order.id,'RENEW')
    return {pending:true}
  }
  const userId = domain.userId
  return db.$transaction(async tx => {
    await lockRenewalDomain(tx, userId, domain.id)
    if (await tx.domainAction.findUnique({ where: { idempotencyKey: key } })) return { repeated: true }
    const current = await tx.domain.findFirst({
      where: { id: domain.id, userId, status: { in: ['ACTIVE', 'EXPIRED'] } },
      select: { expiresAt: true, status: true, name: true },
    })
    if (!current?.expiresAt) throw new Error('domain changed during renewal; retry')
    const expiresAt = renewedExpiry(current.expiresAt, years)
    const moved = await tx.domain.updateMany({
      where: { id: domain.id, userId, status: current.status, expiresAt: current.expiresAt },
      data: { expiresAt, status: 'ACTIVE' },
    })
    if (moved.count !== 1) throw new Error('domain changed during renewal; retry')
    await tx.domainAction.create({
      data: { domainId: domain.id, actorId: userId, actor: 'CUSTOMER', kind: 'RENEW', status: 'WAITING',
        idempotencyKey: key, detail: `تمدید ${years.toLocaleString('fa-IR')} ساله در رجیستری` },
    })
    const name = unicode(current.name)
    const dateFa = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(expiresAt)
    await createDomainNotice(userId, domain.id, `renewed:${order.id}`, {
      titleFa: 'تمدید دامنه در انتظار ثبت است',
      titleEn: 'Domain renewal is pending registry confirmation',
      bodyFa: `سررسید ${name} در موبوکام تا ${dateFa} به‌روزرسانی شد. ثبت تمدید در رجیستری در انتظار تأیید است.`,
      bodyEn: `The local expiry for ${name} is now ${domainDateEn.format(expiresAt)}. Registry renewal is awaiting confirmation.`,
    }, tx)
    return { expiresAt }
  })
}

export async function domainOrdersWithoutDelivery(limit = 20) {
  const orders = await db.order.findMany({ where: { status: 'PAID', OR: [{ meta: { contains: '"kind":"domain"' } }, { meta: { contains: '"kind":"domain-renewal"' } }], invoice: { status: 'PAID' } }, orderBy: { id: 'desc' }, take: 200, select: { id: true, invoice: { select: { id: true } } } })
  if (!orders.length) return []
  const ids = orders.map((order) => order.id)
  const [jobs, domains, actions] = await Promise.all([
    db.fulfillmentJob.findMany({ where: { orderId: { in: ids }, kind: { in: ['DOMAIN_ORDER', 'DOMAIN_RENEW'] } }, select: { orderId: true } }),
    db.domain.findMany({ where: { orderId: { in: ids } }, select: { orderId: true } }),
    db.domainAction.findMany({ where: { idempotencyKey: { in: ids.map((id) => `renew:order:${id}`) } }, select: { idempotencyKey: true } }),
  ])
  const covered = new Set([...jobs.map((job) => job.orderId), ...domains.map((row) => row.orderId), ...actions.map((action) => Number(String(action.idempotencyKey).split(':').pop()))])
  return orders.filter((order) => !covered.has(order.id)).slice(0, limit).map((order) => ({ orderId: order.id, invoiceId: order.invoice?.id ?? null }))
}

// ============ Customer ============

export async function memberDomains(userId: number) {
  const rows = await db.domain.findMany({ where: { userId }, orderBy: [{ status: 'asc' }, { id: 'desc' }], select: { id: true, name: true, status: true, kind: true, expiresAt: true, autoRenew: true } })
  return rows.map((row) => ({ ...row, display: unicode(row.name) }))
}

function publicDomainActionDetail(action: Parameters<typeof presentDnsRecordAction>[0], name: string) {
  return action.kind === 'AUTHCODE' ? { detail: 'درخواست کد انتقال' } : presentDnsRecordAction(action, name)
}

function latestTransferRequest(userId: number, domainId: number, reader: Pick<Prisma.TransactionClient, 'domainAction'> = db) {
  return reader.domainAction.findFirst({ where: { domainId, domain: { userId }, kind: 'AUTHCODE' },
    orderBy: { id: 'desc' }, select: { id: true, actorId: true, status: true, detail: true } })
}

export async function memberDomain(userId: number, domainId: number) {
  const row = await db.domain.findFirst({ where: { id: domainId, userId }, include: { tld: { select: { suffix: true, years: true, needsHandle: true } }, actions: { orderBy: { id: 'desc' }, take: 20 } } })
  if (!row) return null
  const { authCode: _authCode, renewMinor, nameservers, nameserversUncertain, actions, tld, ...domain } = row
  const [nameserverRequest, pendingRecords, transferRequest] = await Promise.all([
    currentNameserverRequest(domainId), pendingDnsRecordRequests([row], userId),
    latestTransferRequest(userId, domainId),
  ])
  return {
    ...domain, display: unicode(domain.name), renewMinor: renewMinor.toString(), nameservers: parseList(nameservers), suffix: tld.suffix, yearOptions: parseYears(tld.years),
    dns: domainDnsState({ nameservers, nameserversUncertain }, nameserverRequest),
    pendingDnsRecord: pendingRecords.get(domainId) ?? null,
    pendingAuthCode: transferRequest?.status === 'WAITING' && transferRequest.actorId === userId,
    hasTransferCode: transferRequest?.status === 'DONE' && hasTransferCode(transferRequest.detail, { userId, domainId, actionId: transferRequest.id }),
    actions: actions.filter(action => action.kind !== DNS_RECORD_ACTION || action.actorId === userId)
      .map((action) => ({ id: action.id, kind: action.kind, status: action.status, actor: action.actor, createdAt: action.createdAt, ...publicDomainActionDetail(action, domain.name) })),
  }
}

async function ownLive(userId: number, domainId: number, reader: Pick<Prisma.TransactionClient, 'domain'> = db) {
  const domain = await reader.domain.findFirst({ where: { id: domainId, userId } })
  if (!domain) throw new HostingRefusal('دامنه پیدا نشد', 404)
  if (!['ACTIVE', 'EXPIRED'].includes(domain.status)) throw new HostingRefusal('این دامنه هنوز فعال نشده است', 409)
  return domain
}

export async function setDomainAutoRenew(userId: number, domainId: number, on: boolean) {
  return withDomainLock(domainId, async tx => {
    const domain = await ownLive(userId, domainId, tx)
    if (domain.autoRenew === on) return { autoRenew: on }
    const changed = await tx.domain.updateMany({ where: { id: domainId, userId, status: domain.status, autoRenew: domain.autoRenew }, data: { autoRenew: on } })
    if (changed.count !== 1) throw new HostingRefusal('وضعیت دامنه تغییر کرد. صفحه را تازه کنید.', 409)
    await tx.domainAction.create({ data: { domainId, actorId: userId, actor: 'CUSTOMER', kind: 'NOTE', detail: on ? 'تمدید خودکار از کیف پول روشن شد' : 'تمدید خودکار خاموش شد', finishedAt: new Date() } })
    return { autoRenew: on }
  })
}

/** A transfer-out code, at most once a day; staff send it after checking the request. */
export async function requestAuthCode(userId: number, domainId: number) {
  return withDomainLock(domainId, async tx => {
    await ownLive(userId, domainId, tx)
    const key = `authcode:${domainId}:${new Date().toISOString().slice(0, 10)}`
    const previous = await latestTransferRequest(userId, domainId, tx)
    if (await tx.domainAction.findUnique({ where: { idempotencyKey: key }, select: { id: true } }))
      throw new HostingRefusal('امروز این درخواست را ثبت کرده‌اید', 429)
    if (previous?.status === 'WAITING' && previous.actorId === userId) throw new HostingRefusal('درخواست قبلی هنوز در حال بررسی است', 409)
    await tx.domainAction.create({ data: { domainId, actorId: userId, actor: 'CUSTOMER', kind: 'AUTHCODE', status: 'WAITING', idempotencyKey: key, detail: 'درخواست کد انتقال' } })
    return { requested: true }
  })
}

export async function revealDomainTransferCode(userId: number, domainId: number, audit: (tx: Prisma.TransactionClient) => Promise<unknown>) {
  return withDomainLock(domainId, async tx => {
    await ownLive(userId, domainId, tx)
    const request = await latestTransferRequest(userId, domainId, tx)
    const code = request?.status === 'DONE' ? openTransferCode(request.detail, { userId, domainId, actionId: request.id }) : null
    if (!code) throw new HostingRefusal('کد انتقالی برای نمایش وجود ندارد', 409)
    await audit(tx)
    return code
  })
}

// ============ Scheduled ============

async function recordAutomaticDomainRenewalFailure(domain: { id: number; userId: number; expiresAt: Date }, insufficient: boolean) {
  await db.$transaction(async tx => {
    await lockRenewalDomain(tx, domain.userId, domain.id)
    const current = await tx.domain.findFirst({
      where: { id: domain.id, userId: domain.userId, expiresAt: domain.expiresAt, autoRenew: true, status: { in: ['ACTIVE', 'EXPIRED'] } },
      select: { name: true },
    })
    if (!current) return

    const term = domain.expiresAt.toISOString()
    const name = unicode(current.name)
    const notice = await createInboxEvent({
      userId: domain.userId, kind: 'HOSTING', dedupeKey: `domain:${domain.id}:renew-failed:${term}`,
      href: `/dashboard/domains/${domain.id}`,
      titleFa: 'تمدید خودکار دامنه انجام نشد',
      titleEn: 'Automatic domain renewal failed',
      bodyFa: `${name}: ${insufficient
        ? renewalWalletReasonLabels.balance + ' کیف پول را شارژ کنید یا دستی تمدید کنید.'
        : renewalWalletReasonLabels.payment + ' کیف پول را بررسی کنید یا دستی تمدید کنید.'}`,
      bodyEn: insufficient
        ? `${name} could not be renewed automatically because your wallet balance was too low. Add funds or renew manually.`
        : `${name} could not be renewed automatically. Check your wallet balance or renew manually.`,
    }, tx)
    const idempotencyKey = walletRenewalFailureActionPrefix(domain.id) + term
    await tx.domainAction.upsert({
      where: { idempotencyKey },
      create: {
        domainId: domain.id, kind: 'RENEW', actor: 'SYSTEM', status: 'FAILED', idempotencyKey,
        detail: walletRenewalFailureDetail, createdAt: notice.createdAt, finishedAt: notice.createdAt,
      },
      update: {},
    })
  })
}

/** Reminders, wallet renewal from three days before expiry, and EXPIRED after it. Hourly; repeats safely. */
export async function runDomainLifecycle(now = new Date()) {
  const counters = { checked: 0, reminded: 0, renewed: 0, expired: 0, failed: 0 }
  if (!await isModuleEnabled('hosting')) return counters
  const settings = domainSettings(await getModuleSettings('hosting').catch(() => ({} as Record<string, unknown>)))
  const horizon = new Date(now.getTime() + (Math.max(...settings.reminderDays) + 1) * 86_400_000)
  const rows = await db.domain.findMany({ where: { status: { in: ['ACTIVE', 'EXPIRED'] }, expiresAt: { lte: horizon } }, select: { id: true, userId: true, name: true, status: true, expiresAt: true, autoRenew: true }, take: 5000 })
  for (const row of rows) {
    counters.checked++
    try {
      const step = domainStep(row, now, settings)
      if (!step || !row.expiresAt) continue
      const stamp = row.expiresAt.toISOString()
      if (step.kind === 'remind') counters.reminded += await notify(row.userId, row.id, `due:${step.days}:${stamp}`, {
        titleFa: 'زمان تمدید دامنه نزدیک است',
        titleEn: 'Domain renewal is due soon',
        bodyFa: `${step.days.toLocaleString('fa-IR')} روز تا انقضای ${unicode(row.name)} مانده است.${row.autoRenew ? ' از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید.' : ''}`,
        bodyEn: `${unicode(row.name)} expires in ${step.days} ${step.days === 1 ? 'day' : 'days'}.${row.autoRenew ? ' Check your wallet balance for automatic renewal.' : ''}`,
      })
      else if (step.kind === 'expire') {
        const expired = await db.$transaction(async tx => {
          const moved = await tx.domain.updateMany({
            where: { id: row.id, userId: row.userId, status: 'ACTIVE', expiresAt: row.expiresAt },
            data: { status: 'EXPIRED' },
          })
          if (moved.count !== 1) return false
          await tx.domainAction.create({
            data: { domainId: row.id, actor: 'SYSTEM', kind: 'EXPIRE', detail: 'اعتبار دامنه تمام شد', finishedAt: now },
          })
          await createDomainNotice(row.userId, row.id, `expired:${stamp}`, {
            titleFa: 'دامنهٔ شما منقضی شد',
            titleEn: 'Your domain has expired',
            bodyFa: `${unicode(row.name)} منقضی شد. هرچه زودتر تمدید کنید تا از دست نرود.`,
            bodyEn: `${unicode(row.name)} has expired. Renew it as soon as possible to avoid losing it.`,
          }, tx)
          return true
        })
        counters.expired += Number(expired)
      } else if (step.kind === 'renew') {
        const { executeCheckout } = await import('@/modules/checkout/server/checkout')
        const { getSettings } = await import('@/modules/settings/server')
        const outcome = await executeCheckout({ userId: row.userId, domainRenew: { domainId: row.id, years: 1 }, payWith: 'wallet',
          idempotencyKey: `domain-renew-${row.id}-${row.expiresAt.getTime()}`,
          siteUrl: (await getSettings()).siteUrl || process.env.NEXTAUTH_URL || '' }, { automaticRenewalTerm: stamp })
        if (outcome.ok) counters.renewed += Number(outcome.data.paid === true)
        else if (outcome.code !== 'AUTOMATIC_RENEWAL_CHANGED') {
          await recordAutomaticDomainRenewalFailure({ id: row.id, userId: row.userId, expiresAt: row.expiresAt }, outcome.code === 'INSUFFICIENT_FUNDS')
        }
      }
    } catch (error) {
      counters.failed++
      logEvent('error', 'domain.lifecycle_failed', { domainId: row.id, error: String(error) })
    }
  }
  return counters
}
