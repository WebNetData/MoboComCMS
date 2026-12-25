// Use a disposable database. Every provider operation in this fixture is synthetic.
const assert = require('node:assert/strict')
const { randomBytes, randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

const db = new PrismaClient()
const tag = 'cloud-monitor-' + randomUUID()
const base = 'http://localhost:3000'
const state = {
  actor: null, allowed: true, enabled: true, denied: false, calls: 0, unavailable: false, pending: null,
  capacityPercent: { memory: 90, disk: 92 },
}
const serviceIds = [], providerIds = [], operationIds = [], userIds = []
let product
process.env.PANEL_CREDENTIAL_KEY = randomBytes(32).toString('hex')

const load = source({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': {
    isModuleEnabled: async () => state.enabled,
    moduleGuard: async () => state.enabled ? null : new Response(null, { status: 404 }),
  },
  '@/modules/account/server/section-access': { userOpensSection: async () => state.allowed },
  '@/modules/account/server/maintenance-access': { sectionClosedFor: async () => false },
  '@/modules/identity/server/access': { requireUser: async () => state.actor },
  '@/modules/identity/server/authentication-restrictions': { globalAuthenticationDenied: async () => state.denied },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
})
const { binding, encode, transaction } = load('src/modules/hosting/server/cloud-operations/common.ts')
const { memberObservationOperation } = load('src/modules/hosting/server/cloud-operations/observe.ts')
const { resourceHistory, storeResourceSample } = load('src/modules/hosting/server/cloud-operations/resource-samples.ts')
const { resourceMonitoringSettings, sampleHostingResources } = load('src/modules/hosting/server/cloud-operations/resource-monitor.ts')
const { registerHostingDriver } = load('src/modules/hosting/server/drivers/registry.ts')
const { POST_service } = load('src/modules/hosting/server/member-http.ts')

async function serviceFixture(driver, userId) {
  const name = tag + '-' + driver.toLowerCase().replaceAll('_', '-')
  const resourceId = driver === 'CPANEL' ? 'account' : '100'
  const provider = await db.hostingProvider.create({ data: {
    name, driver, family: driver === 'CPANEL' ? 'WEB_PANEL' : 'COMPUTE', url: 'https://synthetic.invalid', secret: 'fixture',
    config: '{"autoOperations":true}',
  } })
  providerIds.push(provider.id)
  const service = await db.hostingService.create({ data: {
    userId, providerId: provider.id, productId: product.id, label: name, externalId: resourceId,
    hostname: name + '.example.invalid', status: 'ACTIVE', cycle: 'MONTH', priceMinor: 100n,
    startedAt: new Date(), nextDueAt: new Date(Date.now() + 30 * 86_400_000),
  } })
  serviceIds.push(service.id)
  const id = randomUUID()
  await db.hostingOperation.create({ data: {
    id, serviceId: service.id, providerId: provider.id, key: id, command: 'CREATE', status: 'DONE',
    snapshot: encode({
      ownerId: userId, binding: binding(provider), connection: { driver, config: {} },
      input: { operationId: id, action: 'CREATE', serviceId: service.id, name: service.hostname, config: {} },
    }),
  } })
  operationIds.push(id)
  registerHostingDriver(driver, () => ({
    id: driver, capabilities: [], testConnection: async () => ({ ok: true }),
    performOperation() { throw Error('Sampling cannot write to a provider') },
    async inspectOperation(input) {
      state.calls++
      assert.equal(input.metricsOnly, !(driver === 'CPANEL' && state.accountOnDemand))
      assert.equal(input.resourceId, resourceId)
      const waiting = state.pending
      if (waiting) {
        waiting.started()
        await waiting.resume
      }
      if (state.unavailable) return { state: 'UNKNOWN', code: 'FIXTURE_UNAVAILABLE' }
      return {
        state: 'DONE', code: 'FIXTURE_SAMPLE',
        reading: {
          status: 'running', metrics: driver === 'PROXMOX' ? { cpuPercent: 93 } : { receivedBytes: 0, ...(driver === 'HETZNER_CLOUD' && state.hetznerCpu !== undefined ? { cpuPercent: state.hetznerCpu } : {}) },
          capacityPercent: state.capacityPercent,
          includedTraffic: state.traffic,
          ...(driver === 'PROXMOX' ? state.network : driver === 'CPANEL' ? state.account : null),
        },
      }
    },
  }))
  return service
}

function set(serviceId, enabled, origin = base, trafficAlertPercent) {
  return POST_service(new NextRequest(base + '/api/hosting/services/' + serviceId, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'resource-monitoring', enabled, trafficAlertPercent }),
  }), { params: Promise.resolve({ id: String(serviceId) }) })
}

async function main() {
  assert.equal(await db.hostingResourceMonitor.count(), 0, 'Use a disposable database without resource monitors')
  const retryKey = tag + '-serialization'
  let attempts = 0
  try {
    await transaction(async tx => {
      attempts++
      await tx.setting.create({ data: { key: retryKey, value: String(attempts) } })
      if (attempts === 1) await tx.$executeRaw`DO $$ BEGIN RAISE EXCEPTION 'fixture retry' USING ERRCODE = '40001'; END $$`
    })
    assert.equal(attempts, 2)
    assert.equal((await db.setting.findUniqueOrThrow({ where: { key: retryKey } })).value, '2')
  } finally {
    await db.setting.deleteMany({ where: { key: retryKey } })
  }
  const owner = await db.user.create({ data: { email: tag + '@example.invalid', passwordHash: 'fixture' } })
  userIds.push(owner.id)
  const other = await db.user.create({ data: { email: tag + '-other@example.invalid', passwordHash: 'fixture' } })
  userIds.push(other.id)
  product = await db.hostingProduct.create({ data: { slug: tag, name: tag, kind: 'CLOUD_SERVER' } })
  const proxmox = await serviceFixture('PROXMOX', owner.id)
  const hetzner = await serviceFixture('HETZNER_CLOUD', owner.id)
  const notices = (metric = 'cpu') => db.userNotification.count({
    where: { userId: owner.id, dedupeKey: { startsWith: 'hosting:resource-' + metric + ':' } },
  })
  const settings = async service => resourceMonitoringSettings(service.id, await memberObservationOperation(owner.id, service.id))
  const schedule = () => db.hostingResourceMonitor.findUniqueOrThrow({ where: { serviceId: proxmox.id } })
  const due = async data => db.hostingResourceMonitor.update({
    where: { serviceId: proxmox.id }, data: { nextSampleAt: new Date(0), ...data },
  })
  assert.deepEqual(await settings(proxmox), { enabled: false, cpuAlerts: true })
  assert.deepEqual(await settings(hetzner), { enabled: false, cpuAlerts: true, cpuOnlyAlerts: true, trafficAlertPercent: null })
  assert.equal((await set(proxmox.id, true)).status, 401)
  state.actor = other
  assert.equal((await set(proxmox.id, true)).status, 404)
  assert.equal((await set(proxmox.id, false)).status, 404)
  state.actor = owner
  assert.equal((await set(proxmox.id, true, 'https://outside.invalid')).status, 403)
  assert.equal((await set(proxmox.id, 'true')).status, 400)
  assert.equal(await db.hostingResourceMonitor.count(), 0)
  assert.equal(state.calls, 0)
  const enabled = await set(proxmox.id, true)
  assert.equal(enabled.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await enabled.json(), { enabled: true })
  const first = await schedule()
  assert.equal((await set(proxmox.id, true)).status, 200)
  assert.deepEqual(await schedule(), first)
  assert.equal((await set(hetzner.id, true)).status, 200)
  state.enabled = false
  assert.deepEqual(await sampleHostingResources(), { saved: 0, skipped: 0, failed: 0, unavailable: 0 })
  assert.equal(state.calls, 0)
  state.enabled = true
  const slot = new Date()
  const runs = await Promise.all(Array.from({ length: 3 }, () => sampleHostingResources(slot)))
  assert.equal(runs.reduce((sum, next) => sum + next.saved, 0), 2)
  assert.equal(state.calls, 2)
  assert.equal(await notices(), 0)
  assert.equal(await notices('memory'), 0)
  assert.equal(await notices('disk'), 0)
  const history = async service => resourceHistory(service.id, await memberObservationOperation(owner.id, service.id))
  assert.equal((await history(hetzner)).trafficPeriod, 'billing')
  assert.deepEqual((await history(hetzner)).samples.map(row => row.metrics), [{ receivedBytes: 0 }])
  assert.deepEqual((await history(proxmox)).samples.map(row => row.metrics), [{ cpuPercent: 93 }])

  const earlier = () => new Date(Date.now() - 16 * 60_000)
  const trafficDue = (data = {}) => db.hostingResourceMonitor.update({
    where: { serviceId: hetzner.id }, data: { nextSampleAt: new Date(0), ...data },
  })
  const trafficMonitor = () => db.hostingResourceMonitor.findUniqueOrThrow({ where: { serviceId: hetzner.id } })
  assert.equal((await set(hetzner.id, true, base, 101)).status, 422)
  assert.equal((await set(hetzner.id, true, base, '75')).status, 422)
  assert.equal((await set(proxmox.id, true, base, 75)).status, 404)
  state.actor = other
  assert.equal((await set(hetzner.id, true, base, 75)).status, 404)
  state.actor = owner
  assert.equal((await set(hetzner.id, true, base, 75)).status, 200)
  assert.equal((await set(hetzner.id, true)).status, 200)
  assert.equal((await settings(hetzner)).trafficAlertPercent, 75)
  state.traffic = { sentBytes: 7499, includedBytes: 10_000 }
  await trafficDue({ lastHighTrafficAt: earlier() })
  await sampleHostingResources()
  assert.equal((await trafficMonitor()).lastHighTrafficAt, null)
  assert.equal(await notices('traffic'), 0)
  state.traffic = { sentBytes: 7500, includedBytes: 10_000 }
  await trafficDue()
  await sampleHostingResources()
  assert.ok((await trafficMonitor()).lastHighTrafficAt)
  assert.equal(await notices('traffic'), 0)
  const recent = earlier()
  if (recent.toISOString().slice(0, 7) === new Date().toISOString().slice(0, 7)) {
    for (let i = 0; i < 2; i++) {
      await trafficDue({ lastHighTrafficAt: recent })
      await Promise.all([sampleHostingResources(), sampleHostingResources()])
    }
    assert.equal(await notices('traffic'), 1)
    const trafficNotice = await db.userNotification.findFirstOrThrow({ where: { userId: owner.id, dedupeKey: { startsWith: 'hosting:resource-traffic:' } } })
    assert.equal(trafficNotice.href, '/cloud/dashboard/services/' + hetzner.id)
    assert.equal(trafficNotice.deliveryChannels, '-')
  }
  assert.equal(await set(hetzner.id, false, base, 75).then(res => res.status), 422)
  await trafficDue()
  let trafficStarted, trafficResume
  const trafficWaiting = new Promise(resolve => { trafficStarted = resolve })
  state.pending = { started: trafficStarted, resume: new Promise(resolve => { trafficResume = resolve }) }
  const staleTraffic = sampleHostingResources()
  try {
    await Promise.race([trafficWaiting, staleTraffic.then(() => { throw Error('Missing held traffic check') })])
    assert.equal((await set(hetzner.id, true, base, null)).status, 200)
    assert.equal((await set(hetzner.id, true, base, 75)).status, 200)
  } finally {
    trafficResume()
    state.pending = null
    await staleTraffic
  }
  assert.equal((await trafficMonitor()).lastHighTrafficAt, null)
  state.traffic = { sentBytes: 75_000, includedBytes: 0 }
  await trafficDue({ lastHighTrafficAt: earlier() })
  await sampleHostingResources()
  assert.equal((await trafficMonitor()).lastHighTrafficAt, null)
  assert.equal((await set(hetzner.id, true, base, null)).status, 200)
  assert.equal((await settings(hetzner)).trafficAlertPercent, null)
  await due({ lastHighCpuAt: earlier(), lastHighMemoryAt: earlier(), lastHighDiskAt: earlier() })
  state.unavailable = true
  assert.equal((await sampleHostingResources()).unavailable, 1)
  assert.equal((await schedule()).lastHighCpuAt, null)
  assert.equal((await schedule()).lastHighMemoryAt, null)
  assert.equal((await schedule()).lastHighDiskAt, null)
  assert.equal(await notices(), 0)
  state.unavailable = false
  await due({ lastHighCpuAt: earlier() })
  await sampleHostingResources()
  await due({ lastHighCpuAt: earlier() })
  await sampleHostingResources()
  assert.equal(await notices(), 1)
  const notice = await db.userNotification.findFirstOrThrow({ where: { userId: owner.id, dedupeKey: { startsWith: 'hosting:resource-cpu:' } } })
  assert.equal(notice.href, '/cloud/dashboard/services/' + proxmox.id)
  assert.equal(notice.deliveryChannels, '-')
  assert.equal(await db.backgroundJob.count({ where: { dedupeKey: { startsWith: 'notification:' + notice.id + ':' } } }), 0)

  state.capacityPercent = { memory: 90, disk: 89.99 }
  await due({ lastHighMemoryAt: earlier(), lastHighDiskAt: earlier() })
  await db.hostingResourceMonitor.update({
    where: { serviceId: hetzner.id }, data: { nextSampleAt: new Date(0), lastHighMemoryAt: earlier(), lastHighDiskAt: earlier() },
  })
  await sampleHostingResources()
  assert.equal((await schedule()).lastHighDiskAt, null)
  assert.equal((await db.hostingResourceMonitor.findUniqueOrThrow({ where: { serviceId: hetzner.id } })).lastHighMemoryAt, null)
  assert.equal(await notices('memory'), 1)
  assert.equal(await notices('disk'), 0)
  state.capacityPercent = { disk: 91 }
  await due({ lastHighMemoryAt: earlier(), lastHighDiskAt: earlier() })
  await sampleHostingResources()
  assert.equal((await schedule()).lastHighMemoryAt, null)
  assert.equal(await notices('memory'), 1)
  assert.equal(await notices('disk'), 1)
  await due({ lastHighDiskAt: earlier() })
  await sampleHostingResources()
  assert.equal(await notices('disk'), 1)

  await due()
  state.denied = true
  const previousCalls = state.calls
  await sampleHostingResources()
  assert.equal(state.calls, previousCalls)
  state.denied = false
  await due()
  let start, release
  const started = new Promise(resolve => { start = resolve })
  state.pending = { started: start, resume: new Promise(resolve => { release = resolve }) }
  const running = sampleHostingResources()
  try {
    await Promise.race([
      started,
      running.then(() => { throw Error('The held fixture never started') }),
    ])
    assert.deepEqual(await (await set(proxmox.id, false)).json(), { enabled: false })
    assert.deepEqual(await (await set(proxmox.id, true)).json(), { enabled: true })
  } finally {
    release()
    state.pending = null
    await running
  }
  assert.equal((await schedule()).lastHighCpuAt, null, 'An old claim cannot write to reenabled monitoring')
  assert.equal((await schedule()).lastHighMemoryAt, null)
  assert.equal((await schedule()).lastHighDiskAt, null)
  assert.equal(await notices(), 1)

  await db.hostingProduct.update({ where: { id: product.id }, data: { bandwidthMbps: 100 } })
  assert.deepEqual(await settings(proxmox), {
    enabled: true, cpuAlerts: true, trafficAlertPercent: null, trafficAlertPortMbps: 100,
  })
  state.actor = other
  assert.equal((await set(proxmox.id, true, base, 90)).status, 404)
  state.actor = owner
  assert.equal((await set(proxmox.id, true, base, 90)).status, 200)
  assert.equal((await settings(proxmox)).trafficAlertPercent, 90)
  await db.hostingResourceSample.deleteMany({ where: { serviceId: proxmox.id } })
  const intervalMs = 15 * 60_000
  const exactDelta = 10_125_000_000 // 90 Mbps over 900 seconds.
  const networkStep = async (uptimeSeconds, sentBytes, manualFirst = false) => {
    const samples = await db.hostingResourceSample.findMany({
      where: { serviceId: proxmox.id }, orderBy: { bucketAt: 'asc' },
    })
    for (const { serviceId, scope, observedAt, bucketAt } of samples) {
      await db.hostingResourceSample.update({
        where: { serviceId_scope_bucketAt: { serviceId, scope, bucketAt } },
        data: { observedAt: new Date(+observedAt - intervalMs), bucketAt: new Date(+bucketAt - intervalMs) },
      })
    }
    const { lastHighTrafficAt } = await schedule()
    await due({ lastHighTrafficAt: lastHighTrafficAt && new Date(+lastHighTrafficAt - intervalMs) })
    state.network = { uptimeSeconds, metrics: { sentBytes, receivedBytes: Math.floor(sentBytes / 2) } }
    if (manualFirst) {
      const { scope } = await schedule()
      assert.equal(await storeResourceSample(proxmox.id, scope, new Date(), { sentBytes: 1 }), 1)
    }
    assert.equal((await sampleHostingResources()).saved, 1)
    const { samples: historySamples } = await history(proxmox)
    return historySamples.at(-1).metrics
  }
  assert.deepEqual(await networkStep(900, 1), { receivedBytes: 0, sentBytes: 1 })
  const almost = exactDelta
  const low = await networkStep(1800, almost)
  assert.equal(low.sentMbps, 90)
  assert.equal(low.receivedMbps, 45)
  assert.equal(low.proxmoxNetwork, undefined)
  assert.equal((await schedule()).lastHighTrafficAt, null)
  await networkStep(2700, almost + exactDelta)
  assert.ok((await schedule()).lastHighTrafficAt)
  assert.equal(await notices('bandwidth'), 0)
  assert.equal((await networkStep(3600, almost + 2 * exactDelta, true)).sentMbps, 90)
  assert.equal(await notices('bandwidth'), 1)
  const bandwidthNotice = await db.userNotification.findFirstOrThrow({
    where: { userId: owner.id, dedupeKey: { startsWith: 'hosting:resource-bandwidth:' } },
  })
  assert.equal(bandwidthNotice.href, '/cloud/dashboard/services/' + proxmox.id)
  assert.equal(bandwidthNotice.deliveryChannels, '-')
  await networkStep(4500, almost + 3 * exactDelta)
  assert.equal(await notices('bandwidth'), 1)
  assert.equal((await networkStep(300, almost + 4 * exactDelta)).sentMbps, undefined)
  assert.equal((await schedule()).lastHighTrafficAt, null)
  assert.equal((await networkStep(1200, almost + 5 * exactDelta)).sentMbps, 90)
  assert.equal(await notices('bandwidth'), 1)
  assert.equal((await set(proxmox.id, true, base, null)).status, 200)
  await networkStep(2100, almost + 6 * exactDelta)
  assert.equal((await schedule()).lastHighTrafficAt, null)

  const stored = await db.hostingResourceSample.count({ where: { serviceId: proxmox.id } })
  await db.hostingService.update({ where: { id: proxmox.id }, data: { externalId: 'replacement' } })
  await due()
  const beforeReplacement = state.calls
  await sampleHostingResources()
  assert.equal(state.calls, beforeReplacement)
  assert.equal(await db.hostingResourceMonitor.count({ where: { serviceId: proxmox.id } }), 0)
  assert.deepEqual((await history(proxmox)).samples, [])
  assert.equal(await db.hostingResourceSample.count({ where: { serviceId: proxmox.id } }), stored, 'Rebinding retains prior stored samples')

  const cpanel = await serviceFixture('CPANEL', owner.id)
  const accountWhere = { serviceId: cpanel.id }
  const accountCheck = async data => {
    await db.hostingResourceMonitor.update({ where: accountWhere, data: { nextSampleAt: new Date(0), ...data } })
    await sampleHostingResources()
    return db.hostingResourceMonitor.findUniqueOrThrow({ where: accountWhere })
  }
  const accountNotices = key => db.userNotification.count({
    where: { userId: owner.id, dedupeKey: { startsWith: 'hosting:resource-' + key + ':' + cpanel.id + ':' } },
  })
  assert.deepEqual(await settings(cpanel), { enabled: false, cpuAlerts: false, trafficAlertPercent: null, accountQuotaAlerts: true })
  assert.equal((await set(cpanel.id, true, base, 75)).status, 200)
  assert.equal((await settings(cpanel)).trafficAlertPercent, 75)
  const month = new Date().toISOString().slice(0, 7)
  state.account = {
    status: 'active', metrics: { diskMegabytes: 90 }, capacityPercent: { disk: 90, memory: 95 },
    accountTraffic: { period: month, usedBytes: 7499, limitBytes: 10_000 },
  }
  const lowAccount = await accountCheck({ lastHighTrafficAt: earlier() })
  assert.equal(lowAccount.lastHighTrafficAt, null)
  assert.equal(lowAccount.lastHighMemoryAt, null)
  assert.ok(lowAccount.lastHighDiskAt)
  assert.deepEqual((await history(cpanel)).samples[0].metrics, { diskMegabytes: 90, accountTrafficBytes: 7499 })
  assert.equal(await accountNotices('traffic'), 0)
  assert.equal(await accountNotices('disk'), 0)
  state.account.accountTraffic.usedBytes = 7500
  assert.ok((await accountCheck()).lastHighTrafficAt)
  assert.equal(await accountNotices('traffic'), 0)
  const prior = earlier()
  for (let attempt = 0; attempt < 2; attempt++)
    await accountCheck({ lastHighTrafficAt: prior, lastHighDiskAt: prior })
  assert.equal(await accountNotices('traffic'), Number(prior.toISOString().startsWith(month)))
  assert.equal(await accountNotices('disk'), 1)
  state.account.accountTraffic.limitBytes = undefined
  assert.equal((await accountCheck({ lastHighTrafficAt: prior })).lastHighTrafficAt, null)
  assert.equal(await accountNotices('traffic'), Number(prior.toISOString().startsWith(month)))
  state.account.accountTraffic.limitBytes = 10_000
  state.accountOnDemand = true
  const observed = await POST_service(new NextRequest(base + '/api/hosting/services/' + cpanel.id, {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: '{"action":"observe"}',
  }), { params: Promise.resolve({ id: String(cpanel.id) }) })
  assert.equal(observed.status, 200)
  const body = await observed.json()
  assert.deepEqual(body.metrics, { diskMegabytes: 90, accountTrafficBytes: 7500 })
  assert.equal(body.accountTrafficLimitBytes, 10_000)
  assert.equal(body.monitoring.trafficPeriod, 'calendar')
  state.accountOnDemand = false
  const hetznerCpuNotices = () => db.userNotification.count({ where: { userId: owner.id, dedupeKey: { startsWith: `hosting:resource-cpu:${hetzner.id}:` } } })
  await db.hostingResourceSample.deleteMany({ where: { serviceId: hetzner.id } })
  state.hetznerCpu = 89.96
  await trafficDue({ lastHighCpuAt: earlier() })
  await sampleHostingResources()
  assert.equal((await trafficMonitor()).lastHighCpuAt, null, 'Rounding the chart must not make a reading reach the alert threshold')
  assert.equal(await hetznerCpuNotices(), 0)
  assert.deepEqual((await history(hetzner)).samples.map(row => row.metrics), [{ receivedBytes: 0, cpuPercent: 90 }])
  await db.hostingResourceSample.deleteMany({ where: { serviceId: hetzner.id } })
  state.hetznerCpu = 90
  await trafficDue({ lastHighCpuAt: null })
  await sampleHostingResources()
  assert.equal(await hetznerCpuNotices(), 0)
  assert.deepEqual((await history(hetzner)).samples.map(row => row.metrics), [{ receivedBytes: 0, cpuPercent: 90 }])
  for (let index = 0; index < 2; index++) {
    await trafficDue({ lastHighCpuAt: earlier() })
    await Promise.all([sampleHostingResources(), sampleHostingResources()])
  }
  assert.equal(await hetznerCpuNotices(), 1)
  state.hetznerCpu = undefined
  await trafficDue({ lastHighCpuAt: earlier() })
  await sampleHostingResources()
  assert.equal((await trafficMonitor()).lastHighCpuAt, null)
  assert.equal(await hetznerCpuNotices(), 1)
  console.log('Cloud resource monitor: opt-in, Hetzner CPU and quota, Proxmox rate and restart, cPanel quotas, and inbox deduplication passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.userNotification.deleteMany({ where: { userId: { in: userIds } } })
    await db.hostingOperation.deleteMany({ where: { id: { in: operationIds } } })
    await db.hostingService.deleteMany({ where: { id: { in: serviceIds } } })
    if (product) await db.hostingProduct.delete({ where: { id: product.id } })
    await db.hostingProvider.deleteMany({ where: { id: { in: providerIds } } })
    await db.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await db.$disconnect()
  }
})
