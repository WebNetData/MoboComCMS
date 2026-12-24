import type { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { clientIp, rateLimitHit, rateLimitStrict } from '@/platform/http/rate-limit'
import { auditAdmin, auditAdminStrict } from '@/platform/audit/server'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { moduleGuard } from '@/extensions/server/modules'
import { requireUser } from '@/modules/identity/server/access'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { userOpensSection } from '@/modules/account/server/section-access'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { HostingError } from '@/modules/hosting/domain/catalog'
import { HostingRefusal } from '@/modules/hosting/server/services'
import { observeDomainNameservers } from '@/modules/hosting/server/domain-nameservers'
import { requestDnsRecord, reviewDnsRecordRequest } from '@/modules/hosting/server/domain-dns-records'
import { confirmPendingDnsRecord, observePendingDnsRecord } from '@/modules/hosting/server/domain-dns-readback'
import { queueNameserverOperation } from '@/modules/hosting/server/cloud-operations/domain-nameserver-intents'
import { memberDomainHistory, memberOperationHistory, readOperationHistoryTarget, readServiceHistoryCursor } from '@/modules/hosting/server/service-history'
import {
  adminDomains, adminTlds, cancelDomainOrder, completeDomainRegistration, completeDomainTask, deleteTld, memberDomain, memberDomains,
  requestAuthCode, requestNameservers, revealDomainTransferCode, saveTld, searchDomains, setDomainAutoRenew,
} from '@/modules/hosting/server/domains'

const privateJson = (body: unknown) => { const response = ok(body); response.headers.set('cache-control', 'private, no-store'); return response }
const refusal = (error: unknown) => {
  if (error instanceof JsonBodyError) return err(error.message, error.status)
  if (error instanceof HostingRefusal) return err(error.message, error.status, { code: error.code })
  if (error instanceof HostingError) return err(error.message, 400, { code: 'HOSTING' })
  throw error
}
const PERMISSIONS = ['hosting.manage']

/** GET /api/hosting/domains/search?q= — public; a visitor can search a few times a minute. */
export async function GET_search(req: NextRequest) {
  const off = await moduleGuard('hosting')
  if (off) return off
  if (!rateLimitHit(`domains:search:${clientIp(req.headers)}`, 20, 60_000).ok) return err('چند لحظه بعد دوباره جست‌وجو کنید', 429)
  const q = new URL(req.url).searchParams.get('q') || ''
  return privateJson(await searchDomains(q.slice(0, 260)))
}

/** GET /api/hosting/domains — the member's own domains. */
export async function GET_domains(req: NextRequest) {
  const off = await moduleGuard('hosting')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401)
  return privateJson({ domains: await memberDomains(user.id) })
}

const domainId = async (params: Promise<{ id: string }>) => {
  const raw = (await params).id
  const id = Number(raw)
  return /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : 0
}

/** GET /api/hosting/domains/:id — one of the member's own domains; another member's answers 404. */
export async function GET_domain(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const off = await moduleGuard('hosting')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401)
  const id = await domainId(params)
  if (req.nextUrl.searchParams.get('view') === 'operation-history') {
    const target = readOperationHistoryTarget(req.nextUrl.searchParams)
    if (!target) return err('درخواست تاریخچه معتبر نیست', 400)
    const history = id ? await memberOperationHistory(user.id, 'domain', id, target.operation, target.before) : null
    return history ? privateJson(history) : err('عملیات پیدا نشد', 404)
  }
  if (req.nextUrl.searchParams.get('view') === 'history') {
    const cursor = readServiceHistoryCursor(req.nextUrl.searchParams.get('cursor'))
    if (cursor === undefined) return err('نشانگر تاریخچه معتبر نیست', 400)
    const history = id ? await memberDomainHistory(user.id, id, cursor) : null
    return history ? privateJson(history) : err('دامنه پیدا نشد', 404)
  }
  const domain = id ? await memberDomain(user.id, id) : null
  if (!domain) return err('دامنه پیدا نشد', 404)
  return privateJson({ domain })
}

const hasSameOrigin = (req: NextRequest) => {
  const origin = req.headers.get('origin')
  return !!origin && originIsThisSite(origin, req.headers.get('host') ?? req.nextUrl.host)
}

/** POST /api/hosting/domains/:id serves member commands and private transfer-code reveals. */
export async function POST_domain(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const off = await moduleGuard('hosting')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401)
  const id = await domainId(params)
  if (!id) return err('دامنه پیدا نشد', 404)
  if (!(await rateLimitStrict(`domains:action:${user.id}`, 20, 60_000)).ok) return err('چند لحظه بعد دوباره امتحان کنید', 429)
  try {
    const body = await readJsonObject(req, 16 * 1024)
    if (body?.action === 'auto-renew') return privateJson(await setDomainAutoRenew(user.id, id, body.on === true))
    if (body?.action === 'nameservers' || body?.action === 'check-nameservers' || body?.action === 'dns-record') {
      if (!hasSameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
      if (!await userOpensSection('hosting', user.id, true) || await sectionClosedFor('hosting', user.id)) return err('دسترسی به دامنه در دسترس نیست', 403)
      if (body.action === 'nameservers') return privateJson(await requestNameservers(user.id, id, body.nameservers))
      if (body.action === 'dns-record') return privateJson(await requestDnsRecord(user.id, id, body.change))
      if (!(await rateLimitStrict(`domains:dns:${user.id}`, 4, 60_000)).ok) return err('کمی بعد دوباره تلاش کنید', 429)
      return privateJson(await observeDomainNameservers(user.id, id))
    }
    if (body?.action === 'authcode' || body?.action === 'reveal-authcode') {
      if (!hasSameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
      if (!await userOpensSection('hosting', user.id, true) || await sectionClosedFor('hosting', user.id)) return err('دسترسی به دامنه در دسترس نیست', 403)
      if (body.action === 'authcode') return privateJson(await requestAuthCode(user.id, id))
      if (!(await rateLimitStrict(`domains:reveal-authcode:${user.id}`, 6, 60_000)).ok) return err('کمی بعد دوباره تلاش کنید', 429)
      const code = await revealDomainTransferCode(user.id, id, tx =>
        auditAdminStrict({ req, actor: user, action: 'hosting.domain.authcode.reveal', targetType: 'domain', targetId: id }, tx))
      return privateJson({ code })
    }
    return err('عملیات نامعتبر است')
  } catch (error) { return refusal(error) }
}

/** GET /api/admin/hosting/domains?status=&q=&page= */
export async function GET_admin_domains(req: NextRequest) {
  const g = await adminGuard(req, 'hosting', PERMISSIONS)
  if ('response' in g) return g.response
  const url = new URL(req.url)
  return privateJson(await adminDomains({ status: url.searchParams.get('status') || '', q: url.searchParams.get('q') || '', page: Number(url.searchParams.get('page')) || 1 }))
}

/** POST /api/admin/hosting/domains { op: complete | cancel | complete-task | queue-nameservers | observe-dns-record | confirm-dns-record | review-dns-record, id, … } */
export async function POST_admin_domains(req: NextRequest) {
  const g = await adminGuard(req, 'hosting', PERMISSIONS)
  if ('response' in g) return g.response
  try {
    const body = await readJsonObject(req, 16 * 1024)
    const id = Number(body.id) || 0
    if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) return err('پیدا نشد', 404)
    if (body.op === 'observe-dns-record' || body.op === 'confirm-dns-record') {
      if (!hasSameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
      if (!(await rateLimitStrict(`domains:observe-dns-record:${g.admin.id}`, 6, 60_000)).ok)
        return err('کمی بعد دوباره تلاش کنید', 429)
      if (body.op === 'observe-dns-record') return privateJson(await observePendingDnsRecord(id))
      return privateJson(await confirmPendingDnsRecord(id, body.note, tx =>
        auditAdminStrict({ req, actor: g.admin, action: 'hosting.domain.dns-record.review', targetType: 'domain-action', targetId: id,
          metadata: { decision: 'applied', evidence: 'JOKER' } }, tx)))
    }
    if (body.op === 'review-dns-record') {
      if (!hasSameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
      return privateJson(await reviewDnsRecordRequest(id, body.decision, body.note, tx =>
        auditAdminStrict({ req, actor: g.admin, action: 'hosting.domain.dns-record.review', targetType: 'domain-action', targetId: id, metadata: { decision: body.decision } }, tx)))
    }
    if (body?.op === 'queue-nameservers') {
      if (!hasSameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
      if (!(await rateLimitStrict(`domains:queue-nameservers:${g.admin.id}`, 8, 60_000)).ok) return err('کمی بعد دوباره تلاش کنید', 429)
      return privateJson(await queueNameserverOperation(id, g.admin.id))
    }
    if (body?.op === 'complete') {
      const result = await completeDomainRegistration(id, { expiresAt: body.expiresAt || undefined, nameservers: body.nameservers || undefined }, g.admin.id)
      await auditAdmin({ req, actor: g.admin, action: 'hosting.domain.complete', targetType: 'domain', targetId: id })
      return ok(result)
    }
    if (body?.op === 'cancel') {
      const result = await cancelDomainOrder(id, String(body.reason || ''), g.admin.id)
      await auditAdmin({ req, actor: g.admin, action: 'hosting.domain.cancel', targetType: 'domain', targetId: id })
      return ok(result)
    }
    if (body?.op === 'complete-task') {
      if (!hasSameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
      const result = await completeDomainTask(id, g.admin.id, String(body.note || ''), tx =>
        auditAdminStrict({ req, actor: g.admin, action: 'hosting.domain.task', targetType: 'domain-action', targetId: id }, tx))
      return ok(result)
    }
    return err('عملیات نامعتبر است')
  } catch (error) { return refusal(error) }
}

/** GET /api/admin/hosting/tlds */
export async function GET_admin_tlds(req: NextRequest) {
  const g = await adminGuard(req, 'hosting', PERMISSIONS)
  if ('response' in g) return g.response
  return privateJson({ tlds: await adminTlds() })
}

/** POST /api/admin/hosting/tlds { op: save | delete, … } */
export async function POST_admin_tlds(req: NextRequest) {
  const g = await adminGuard(req, 'hosting', PERMISSIONS)
  if ('response' in g) return g.response
  const body = await req.json().catch(() => null)
  try {
    if (body?.op === 'save') {
      const saved = await saveTld(body.tld || {})
      await auditAdmin({ req, actor: g.admin, action: 'hosting.tld.save', targetType: 'domain-tld', targetId: saved.id })
      return ok({ tld: saved })
    }
    if (body?.op === 'delete') {
      const id = Number(body.id) || 0
      if (!await deleteTld(id)) return err('پسوند پیدا نشد', 404)
      await auditAdmin({ req, actor: g.admin, action: 'hosting.tld.delete', targetType: 'domain-tld', targetId: id })
      return ok({ ok: true })
    }
    return err('عملیات نامعتبر است')
  } catch (error) { return refusal(error) }
}
