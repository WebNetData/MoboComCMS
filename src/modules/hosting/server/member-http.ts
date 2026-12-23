import type { NextRequest } from 'next/server'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { processFulfillmentJob } from '@/modules/fulfillment/server/jobs'
import { err, ok } from '@/platform/http/response'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { moduleGuard } from '@/extensions/server/modules'
import { requireUser } from '@/modules/identity/server/access'
import { HostingRefusal, memberHostingService, memberHostingServices, revealServicePassword } from '@/modules/hosting/server/services'
import { setServiceAutoRenew } from '@/modules/hosting/server/renewal'
import { currentRenewalWalletFailures, findCurrentRenewalInvoices, failedPaidRenewalJob } from '@/modules/hosting/server/renewal-workspace'
import { createHourlyService, hourlyUsage, terminateHourlyByCustomer } from '@/modules/hosting/server/metering'
import { HostingError } from '@/modules/hosting/domain/catalog'
import { customerPowerOperation } from '@/modules/hosting/server/cloud-operations/commands'
import { memberObservationOperation, observeResource } from '@/modules/hosting/server/cloud-operations/observe'
import { resourceHistory, storeResourceSample } from '@/modules/hosting/server/cloud-operations/resource-samples'
import { resourceMonitoringSettings, setResourceMonitoring } from '@/modules/hosting/server/cloud-operations/resource-monitor'
import { validTrafficAlertPercent } from '@/modules/hosting/domain/resource-usage'
import { memberAddons, upgradeHourlyService } from '@/modules/hosting/server/addons'
import { memberOperationHistory, memberServiceHistory, readOperationHistoryTarget, readServiceHistoryCursor } from '@/modules/hosting/server/service-history'

const privateJson = (body: unknown) => { const response = ok(body); response.headers.set('cache-control', 'private, no-store'); return response }

/** GET /api/hosting/services — the signed-in member's own services. */
export async function GET_services(req: NextRequest) {
  const off = await moduleGuard('hosting')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401)
  return privateJson({ services: await memberHostingServices(user.id) })
}

const serviceId = async (params: Promise<{ id: string }>) => { const id = Number((await params).id); return Number.isSafeInteger(id) && id > 0 ? id : 0 }

/** GET /api/hosting/services/:id — one of the member's own services; another member's answers 404. */
export async function GET_service(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const off = await moduleGuard('hosting')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401)
  const id = await serviceId(params)
  if (req.nextUrl.searchParams.get('view') === 'operation-history') {
    const target = readOperationHistoryTarget(req.nextUrl.searchParams)
    if (!target) return err('درخواست تاریخچه معتبر نیست', 400)
    const history = id ? await memberOperationHistory(user.id, 'service', id, target.operation, target.before) : null
    return history ? privateJson(history) : err('عملیات پیدا نشد', 404)
  }
  if (req.nextUrl.searchParams.get('view') === 'history') {
    const cursor = readServiceHistoryCursor(req.nextUrl.searchParams.get('cursor'))
    if (cursor === undefined) return err('نشانگر تاریخچه معتبر نیست', 400)
    const history = id ? await memberServiceHistory(user.id, id, cursor) : null
    return history ? privateJson(history) : err('سرویس پیدا نشد', 404)
  }
  const service = id ? await memberHostingService(user.id, id) : null
  if (!service) return err('سرویس پیدا نشد', 404)
  const term = service.cycle !== 'HOURLY' && ['ACTIVE', 'SUSPENDED'].includes(service.status) ? [service] : []
  const [usage, addons, invoices, failures, observation] = await Promise.all([
    service.cycle === 'HOURLY' ? hourlyUsage(user.id, id) : null,
    memberAddons(user.id, id),
    findCurrentRenewalInvoices(user.id, term, new Date()),
    currentRenewalWalletFailures(user.id, term),
    service.providerId && service.externalId ? memberObservationOperation(user.id, id).catch(() => null) : null,
  ])
  const renewalInvoice = invoices.get(service.id) ?? null
  const walletFailure = failures.get(service.id) ?? null
  const renewalDelivery = await failedPaidRenewalJob(user.id, renewalInvoice) ? 'failed' : null
  const [monitoring, automaticMonitoring] = observation ? await Promise.all([
    resourceHistory(id, observation).catch(() => null), resourceMonitoringSettings(id, observation).catch(() => null),
  ]) : [null, null]
  return privateJson({ service: { ...service, canObserve: !!observation, renewalInvoice, renewalWalletFailedAt: walletFailure?.at ?? null, walletFailure, renewalDelivery }, usage, addons, monitoring, automaticMonitoring })
}

/** POST /api/hosting/services/:id { action: 'reveal' } — the login password, to its owner, a few times a minute;
 *  { action: 'auto-renew', on } — renewal from the wallet on or off. */
export async function POST_service(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const off = await moduleGuard('hosting')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401)
  const id = await serviceId(params)
  if (!id) return err('سرویس پیدا نشد', 404)
  const body = await req.json().catch(() => null)
  if (body?.action === 'resource-monitoring') {
    const origin = req.headers.get('origin')
    if (!origin || !originIsThisSite(origin, req.headers.get('host') ?? req.nextUrl.host)) return err('مبدأ درخواست معتبر نیست', 403)
    if (typeof body.enabled !== 'boolean') return err('انتخاب وضعیت پایش معتبر نیست', 400)
    if (!(await rateLimitStrict(`hosting:resource-monitoring:${user.id}`, 8, 60_000)).ok) return err('کمی بعد دوباره تلاش کنید', 429)
    const trafficAlertPercent: unknown = body.trafficAlertPercent
    if (trafficAlertPercent !== undefined && trafficAlertPercent !== null && !validTrafficAlertPercent(trafficAlertPercent))
      return err('حد هشدار ترافیک باید عددی بین ۱ و ۱۰۰ باشد', 422)
    if (!body.enabled && typeof trafficAlertPercent === 'number') return err('برای هشدار، پایش دوره‌ای را فعال کنید', 422)
    const enabled = await setResourceMonitoring(user.id, id, body.enabled, trafficAlertPercent)
    return enabled === null ? err('پایش دوره‌ای برای این سرویس در دسترس نیست', 404) : privateJson({ enabled })
  }
  if (body?.action === 'observe') {
    const origin = req.headers.get('origin')
    if (!origin || !originIsThisSite(origin, req.nextUrl.host)) return err('مبدأ درخواست معتبر نیست', 403)
    if (!(await rateLimitStrict(`hosting:observe:${user.id}`, 4, 60_000)).ok) return err('کمی بعد دوباره تلاش کنید', 429)
    try {
      const observation = await memberObservationOperation(user.id, id)
      if (!observation) return err('پایش برای این سرویس در دسترس نیست', 404)
      const { reading, metrics, observedAt, includedTraffic, accountTraffic } = await observeResource(observation.id, observation.version, { userId: user.id, serviceId: id, scope: observation.scope })
      const current = await memberObservationOperation(user.id, id)
      if (!current || current.scope !== observation.scope || current.version !== observation.version) return err('پایش برای این سرویس در دسترس نیست', 404)
      const monitoring = await storeResourceSample(id, current.scope, new Date(observedAt), metrics)
        .then(() => resourceHistory(id, current)).catch(() => null)
      const { status, cpu, memoryMB, uptimeSeconds, diskUsed, diskLimit, snapshots, automaticBackup } = reading
      return privateJson({
        observedAt, reading: { status, cpu, memoryMB, uptimeSeconds, diskUsed, diskLimit, snapshots, automaticBackup },
        metrics, monitoring, includedTraffic, accountTrafficLimitBytes: accountTraffic?.limitBytes,
      })
    } catch {
      return err('وضعیت سرویس از ارائه‌دهنده دریافت نشد', 503)
    }
  }
  if (body?.action === 'retry-renewal') {
    const origin = req.headers.get('origin')
    if (!origin || !originIsThisSite(origin, req.nextUrl.host)) return err('مبدأ درخواست معتبر نیست', 403)
    if (!(await rateLimitStrict(`hosting:renewal-retry:${user.id}`, 4, 60_000)).ok) return err('کمی بعد دوباره تلاش کنید', 429)
    const service = await memberHostingService(user.id, id)
    if (!service) return err('سرویس پیدا نشد', 404)
    if (service.cycle === 'HOURLY' || !['ACTIVE', 'SUSPENDED'].includes(service.status)) return err('این سرویس قابل تمدید نیست', 409)
    const invoices = await findCurrentRenewalInvoices(user.id, [service], new Date())
    const job = await failedPaidRenewalJob(user.id, invoices.get(id) ?? null)
    if (!job) return err('وضعیت تمدید تغییر کرده است. اطلاعات سرویس را تازه کنید.', 409)
    if (job.availableAt > new Date()) return err('تلاش بعدی برای همین فاکتور زمان‌بندی شده است. کمی بعد دوباره بررسی کنید.', 409)
    const result = await processFulfillmentJob(job.id)
    return result.ok ? privateJson({ accepted: true }) : err('اعمال تمدید دوباره ناموفق بود. پرداخت قبلی ثبت است و دوباره بررسی می‌شود.', 409)
  }
  if (body?.action === 'auto-renew') {
    try { return privateJson(await setServiceAutoRenew(user.id, id, body.on === true)) }
    catch (error) { if (error instanceof HostingRefusal) return err(error.message, error.status); throw error }
  }
  if (body?.action === 'upgrade-hourly') {
    try { return privateJson(await upgradeHourlyService(user.id, id, Number(body.productId) || 0)) }
    catch (error) { if (error instanceof HostingRefusal) return err(error.message, error.status); throw error }
  }
  if (body?.action === 'terminate') {
    if (!(await rateLimitStrict(`hosting:terminate:${user.id}`, 5, 60_000)).ok) return err('چند لحظه بعد دوباره امتحان کنید', 429)
    try { return privateJson(await terminateHourlyByCustomer(user.id, id, body.confirm)) }
    catch (error) { if (error instanceof HostingRefusal) return err(error.message, error.status); if(error instanceof HostingError)return err(error.message,409);throw error }
  }
  if(body?.action==='power'){
    if(!(await rateLimitStrict('hosting:power:'+user.id,10,60000)).ok)return err('کمی بعد تلاش کنید',429)
    try{return privateJson(await customerPowerOperation(user.id,id,String(body.command),String(body.requestKey)))}catch(error){if(error instanceof HostingError)return err(error.message,409);throw error}
  }
  if (body?.action !== 'reveal') return err('عملیات نامعتبر است')
  if (!(await rateLimitStrict(`hosting:reveal:${user.id}`, 6, 60_000)).ok) return err('چند لحظه بعد دوباره امتحان کنید', 429)
  try {
    return privateJson({ password: await revealServicePassword(user.id, id) })
  } catch (error) {
    if (error instanceof HostingRefusal) return err(error.message, error.status)
    throw error
  }
}

/** POST /api/hosting/hourly { productId, hostingName } with Idempotency-Key — buy an hourly service, paid per hour. */
export async function POST_hourly(req: NextRequest) {
  const off = await moduleGuard('hosting')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401, { code: 'NEED_LOGIN' })
  if (!(await rateLimitStrict(`hosting:hourly:${user.id}`, 10, 60_000)).ok) return err('چند لحظه بعد دوباره امتحان کنید', 429)
  const body = await req.json().catch(() => null)
  const productId = Number(body?.productId)
  if (!Number.isSafeInteger(productId) || productId <= 0) return err('پلن را انتخاب کنید')
  try {
    const result = await createHourlyService({ userId: user.id, productId, hostname: typeof body?.hostingName === 'string' ? body.hostingName.slice(0, 260) : '', requestKey: String(req.headers.get('idempotency-key') || '').trim() })
    return privateJson(result)
  } catch (error) {
    if (error instanceof HostingRefusal) return err(error.message, error.status, { code: error.code })
    if (error instanceof HostingError) return err(error.message, 400, { code: 'HOSTING' })
    throw error
  }
}
