// Owned PostgreSQL; production operation/queue/audit/settlement owners, synthetic external drivers.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),{PrismaClient}=require('@prisma/client'),source=require('./connected-source-loader.cjs')
const db=new PrismaClient(),prefix='cloudop-'+Date.now(),ids={users:[],providers:[],products:[],domains:[],tlds:[],orders:[]},state={enabled:true,allowed:true,denied:false,staff:true,writes:0,reads:0,result:null,hold:null}
process.env.PANEL_CREDENTIAL_KEY=crypto.randomBytes(32).toString('hex')
const mocks={'@/platform/database/prisma':{db},'@/modules/billing/server/billing':{voidOpenInvoice:async()=>{throw Error('Unexpected invoice void')}},'@/extensions/server/modules':{isModuleEnabled:async()=>state.enabled},'@/modules/account/server/section-access':{userOpensSection:async()=>state.allowed},'@/modules/identity/server/authentication-restrictions':{globalAuthenticationDenied:async()=>state.denied},'@/modules/identity/server/access':{resolveCurrentUser:async()=>({id:1}),currentAdminHasPermission:()=>state.staff}}
const nativeRead=fs.readFileSync;if(process.env.HOSTING_CLOUD_FAULT==='repeat')fs.readFileSync=function(file,...args){const value=nativeRead.call(fs,file,...args);return typeof value==='string'&&String(file).replaceAll('\\','/').endsWith('cloud-operations/runner.ts')?value.replace("attempt.mode === 'write'",'true'):value}
const load=source(mocks),owner=load('src/modules/hosting/server/cloud-operations.ts'),common=load('src/modules/hosting/server/cloud-operations/common.ts'),registry=load('src/modules/hosting/server/drivers/registry.ts'),credentials=load('src/modules/providers/server/panel-credentials.ts');fs.readFileSync=nativeRead
function register(driver){registry.registerHostingDriver(driver,c=>({id:driver,staffCapabilities:['snapshots','resize','backups','rebuild'],capabilities:['create','start','stop','shutdown','reboot','delete','register','renew'],testConnection:async()=>({ok:true}),performOperation:async input=>{state.writes++;state.onDispatch?.();if(state.hold)await state.hold;return state.result||{state:'UNKNOWN',code:'SYNTHETIC_LOST_RESPONSE'}},inspectOperation:async input=>{state.reads++;return state.result||{state:'UNKNOWN',code:'SYNTHETIC_PENDING'}}}))}
const get=id=>db.hostingOperation.findUniqueOrThrow({where:{id}})

async function assertOperationHistory(userId, resource, resourceId, operationId, command, status, requiredStages) {
 const history = load('src/modules/hosting/server/service-history.ts')
 const read = resource === 'service' ? history.memberServiceHistory : history.memberDomainHistory
 const page = await read(userId, resourceId, null)
 const records = page.rows.filter(row => row.source === 'provider' && row.id === operationId)
 assert.equal(records.length, 1, command + ' must have exactly one provider history entry')
 assert.equal(records[0].kind, command)
 assert.equal(records[0].status, status)
 if (status === 'DONE' && command !== 'SET_NAMESERVERS') {
  const ledger = resource === 'service' ? db.hostingAction : db.domainAction
  const stored = await ledger.findUniqueOrThrow({ where: { idempotencyKey: 'cloud-result:' + operationId } })
  assert.ok(!page.rows.some(row => row.source === 'record' && row.id === String(stored.id)),
   command + ' must not repeat the provider completion in member history')
 }
 const { verificationStartedAt, ...record } = records[0]
 assert.deepEqual(Object.keys(record).sort(), ['createdAt', 'id', 'kind', 'source', 'status', 'updatedAt'])
 assert.ok(verificationStartedAt === undefined || Number.isFinite(Date.parse(verificationStartedAt)))
 const timeline = await history.memberOperationHistory(userId, resource, resourceId, operationId, null)
 const names = timeline.rows.map(row => row.stage)
 for (const stage of requiredStages) assert.ok(names.includes(`hosting.operation.${stage}`), command + ': ' + stage)
 assert.ok(timeline.rows.every(row => Object.keys(row).sort().join(',') === 'at,id,stage'))
 assert.equal(await history.memberOperationHistory(999999, resource, resourceId, operationId, null), null)
}

async function memberObservation(user, service, operation) {
 const fakeUser = { current: null }
 mocks['@/extensions/server/modules'].moduleGuard = async () => state.enabled ? null : new Response(null, { status: 404 })
 mocks['@/modules/identity/server/access'].requireUser = async () => fakeUser.current
 const { NextRequest } = require('next/server')
 const { POST_service, GET_service } = load('src/modules/hosting/server/member-http.ts')
 const checks = load('src/modules/hosting/server/cloud-operations/observe.ts')
 const request = (origin = 'http://localhost:3000', id = service.id) => POST_service(new NextRequest(`http://localhost:3000/api/hosting/services/${id}`, {
  method: 'POST', headers: { origin, 'content-type': 'application/json' },
  body: JSON.stringify({ action: 'observe', operationId: 'forged-operation', userId: user.id }),
 }), { params: Promise.resolve({ id: String(id) }) })
 const previousWrites = state.writes, previousReads = state.reads
 assert.equal((await request()).status, 401)
 fakeUser.current = { id: 999999 }
 assert.equal((await request()).status, 404)
 assert.equal(await checks.memberObservationOperation(fakeUser.current.id, service.id), null)
 fakeUser.current = { id: user.id }
 assert.equal((await request('https://example.invalid')).status, 403)
 assert.equal((await request('http://localhost:3000', 999999)).status, 404)
 state.allowed = false
 assert.equal((await request()).status, 404)
 state.allowed = true
 assert.equal((await checks.memberObservationOperation(user.id, service.id)).id, operation.id)
 assert.equal(state.reads, previousReads)
 const previousResult = state.result
 state.result = { state: 'DONE', code: 'SYNTHETIC_OBSERVED', reading: {
  status: 'running', uptimeSeconds: 300, automaticBackup: false, plan: 'hidden-plan', diskUsed: '<unknown>', secret: 'synthetic-marker',
  metrics: { cpuPercent: 27.34, memoryBytes: 1024, diskBytes: -10, receivedBytes: 0, sentBytes: Number.MAX_SAFE_INTEGER + 1 },
 } }
 const observed = await request()
 assert.equal(observed.status, 200)
 assert.equal(observed.headers.get('cache-control'), 'private, no-store')
 const result = await observed.json()
 assert.deepEqual(result.reading, { status: 'running', uptimeSeconds: 300, automaticBackup: false })
 assert.deepEqual(result.metrics, { cpuPercent: 27.3, memoryBytes: 1024, receivedBytes: 0 })
 assert.deepEqual(result.monitoring.samples, [{ observedAt: result.observedAt, metrics: result.metrics }])
 assert.doesNotMatch(JSON.stringify(result), /hidden-plan|synthetic-marker|forged-operation/)
 assert.ok(Number.isFinite(Date.parse(result.observedAt)))
 state.result = { state: 'UNKNOWN', code: 'PROVIDER_UNAVAILABLE' }
 assert.equal((await request()).status, 503)
 assert.equal((await request()).status, 429)
 assert.equal(state.reads, previousReads + 2)
 assert.equal(state.writes, previousWrites)
 assert.equal((await db.hostingService.findUniqueOrThrow({ where: { id: service.id } })).status, service.status)
 const scope = await checks.memberObservationOperation(user.id, service.id)
 const samples = load('src/modules/hosting/server/cloud-operations/resource-samples.ts')
 const observedAt = new Date(result.observedAt)
 await Promise.all(Array.from({ length: 5 }, () => samples.storeResourceSample(service.id, scope.scope, observedAt, { cpuPercent: 70 })))
 assert.deepEqual((await samples.resourceHistory(service.id, scope)).samples, result.monitoring.samples)
 const stale = new Date(+observedAt - 9 * 86_400_000)
 await samples.storeResourceSample(service.id, scope.scope, stale, { cpuPercent: 10 })
 assert.equal((await samples.resourceHistory(service.id, scope)).samples.length, 1)
 assert.equal((await samples.pruneHostingResourceSamples(observedAt)).removed, 1)
 await db.hostingService.update({ where: { id: service.id }, data: { externalId: 'replacement-resource' } })
 const replacement = await checks.memberObservationOperation(user.id, service.id)
 assert.notEqual(replacement.scope, scope.scope)
 assert.deepEqual((await samples.resourceHistory(service.id, replacement)).samples, [])
 await db.hostingService.update({ where: { id: service.id }, data: { externalId: service.externalId } })
 console.log('Hosted resource samples: normalized data, preserved zero, concurrent replay, retention and replacement scope passed')
 state.result = previousResult
 const historyService = await db.hostingService.create({ data: {
  userId: user.id, providerId: service.providerId, productId: service.productId,
  label: prefix + '-history', hostname: 'history.example.invalid', cycle: 'MONTH', priceMinor: 100n,
 } })
 const historyNotices = []
 try {
  const at = new Date('2026-03-01T10:00:00.000Z')
  const kinds = ['START', 'SHUTDOWN', 'REBOOT', 'SNAPSHOT', 'RESTORE_BACKUP', 'SYNC_PLAN']
  const statuses = ['UNKNOWN', 'FAILED', 'DONE', 'FAILED', 'DONE', 'DONE']
  const operationData = (index, createdAt = at) => ({ id: crypto.randomUUID(), serviceId: historyService.id,
   providerId: service.providerId, key: prefix + '-history-' + index, command: kinds[index % kinds.length],
   status: index === 0 ? statuses[0] : statuses[1 + (index - 1) % (statuses.length - 1)],
   snapshot: credentials.encryptPanelCredential('private-provider-snapshot'), reference: 'private-provider-reference',
   code: 'private-provider-code', createdAt, updatedAt: new Date(+createdAt + 5000) })
  await db.hostingOperation.createMany({ data: [
   ...Array.from({ length: 24 }, (_, i) => operationData(i)), operationData(24, new Date(+at - 1000)),
  ] })
  await db.hostingAction.createMany({ data: [
   ...Array.from({ length: 24 }, (_, i) => ({ serviceId: historyService.id, actor: 'SYSTEM', kind: 'NOTE', status: 'DONE',
    detail: 'Customer-visible event ' + i, createdAt: at })),
   { serviceId: historyService.id, actor: 'CUSTOMER', kind: 'RENEW', status: 'WAITING', createdAt: new Date(+at + 1000) },
   { serviceId: historyService.id, actor: 'CUSTOMER', kind: 'REVEAL', status: 'DONE', detail: 'private-reveal-marker', createdAt: at },
  ] })
  const foreign = await db.user.create({ data: { email: `${prefix}-history-other@example.invalid`, passwordHash: 'fixture-only' } })
  ids.users.push(foreign.id)
  const due = index => new Date(Date.UTC(2025, 0, index + 1)).toISOString()
  const legacyTerms = Array.from({ length: 26 }, (_, index) => due(index))
  const notice = (term, fields = {}) => ({ userId: user.id, kind: 'HOSTING', createdAt: at,
   dedupeKey: `hosting:${historyService.id}:renew-failed:${term}`, href: '/dashboard',
   titleFa: 'private-notice-marker', titleEn: 'private-notice-marker', bodyFa: 'private-notice-marker', ...fields })
  const createdNotices = await db.userNotification.createManyAndReturn({ data: [
   ...legacyTerms.map(term => notice(term)),
   notice(due(26)), notice(due(27), { userId: foreign.id }), notice(due(28), { kind: 'UNRELATED' }), notice('malformed-term'),
  ], select: { id: true, dedupeKey: true } })
  historyNotices.push(...createdNotices.map(row => row.id))
  const legacyKeys = new Set(legacyTerms.map(term => notice(term).dedupeKey))
  const expectedNoticeIds = createdNotices.filter(row => legacyKeys.has(row.dedupeKey))
   .map(row => row.id).sort((a, b) => b - a).map(id => 'notice:' + id)
  await db.hostingAction.create({ data: { serviceId: historyService.id, actor: 'SYSTEM', kind: 'RENEW', status: 'FAILED',
   idempotencyKey: `renew:wallet-failed:${historyService.id}:${due(26)}`, createdAt: at, finishedAt: at } })
  const requestHistory = (cursor, id = historyService.id) => {
   const url = new URL('http://localhost:3000/api/hosting/services/' + id)
   url.searchParams.set('view', 'history')
   if (cursor !== undefined && cursor !== null) url.searchParams.set('cursor', cursor)
   return GET_service(new NextRequest(url), { params: Promise.resolve({ id: String(id) }) })
  }
  fakeUser.current = null
  assert.equal((await requestHistory()).status, 401)
  fakeUser.current = { id: 999999 }
  assert.equal((await requestHistory()).status, 404)
  fakeUser.current = { id: user.id }
  assert.equal((await requestHistory('invalid')).status, 400)
  state.enabled = false
  try { assert.equal((await requestHistory()).status, 404) } finally { state.enabled = true }
  const seen = []
  const pageEnds = []
  let cursor = null, pageCount = 0
  do {
   assert.ok(++pageCount <= 4, `pagination advances through all three sources: ${JSON.stringify(pageEnds)}`)
   const response = await requestHistory(cursor)
   assert.equal(response.status, 200)
   assert.equal(response.headers.get('cache-control'), 'private, no-store')
   const page = await response.json()
   assert.ok(page.rows.length <= 20)
   assert.doesNotMatch(JSON.stringify(page), /private-provider|private-reveal-marker|private-notice-marker|renew-failed:/)
   seen.push(...page.rows)
   cursor = page.next
   pageEnds.push([page.rows.length, page.rows[0]?.source, page.rows.at(-1)?.source,
    cursor && JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))])
  } while (cursor)
  const providerIds = (await db.hostingOperation.findMany({ where: { serviceId: historyService.id, createdAt: at },
   orderBy: { id: 'desc' }, select: { id: true } })).map(row => 'provider:' + row.id)
  const actionIds = (await db.hostingAction.findMany({ where: { serviceId: historyService.id, createdAt: at, kind: { not: 'REVEAL' } },
   orderBy: { id: 'desc' }, select: { id: true } })).map(row => 'record:' + row.id)
  assert.equal(seen.length, 77)
  assert.equal(new Set(seen.map(row => row.source + ':' + row.id)).size, 77)
  assert.equal(seen[0].kind, 'RENEW')
  assert.deepEqual(seen.slice(1, -1).map(row => row.source + ':' + row.id), [...providerIds, ...actionIds, ...expectedNoticeIds])
  assert.ok(seen.filter(row => row.source === 'notice').every(row => row.kind === 'RENEW' && row.status === 'FAILED'))
  assert.equal(seen.at(-1).createdAt, new Date(+at - 1000).toISOString())
  assert.ok(seen.some(row => row.source === 'provider' && row.status === 'UNKNOWN' && row.updatedAt))
  assert.ok(seen.some(row => row.detail === 'Customer-visible event 23'))
  const unknown = seen.find(row => row.status === 'UNKNOWN')
  await db.auditLog.create({ data: {
   actorUserId: user.id, actorEmail: user.email, action: 'hosting.operation.dispatch',
   targetType: 'hosting-operation', targetId: unknown.id, metadata: 'private-dispatch-marker',
  } })
  const stages = () => GET_service(new NextRequest('http://localhost:3000/api/hosting/services/' + historyService.id
   + '?view=operation-history&operation=' + unknown.id), { params: Promise.resolve({ id: String(historyService.id) }) })
  const stageResponse = await stages()
  assert.equal(stageResponse.status, 200)
  const evidence = await stageResponse.json()
  assert.deepEqual(evidence.rows.map(row => row.stage), ['hosting.operation.dispatch'])
  assert.doesNotMatch(JSON.stringify(evidence), /private-dispatch-marker|actorEmail/)
  fakeUser.current = { id: 999999 }
  assert.equal((await stages()).status, 404)
  assert.equal(state.writes, previousWrites)
  assert.equal(state.reads, previousReads + 2)
  console.log('Cloud service history: 77 chronological events over four pages, legacy notice deduplication, owner isolation and privacy')
 } finally {
  await db.userNotification.deleteMany({ where: { id: { in: historyNotices } } })
  const operations = await db.hostingOperation.findMany({ where: { serviceId: historyService.id }, select: { id: true } })
  await db.auditLog.deleteMany({ where: { targetType: 'hosting-operation', targetId: { in: operations.map(row => row.id) } } })
  await db.hostingOperation.deleteMany({ where: { serviceId: historyService.id } })
  await db.hostingService.delete({ where: { id: historyService.id } })
 }
}
async function paid(user,meta){const order=await db.order.create({data:{userId:user.id,status:'PAID',totalAmount:100,totalMinor:100n,currency:'IRT',meta:JSON.stringify(meta)}});ids.orders.push(order.id);await db.invoice.create({data:{orderId:order.id,userId:user.id,number:prefix+'-'+order.id,status:'PAID',totalMinor:100n,currency:'IRT',paidAt:new Date()}});return order}
async function checkFixedTermProviderResult(user, make) {
 const renewal = load('src/modules/hosting/server/renewal.ts')
 const commands = load('src/modules/hosting/server/cloud-operations/commands.ts')
 const due = new Date(Date.now() - 3 * 86_400_000)
 const provision = async () => {
  const item = await make()
  const create = await owner.queueServiceOperation(item.id)
  state.result = { state: 'DONE', code: 'SYNTHETIC_PROVISIONED', resourceId: 'fixed-' + item.id, data: { powerState: 'RUNNING' } }
  assert.deepEqual(await owner.runCloudOperation({ id: create.id }), { status: 'DONE' })
  return item
 }
 for (const [command, status, prefix] of [['SUSPEND', 'ACTIVE', 'due:'], ['TERMINATE', 'SUSPENDED', 'terminate:']]) {
  const fixture = await provision()
  const service = await db.hostingService.update({
   where: { id: fixture.id },
   data: { status, nextDueAt: due, startedAt: new Date(+due - 31 * 86_400_000),
    suspendedAt: status === 'SUSPENDED' ? due : null, externalId: 'fixed-' + fixture.id,
    powerState: status === 'ACTIVE' ? 'RUNNING' : 'STOPPED' },
  })
  const intent = await owner.queueServiceOperation(service.id, command, { key: prefix + due.toISOString() })
  const beforeWrites = state.writes
  const beforeLedger = await db.walletTx.count({ where: { userId: user.id } })
  let signalDispatch
  const dispatched = new Promise(resolve => { signalDispatch = resolve })
  let release
  state.hold = new Promise(resolve => { release = resolve })
  state.onDispatch = signalDispatch
  state.result = { state: 'DONE', code: 'SYNTHETIC_LATE_CONFIRMATION', reference: 'fixed-term-result', data: { powerState: 'STOPPED' } }
  const running = owner.runCloudOperation({ id: intent.id })
  let renewed
  try {
   assert.equal(await Promise.race([dispatched.then(() => 'dispatched'), running.then(() => 'finished')]), 'dispatched')
   const order = await paid(user, { kind: 'hosting-renewal', serviceId: service.id, renewalTermBound: true, dueAt: due.toISOString() })
   renewed = await renewal.applyHostingRenewal(order.id)
   assert.equal(renewed.applied, true)
   assert.ok(renewed.nextDueAt > due)
  } finally {
   release()
   state.hold = null
   state.onDispatch = null
  }
  assert.deepEqual(await running, { status: 'UNKNOWN' }, `late ${command} cannot apply to the renewed term`)
  const result = await get(intent.id)
  assert.equal(result.code, 'LOCAL_STATE_CHANGED')
  assert.equal(result.reference, 'fixed-term-result')
  assert.equal(result.token, '')
  assert.equal(result.leaseAt, null)

  await commands.reconcileCloudOperation(user.id, intent.id, result.version)
  await owner.runCloudOperation({ id: intent.id })
  assert.ok(['UNKNOWN', 'BLOCKED'].includes((await get(intent.id)).status))
  const after = await db.hostingService.findUniqueOrThrow({ where: { id: service.id } })
  assert.equal(after.nextDueAt.toISOString(), renewed.nextDueAt.toISOString())
  assert.equal(after.status, status)
  assert.equal(after.powerState, service.powerState)
  assert.equal(await db.hostingAction.count({ where: { idempotencyKey: 'cloud-result:' + intent.id } }), 0)
  assert.equal(await db.userNotification.count({ where: { userId: user.id, dedupeKey: 'cloud-result:' + intent.id } }), 0)
  assert.equal(await db.walletTx.count({ where: { userId: user.id } }), beforeLedger)
  assert.equal(state.writes, beforeWrites + 1, 'reconciling does not repeat the provider command')
 }

 const admitted = await provision()
 await db.hostingService.update({ where: { id: admitted.id },
  data: { status: 'ACTIVE', startedAt: due, nextDueAt: due, externalId: 'fixed-' + admitted.id } })
 const key = 'due:' + due.toISOString()
 const queued = await owner.queueServiceOperation(admitted.id, 'SUSPEND', { key })
 await db.hostingService.update({ where: { id: admitted.id }, data: { nextDueAt: new Date(Date.now() + 86_400_000) } })
 const writes = state.writes
 await owner.runCloudOperation({ id: queued.id })
 assert.equal((await get(queued.id)).status, 'FAILED')
 const beforeRetry = await get(queued.id)
 await commands.retryCloudOperation(user.id, queued.id, beforeRetry.version)
 await owner.runCloudOperation({ id: queued.id })
 assert.equal(state.writes, writes, 'neither dispatch nor a staff retry can write for an expired intent')

 const renewedBeforeQueue = await provision()
 await db.hostingService.update({ where: { id: renewedBeforeQueue.id },
  data: { status: 'ACTIVE', startedAt: due, nextDueAt: new Date(Date.now() + 86_400_000), externalId: 'fixed-' + renewedBeforeQueue.id } })
 await assert.rejects(owner.queueServiceOperation(renewedBeforeQueue.id, 'SUSPEND', { key }), /سررسید/)
 assert.equal(await db.hostingOperation.count({ where: { serviceId: renewedBeforeQueue.id, command: 'SUSPEND' } }), 0)

 const current = await provision()
 await db.hostingService.update({ where: { id: current.id },
  data: { status: 'ACTIVE', startedAt: due, nextDueAt: due, externalId: 'fixed-' + current.id } })
 const timely = await owner.queueServiceOperation(current.id, 'SUSPEND', { key })
 const timelyWrites = state.writes
 state.result = { state: 'DONE', code: 'SYNTHETIC_SUSPENDED', data: { powerState: 'STOPPED' } }
 assert.deepEqual(await owner.runCloudOperation({ id: timely.id }), { status: 'DONE' })
 assert.deepEqual(await owner.runCloudOperation({ id: timely.id }), { status: 'DONE' })
 assert.equal((await db.hostingService.findUniqueOrThrow({ where: { id: current.id } })).status, 'SUSPENDED')
 assert.equal(await db.hostingAction.count({ where: { idempotencyKey: 'cloud-result:' + timely.id } }), 1)
 assert.equal(await db.userNotification.count({ where: { userId: user.id, dedupeKey: 'cloud-result:' + timely.id } }), 1)
 assert.equal(state.writes, timelyWrites + 1)

 // A staff retry or read-only reconciliation of an automatic suspension
 // must still allow the customer's paid renewal to reopen the service.
 for (const recovery of ['retry', 'reconcile', 'staff-suspension']) {
  const fixture = await provision()
  await db.hostingService.update({ where: { id: fixture.id }, data: { startedAt: due, nextDueAt: due } })
  const automatic = recovery !== 'staff-suspension'
  const intent = await owner.queueServiceOperation(fixture.id, 'SUSPEND',
   automatic ? { key } : { kind: 'STAFF', id: user.id, key: 'staff-abuse-fixture' })
  if (automatic) {
   state.result = { state: recovery === 'retry' ? 'FAILED' : 'UNKNOWN', code: 'SYNTHETIC_INTERRUPTION' }
   await owner.runCloudOperation({ id: intent.id })
   const interrupted = await get(intent.id)
   if (recovery === 'retry') await commands.retryCloudOperation(user.id, intent.id, interrupted.version)
   else await commands.reconcileCloudOperation(user.id, intent.id, interrupted.version)
   assert.equal(common.decode((await get(intent.id)).snapshot).actor, 'STAFF')
  }
  state.result = { state: 'DONE', code: 'SYNTHETIC_SUSPENDED', data: { powerState: 'STOPPED' } }
  assert.deepEqual(await owner.runCloudOperation({ id: intent.id }), { status: 'DONE' })
  const action = await db.hostingAction.findUniqueOrThrow({ where: { idempotencyKey: 'cloud-result:' + intent.id } })
  assert.equal(action.actor, automatic ? 'SYSTEM' : 'STAFF', 'the original suspension reason survives staff recovery')
  const order = await paid(user, { kind: 'hosting-renewal', serviceId: fixture.id, renewalTermBound: true, dueAt: due.toISOString() })
  assert.equal((await renewal.applyHostingRenewal(order.id)).applied, true)
  const resume = await db.hostingOperation.findFirst({ where: { serviceId: fixture.id, command: 'UNSUSPEND' } })
  if (automatic) {
   assert.ok(resume)
   state.result = { state: 'DONE', code: 'SYNTHETIC_RESUMED', data: { powerState: 'RUNNING' } }
   assert.deepEqual(await owner.runCloudOperation({ id: resume.id }), { status: 'DONE' })
  } else assert.equal(resume, null)
  assert.equal((await db.hostingService.findUniqueOrThrow({ where: { id: fixture.id } })).status, automatic ? 'ACTIVE' : 'SUSPENDED')
  assert.equal((await renewal.applyHostingRenewal(order.id)).repeated, true)
 }

 // A paid term is protected even before its fulfilment job advances the date.
 const payment = service => paid(user, { kind: 'hosting-renewal', serviceId: service.id, renewalTermBound: true, dueAt: due.toISOString() })
 for (const phase of ['admission', 'dispatch', 'settlement']) {
  const fixture = await provision()
  await db.hostingService.update({ where: { id: fixture.id }, data: { startedAt: due, nextDueAt: due } })
  const beforeWrites = state.writes
  let order
  if (phase === 'admission') {
   order = await payment(fixture)
   await assert.rejects(owner.queueServiceOperation(fixture.id, 'SUSPEND', { key }), /پرداخت تمدید/)
   assert.equal(await db.hostingOperation.count({ where: { serviceId: fixture.id, command: 'SUSPEND' } }), 0)
  } else {
   const intent = await owner.queueServiceOperation(fixture.id, 'SUSPEND', { key })
   if (phase === 'dispatch') {
    order = await payment(fixture)
    await owner.runCloudOperation({ id: intent.id })
    assert.equal((await get(intent.id)).status, 'FAILED')
   } else {
    let dispatched
    const entered = new Promise(resolve => { state.onDispatch = resolve })
    state.hold = new Promise(resolve => { dispatched = resolve })
    state.result = { state: 'DONE', code: 'SYNTHETIC_LATE_CONFIRMATION', data: { powerState: 'STOPPED' } }
    const running = owner.runCloudOperation({ id: intent.id })
    try {
     assert.equal(await Promise.race([entered.then(() => 'dispatched'), running.then(() => 'finished')]), 'dispatched')
     order = await payment(fixture)
    } finally {
     dispatched()
     state.hold = null
     state.onDispatch = null
    }
    assert.deepEqual(await running, { status: 'UNKNOWN' })
   }
   assert.equal(await db.hostingAction.count({ where: { idempotencyKey: 'cloud-result:' + intent.id } }), 0)
   assert.equal(await db.userNotification.count({ where: { userId: user.id, dedupeKey: 'cloud-result:' + intent.id } }), 0)
  }
  const unchanged = await db.hostingService.findUniqueOrThrow({ where: { id: fixture.id } })
  assert.equal(unchanged.status, 'ACTIVE')
  assert.equal(unchanged.nextDueAt.toISOString(), due.toISOString())
  assert.equal(state.writes, beforeWrites + (phase === 'settlement' ? 1 : 0))
  assert.equal((await renewal.applyHostingRenewal(order.id)).applied, true)
  assert.equal((await renewal.applyHostingRenewal(order.id)).repeated, true)
 }
 state.result = null
 console.log('Fixed-term provider history: term checked at admission, dispatch, retry, and settlement; late suspend and terminate preserve a paid renewal, including payment pending fulfilment')
}
async function checkRecovery(user, unsupported) {
 const { NextRequest } = require('next/server')
 const api = load('src/modules/hosting/server/cloud-operations/http.ts')
 const observe = load('src/modules/hosting/server/cloud-operations/observe.ts')
 const commands = load('src/modules/hosting/server/cloud-operations/commands.ts')
 mocks['@/modules/identity/server/access'].requirePerm = async (_req, key) =>
  state.staff && key === 'hosting.manage' ? { id: user.id } : null
 mocks['@/extensions/server/modules'].moduleGuard = async () => state.enabled ? null : new Response(null,{status:404})
 const provider = await db.hostingProvider.create({ data: {
  name: prefix + '-recovery', family: 'COMPUTE', driver: 'HETZNER_CLOUD', url: 'https://synthetic.invalid',
  secret: credentials.encryptPanelCredential('synthetic-recovery-key'), config: '{"autoOperations":true}',
 } })
 ids.providers.push(provider.id)
 register('HETZNER_CLOUD')
 const product = await db.hostingProduct.create({ data: {
  slug: prefix + '-recovery', name: prefix, kind: 'CLOUD_SERVER', fulfillment: 'DRIVER', providerId: provider.id, providerPlan: 'fake',
 } })
 ids.products.push(product.id)
 const order = await paid(user, {kind:'hosting'})
 const service = await db.hostingService.create({ data: {
  userId: user.id, productId: product.id, providerId: provider.id, orderId: order.id,
  label: prefix, hostname: 'recovery.example.invalid', cycle: 'MONTH', priceMinor: 100n,
 } })
 const create = await owner.queueServiceOperation(service.id)
 state.result = { state:'DONE', code:'SERVER_CREATED', resourceId:'700', data:{powerState:'STOPPED'} }
 await owner.runCloudOperation({id:create.id})
 const before = await db.hostingService.findUniqueOrThrow({where:{id:service.id}})
 assert.ok(before.loginSecret)
 const request = (id = service.id) => new NextRequest('https://mobocom.invalid/api/admin/hosting/operations?recoveryServiceId='+id)
 const post = (body, origin) => api.POST(new NextRequest('https://mobocom.invalid/api/admin/hosting/operations',{
  method:'POST',headers:{'content-type':'application/json',...(origin ? {origin} : {})},body:JSON.stringify(body),
 }))
 const inventory = { readiness:'ready', snapshotPage:1, hasOlderSnapshots:false, images:[{id:'301',kind:'backup',createdAt:'2026-11-01T00:00:00Z'}] }
 state.result = { state:'DONE',code:'RECOVERY_INVENTORY',recovery:inventory }
 const beforeReads = state.reads, beforeWrites = state.writes
 state.staff = false
 assert.equal((await api.GET(request())).status,403)
 state.staff = true
 assert.equal((await api.GET(request(unsupported.id))).status,409)
 assert.equal((await api.GET(request('1.0'))).status,422)
 assert.equal(state.reads,beforeReads)
 const report = await api.GET(request())
 assert.equal(report.status,200)
 assert.equal(report.headers.get('cache-control'),'private, no-store')
 assert.deepEqual(await report.json(),{serviceId:service.id,...inventory})
 assert.deepEqual(await observe.serviceRecoveryInventory(service.id),{serviceId:service.id,...inventory})
 assert.equal(state.writes,beforeWrites)
 const command = { op:'command',command:'RESTORE_BACKUP',serviceId:service.id,confirm:before.hostname,
  acceptRestore:true,restoreImageId:'301',requestKey:'restore-fixture-key' }
 assert.equal((await post(command)).status,403)
 assert.equal((await post(command,'https://malformed.invalid')).status,403)
 assert.equal((await post({...command,acceptRestore:false},'https://mobocom.invalid')).status,409)
 await assert.rejects(owner.queueServiceOperation(service.id,'RESTORE_BACKUP',{kind:'CUSTOMER',id:user.id,key:'denied-restore',confirmedHost:before.hostname,restoreImageId:'301'}))
 await assert.rejects(owner.operateCloudResource(user.id,{...command,serviceId:unsupported.id,confirm:unsupported.hostname}))
 const posted = await post(command,'https://mobocom.invalid')
 assert.equal(posted.status,200)
 const {id} = await posted.json()
 const replay = await owner.operateCloudResource(user.id,command)
 assert.equal(replay.id,id)
 assert.equal(common.decode(replay.snapshot).input.restoreImageId,'301')
 assert.equal(replay.orderId,null)
 await assert.rejects(owner.operateCloudResource(user.id,{...command,restoreImageId:'302'}))
 await assert.rejects(owner.operateCloudResource(user.id,{...command,requestKey:'different-restore-key'}))
 state.result = {state:'PENDING',code:'RESTORE_IN_PROGRESS',reference:'22',resourceId:'700'}
 await owner.runCloudOperation({id})
 const pending = await get(id)
 assert.equal(pending.status,'PENDING')
 state.result = {state:'UNKNOWN',code:'RESTORE_RESULT_UNKNOWN'}
 await owner.runCloudOperation({id})
 const unknown = await get(id)
 assert.equal(unknown.reference,'22')
 assert.equal(unknown.status,'UNKNOWN')
 assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:service.id}})).loginSecret,before.loginSecret)
 await db.hostingProvider.update({where:{id:provider.id},data:{config:'{"autoOperations":true,"changed":true}'}})
 await assert.rejects(commands.reconcileCloudOperation(user.id,id,unknown.version))
 await db.hostingProvider.update({where:{id:provider.id},data:{config:provider.config}})
 await commands.reconcileCloudOperation(user.id,id,unknown.version)
 state.result = {state:'DONE',code:'RESTORE_CONFIRMED',resourceId:'700',data:{powerState:'RUNNING'}}
 await owner.runCloudOperation({id})
 await owner.runCloudOperation({id})
 assert.equal((await get(id)).status,'DONE')
 assert.equal(state.writes,beforeWrites+1)
 const after = await db.hostingService.findUniqueOrThrow({where:{id:service.id}})
 assert.equal(after.loginSecret,'')
 assert.equal(after.powerState,'RUNNING')
 assert.equal(after.externalId,before.externalId)
 assert.deepEqual(after.nextDueAt,before.nextDueAt)
 assert.equal(await db.hostingAction.count({where:{idempotencyKey:'cloud-result:'+id,kind:'RESTORE_BACKUP'}}),1)
 const recoveryNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'cloud-result:' + id } })
 assert.equal(recoveryNotice.userId, user.id)
 assert.equal(recoveryNotice.titleEn, 'Cloud operation completed')
 assert.equal(recoveryNotice.bodyEn, 'Service recovery was confirmed. Check or reset your sign-in credentials to regain access.')
 const hourly = await db.hostingService.create({ data: {
  userId:user.id, productId:product.id, providerId:provider.id, label:prefix, hostname:'hourly-recover.example.invalid',
  cycle:'HOURLY', priceMinor:100n, stoppedHourlyMinor:20n,
 } })
 const hourlyCreate = await owner.queueServiceOperation(hourly.id)
 state.result = {state:'DONE',code:'SERVER_CREATED',resourceId:'701',data:{powerState:'RUNNING'}}
 await owner.runCloudOperation({id:hourlyCreate.id})
 const hourlyCommand = {...command,serviceId:hourly.id,confirm:hourly.hostname}
 assert.equal((await owner.operationOverview()).services.find(row=>row.id===hourly.id).recoveryEligible,false)
 await assert.rejects(owner.operateCloudResource(user.id,hourlyCommand),/صورتحساب/)
 assert.equal((await api.GET(request(hourly.id))).status,409)
 const hourlyBefore = await db.hostingService.update({where:{id:hourly.id},data:{powerState:'STOPPED'}})
 const ledgerBefore = await db.hostingUsageCharge.findMany({where:{serviceId:hourly.id}})
 const walletBefore = await db.walletTx.count({where:{userId:user.id}})
 assert.equal((await owner.operationOverview()).services.find(row=>row.id===hourly.id).recoveryEligible,true)
 state.result = {state:'DONE',code:'RECOVERY_INVENTORY',recovery:inventory}
 assert.equal((await api.GET(request(hourly.id))).status,200)
 const acceptedHourly = await post(hourlyCommand,'https://mobocom.invalid')
 assert.equal(acceptedHourly.status,200)
 const hourlyId = (await acceptedHourly.json()).id
 const writesBefore = state.writes
 assert.equal(common.decode((await get(hourlyId)).snapshot).input.restoreKeepStopped,true)
 state.result = {state:'PENDING',code:'RESTORE_IN_PROGRESS',reference:'23',resourceId:'701'}
 await owner.runCloudOperation({id:hourlyId})
 await assert.rejects(owner.queueServiceOperation(hourly.id,'START',{kind:'CUSTOMER',id:user.id,key:'start-during-restore'}),/تعیین تکلیف/)
 state.result = {state:'NEXT',code:'RESTORE_KEEP_STOPPED',next:{stage:'RESTORE_KEEP_STOPPED',state:{rebuildReference:'23'}}}
 assert.deepEqual(await owner.runCloudOperation({id:hourlyId}),{status:'QUEUED'},'the worker reports the persisted next stage')
 const shutdownQueued = await get(hourlyId)
 assert.equal(shutdownQueued.status,'QUEUED')
 assert.equal(shutdownQueued.reference,'')
 assert.equal(common.decode(shutdownQueued.snapshot).input.state.rebuildReference,'23')
 state.result = {state:'UNKNOWN',code:'RESTORE_RESULT_UNKNOWN'}
 await owner.runCloudOperation({id:hourlyId})
 state.result = {state:'DONE',code:'RESTORE_CONFIRMED',resourceId:'701',data:{powerState:'RUNNING'}}
 assert.deepEqual(await owner.runCloudOperation({id:hourlyId}),{status:'UNKNOWN'},'an unapplied provider success is reported as uncertain')
 assert.equal((await get(hourlyId)).code,'LOCAL_STATE_CHANGED')
 assert.equal((await get(hourlyId)).status,'UNKNOWN')
 assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:hourly.id}})).loginSecret,hourlyBefore.loginSecret)
 state.result = {state:'DONE',code:'RESTORE_CONFIRMED',resourceId:'701',data:{powerState:'STOPPED'}}
 await owner.runCloudOperation({id:hourlyId})
 await owner.runCloudOperation({id:hourlyId})
 const hourlyAfter = await db.hostingService.findUniqueOrThrow({where:{id:hourly.id}})
 assert.equal((await get(hourlyId)).status,'DONE')
 assert.equal(hourlyAfter.powerState,'STOPPED')
 assert.equal(hourlyAfter.loginSecret,'')
 assert.deepEqual(hourlyAfter.chargedUntil,hourlyBefore.chargedUntil)
 assert.deepEqual(await db.hostingUsageCharge.findMany({where:{serviceId:hourly.id}}),ledgerBefore)
 assert.equal(await db.walletTx.count({where:{userId:user.id}}),walletBefore)
 assert.equal(await db.hostingAction.count({where:{idempotencyKey:'cloud-result:'+hourlyId,kind:'RESTORE_BACKUP'}}),1)
 assert.equal(state.writes,writesBefore+2,'rebuild and shutdown each dispatch once')
 console.log('Hetzner recovery: scoped inventory, confirmed hourly shutdown, one history entry, no repeated write or billing effects')
}
async function checkProxmoxRecovery(user) {
 const { serviceRecoveryInventory } = load('src/modules/hosting/server/cloud-operations/observe.ts')
 const provider = await db.hostingProvider.create({ data: {
  name: prefix + '-pve', family: 'COMPUTE', driver: 'PROXMOX', url: 'https://synthetic-pve.invalid:8006',
  secret: credentials.encryptPanelCredential('synthetic-pve-key'), config: '{"autoOperations":true,"node":"alpha"}',
 } })
 ids.providers.push(provider.id)
 register('PROXMOX')
 const product = await db.hostingProduct.create({ data: {
  slug: prefix + '-pve', name: prefix, kind: 'CLOUD_SERVER', fulfillment: 'DRIVER', providerId: provider.id, providerPlan: '550',
 } })
 ids.products.push(product.id)
 async function createGuest(vmid, powerState) {
  const item = await db.hostingService.create({ data: {
   userId:user.id,productId:product.id,providerId:provider.id,label:prefix,hostname:'renew-'+vmid+'.example.invalid',
   cycle:'HOURLY',priceMinor:120n,stoppedHourlyMinor:30n,
  } })
  const create = await owner.queueServiceOperation(item.id)
  state.result = { state:'DONE',code:'VM_CREATED',resourceId:vmid,data:{powerState} }
  await owner.runCloudOperation({id:create.id})
  const take = await owner.operateCloudResource(user.id,{
   command:'SNAPSHOT',serviceId:item.id,confirm:item.hostname,acceptCost:true,requestKey:'snapshot-'+vmid,
  })
  state.result = {state:'DONE',code:'VM_SNAPSHOT_READY'}
  await owner.runCloudOperation({id:take.id})
  assert.equal((await get(take.id)).status,'DONE')
  return {item,take}
 }
 const {item,take} = await createGuest('800','STOPPED')
 const other = await createGuest('801','RUNNING')
 const createdAt = '2026-11-30T12:00:00.000Z'
 const archive = {id:'pve-archive-' + 'e'.repeat(64),kind:'backup',createdAt}
 state.result = { state:'DONE',code:'RECOVERY_INVENTORY',recovery:{readiness:'ready',snapshotPage:1,hasOlderSnapshots:false,
  images:[...[take.id,other.take.id,crypto.randomUUID()].map(id=>({id,kind:'snapshot',createdAt})),archive]} }
 assert.deepEqual((await serviceRecoveryInventory(item.id)).images,[{id:take.id,kind:'snapshot',createdAt},archive])
 await assert.rejects(serviceRecoveryInventory(other.item.id),/بازیابی/)
 const command = { command:'RESTORE_BACKUP',serviceId:item.id,confirm:item.hostname,restoreImageId:take.id,
  acceptRestore:true,requestKey:'pve-recovery-1' }
 await assert.rejects(owner.operateCloudResource(user.id,{...command,restoreImageId:other.take.id}),/همین ماشین/)
 await assert.rejects(owner.operateCloudResource(user.id,{
  ...command,serviceId:other.item.id,confirm:other.item.hostname,restoreImageId:other.take.id,
 }),/صورتحساب/)
 const intent = await owner.operateCloudResource(user.id,command)
 const before = await db.hostingService.findUniqueOrThrow({where:{id:item.id}})
 const writes = state.writes
 state.result = {state:'PENDING',code:'RESTORE_IN_PROGRESS',reference:'test-pve-task',resourceId:'800'}
 await owner.runCloudOperation({id:intent.id})
 assert.equal((await get(intent.id)).status,'PENDING')
 state.result = {state:'DONE',code:'RESTORE_CONFIRMED',resourceId:'800',data:{powerState:'RUNNING'}}
 await owner.runCloudOperation({id:intent.id})
 assert.equal((await get(intent.id)).status,'UNKNOWN','a powered-on guest cannot confirm disk-only rollback')
 state.result = {state:'DONE',code:'RESTORE_CONFIRMED',resourceId:'800',data:{powerState:'STOPPED'}}
 await owner.runCloudOperation({id:intent.id})
 const after = await db.hostingService.findUniqueOrThrow({where:{id:item.id}})
 assert.equal((await get(intent.id)).status,'DONE')
 assert.equal(state.writes,writes+1)
 assert.equal(after.powerState,before.powerState)
 assert.equal(after.loginSecret,'')
 assert.deepEqual(after.chargedUntil,before.chargedUntil)
 assert.equal(await db.hostingUsageCharge.count({where:{serviceId:item.id}}),0)
 assert.equal(await db.walletTx.count({where:{userId:user.id}}),0)
 assert.equal(await db.hostingAction.count({where:{idempotencyKey:'cloud-result:'+intent.id,kind:'RESTORE_BACKUP'}}),1)
 const archiveRequest = {...command,restoreImageId:archive.id,requestKey:'pve-archive-recovery'}
 await assert.rejects(owner.operateCloudResource(user.id,{
  ...archiveRequest,serviceId:other.item.id,confirm:other.item.hostname,
 }),/صورتحساب/)
 const archived = await owner.operateCloudResource(user.id,archiveRequest)
 assert.equal((await owner.operateCloudResource(user.id,archiveRequest)).id,archived.id)
 state.result = {state:'PENDING',code:'RESTORE_IN_PROGRESS',reference:'test-pve-archive-task',resourceId:'800'}
 await owner.runCloudOperation({id:archived.id})
 assert.equal((await get(archived.id)).status,'PENDING')
 state.result = {state:'DONE',code:'RESTORE_CONFIRMED',resourceId:'800',data:{powerState:'STOPPED'}}
 await owner.runCloudOperation({id:archived.id})
 await owner.runCloudOperation({id:archived.id})
 assert.equal((await get(archived.id)).status,'DONE')
 assert.equal(state.writes,writes+2)
 const restoredArchive = await db.hostingService.findUniqueOrThrow({where:{id:item.id}})
 assert.equal(restoredArchive.powerState,before.powerState)
 assert.deepEqual(restoredArchive.chargedUntil,before.chargedUntil)
 assert.equal(await db.hostingUsageCharge.count({where:{serviceId:item.id}}),0)
 assert.equal(await db.walletTx.count({where:{userId:user.id}}),0)
 assert.equal(await db.hostingAction.count({where:{idempotencyKey:'cloud-result:'+archived.id,kind:'RESTORE_BACKUP'}}),1)
 console.log('Proxmox snapshot and archive recovery: independent single dispatch and history, same-guest scope, stopped power and no billing effects')
}
async function checkWhmRecovery(user) {
 const { serviceRecoveryInventory } = load('src/modules/hosting/server/cloud-operations/observe.ts')
 const provider = await db.hostingProvider.create({data:{
  name:prefix+'-whm',family:'WEB_PANEL',driver:'CPANEL',url:'https://synthetic-whm.invalid:2087',username:'root',
  secret:credentials.encryptPanelCredential('synthetic-whm-key'),config:'{"autoOperations":true}',
 }})
 ids.providers.push(provider.id)
 register('CPANEL')
 const product = await db.hostingProduct.create({data:{
  slug:prefix+'-whm',name:prefix,kind:'SHARED',fulfillment:'DRIVER',providerId:provider.id,providerPlan:'basic',
 }})
 ids.products.push(product.id)
 async function openAccount(label, backupReference) {
  const service = await db.hostingService.create({data:{
   userId:user.id,productId:product.id,providerId:provider.id,label:prefix,hostname:label+'.example.invalid',cycle:'MONTH',priceMinor:100n,
  }})
  const created = await owner.queueServiceOperation(service.id)
  const username = common.decode(created.snapshot).input.username
  state.result = {state:'DONE',code:'WHM_CREATED',resourceId:username,data:{username}}
  await owner.runCloudOperation({id:created.id})
  const command = {serviceId:service.id,confirm:service.hostname,command:'SNAPSHOT',acceptCost:true,requestKey:'whm-backup-'+label}
  const backup = await owner.operateCloudResource(user.id,command)
  state.result = {state:'PENDING',code:'WHM_RECOVERY_PENDING',reference:backupReference}
  await owner.runCloudOperation({id:backup.id})
  state.result = {state:'DONE',code:'WHM_BACKUP_CONFIRMED',reference:backupReference,resourceId:username}
  await owner.runCloudOperation({id:backup.id})
  assert.equal((await get(backup.id)).status,'DONE')
  assert.equal(await db.hostingAction.count({where:{idempotencyKey:'cloud-result:'+backup.id,kind:'SNAPSHOT'}}),1)
  const notice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'cloud-result:' + backup.id } })
  assert.equal(notice.titleEn, 'Cloud operation completed')
  assert.equal(notice.bodyEn, 'A recovery image was created for your service.')
  return {service,username,backup}
 }
 const ref = 'backupSession202612191210ABC'
 const {service,username,backup} = await openAccount('first-whm',ref)
 const other = await openAccount('second-whm','backupSession202612191215DEF')
 state.result = {state:'DONE',code:'WHM_RECOVERY_INVENTORY',recovery:{
  images:[],snapshotPage:1,hasOlderSnapshots:false,readiness:'ready',
 }}
 const inventory = await serviceRecoveryInventory(service.id)
 assert.deepEqual(inventory.images.map(image=>image.id),[backup.id])
 assert.ok(!JSON.stringify(inventory).includes(ref))
 const command = {serviceId:service.id,confirm:service.hostname,command:'RESTORE_BACKUP',acceptRestore:true,
  restoreImageId:backup.id,requestKey:'whm-restore-first'}
 const before = await db.hostingService.findUniqueOrThrow({where:{id:service.id}})
 const writes = state.writes
 await assert.rejects(owner.operateCloudResource(user.id,{...command,restoreImageId:other.backup.id}),/همین حساب/)
 await assert.rejects(owner.operateCloudResource(user.id,{...command,restoreImageId:crypto.randomUUID()}),/همین حساب/)
 const restore = await owner.operateCloudResource(user.id,command)
 assert.equal((await owner.operateCloudResource(user.id,command)).id,restore.id)
 assert.equal(common.decode(restore.snapshot).input.restoreBackupSession,ref)
 state.result = {state:'PENDING',code:'WHM_RECOVERY_PENDING',reference:'transfer202612191220ABCDE'}
 await owner.runCloudOperation({id:restore.id})
 assert.equal((await get(restore.id)).status,'PENDING')
 state.result = {state:'DONE',code:'RESTORE_CONFIRMED',reference:'transfer202612191220ABCDE',resourceId:username}
 await owner.runCloudOperation({id:restore.id})
 await owner.runCloudOperation({id:restore.id})
 assert.equal((await get(restore.id)).status,'DONE')
 const after = await db.hostingService.findUniqueOrThrow({where:{id:service.id}})
 assert.equal(after.externalId,before.externalId)
 assert.equal(after.powerState,before.powerState)
 assert.deepEqual(after.nextDueAt,before.nextDueAt)
 assert.equal(after.priceMinor,before.priceMinor)
 assert.equal(after.loginSecret,'')
 assert.equal(state.writes,writes+1)
 assert.equal(await db.hostingAction.count({where:{idempotencyKey:'cloud-result:'+restore.id,kind:'RESTORE_BACKUP'}}),1)
 await assertOperationHistory(user.id, 'service', service.id, backup.id, 'SNAPSHOT', 'DONE', ['queued', 'dispatch', 'inspect', 'result'])
 await assertOperationHistory(user.id, 'service', service.id, restore.id, 'RESTORE_BACKUP', 'DONE', ['queued', 'dispatch', 'inspect', 'result'])
 console.log('WHM recovery: owned archive, no exposed provider session, one dispatch and one history entry, existing account and term preserved')
}
async function main(){
 const user=await db.user.create({data:{email:prefix+'@example.invalid',passwordHash:'!'}});ids.users.push(user.id)
 const provider=await db.hostingProvider.create({data:{name:prefix,family:'COMPUTE',driver:'TEST_OPERATIONS',url:'https://synthetic.invalid',secret:credentials.encryptPanelCredential('synthetic-key'),config:JSON.stringify({autoOperations:true})}});ids.providers.push(provider.id);register('TEST_OPERATIONS')
 const product=await db.hostingProduct.create({data:{slug:prefix,name:prefix,kind:'CLOUD_SERVER',fulfillment:'DRIVER',providerId:provider.id,providerPlan:'test'}});ids.products.push(product.id)
 const make=async()=>{const order=await paid(user,{kind:'hosting'});return db.hostingService.create({data:{userId:user.id,productId:product.id,providerId:provider.id,orderId:order.id,label:prefix,hostname:'test.example.invalid',cycle:'MONTH',priceMinor:100n}})}
 const service=await make(),op=await owner.queueServiceOperation(service.id),frozen=common.decode(op.snapshot)
 assert.equal((await owner.queueServiceOperation(service.id)).id,op.id);assert.ok(op.snapshot.startsWith('encv1:'));assert.ok(!op.snapshot.includes(frozen.input.password));assert.equal(await db.backgroundJob.count({where:{dedupeKey:'hosting-operation:'+op.id+':1'}}),1)
 assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:service.id}})).status,'PROVISIONING')
 const invoice=await db.invoice.findUniqueOrThrow({where:{orderId:service.orderId}}),closure=load('src/modules/billing/server/order-closure.ts');assert.equal((await closure.refundPaidInvoice(invoice,{totalMinor:100n,walletMinor:100n,by:'synthetic',actorId:user.id})).status,409)
 await assert.rejects(db.invoice.updateMany({where:{id:invoice.id,status:'PAID'},data:{status:'REFUNDED'}}),/cloud operation is unresolved/);await assert.rejects(db.order.updateMany({where:{id:service.orderId,status:'PAID'},data:{status:'REFUNDED'}}),/cloud operation is unresolved/);assert.equal((await db.invoice.findUniqueOrThrow({where:{id:invoice.id}})).status,'PAID');assert.equal(await db.payment.count({where:{invoiceId:invoice.id,status:'REFUNDED'}}),0)
 await assert.rejects(db.hostingService.updateMany({where:{id:service.id,status:'PROVISIONING'},data:{status:'FAILED'}}),/cloud operation is unresolved/)
 await assert.rejects(owner.assertNoCloudOperation(service.id),/تعیین تکلیف/)
 let release;state.hold=new Promise(r=>release=r)
 const one=owner.runCloudOperation({id:op.id});while(!state.writes)await new Promise(r=>setTimeout(r,5))
 const second=await owner.runCloudOperation({id:op.id});assert.equal(second.status,'RUNNING');release();await one;state.hold=null
 assert.equal(state.writes,1);assert.equal((await get(op.id)).status,'UNKNOWN')
 await owner.runCloudOperation({id:op.id});assert.equal(state.writes,1,'uncertain writes are never automatically repeated');assert.equal(state.reads,1)
 const {cloudAttention}=load('src/modules/hosting/server/cloud-operations/attention.ts')
 const uncertainCreate=(await cloudAttention('PROVISIONING',1)).items.find(row=>row.id===service.id)
 assert.equal(uncertainCreate?.reason, 'PROVISIONING_UNCERTAIN')
 assert.equal(uncertainCreate?.lastAction.status, 'UNKNOWN')
 assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:service.id}})).status,'PROVISIONING')
 state.result={state:'DONE',code:'SYNTHETIC_CONFIRMED',resourceId:'resource-1',data:{ipv4:'198.51.100.5',powerState:'RUNNING'}}
 await owner.runCloudOperation({id:op.id});await owner.runCloudOperation({id:op.id})
 assert.ok(!(await cloudAttention('PROVISIONING',1)).items.some(row=>row.id===service.id))
 const active=await db.hostingService.findUniqueOrThrow({where:{id:service.id}});assert.equal(active.status,'ACTIVE');assert.equal(credentials.decryptPanelCredential(active.loginSecret),frozen.input.password);assert.equal(await db.hostingAction.count({where:{idempotencyKey:'cloud-result:'+op.id}}),1)
 await memberObservation(user, active, op)
 const provisioningNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'cloud-result:' + op.id } })
 assert.equal(provisioningNotice.href, '/cloud/dashboard/services/' + service.id)
 assert.equal(provisioningNotice.titleEn, 'Cloud operation completed')
 assert.equal(provisioningNotice.bodyEn, 'The provider confirmed the operation, and its status is up to date.')
 assert.equal(await db.walletTx.count({where:{userId:user.id}}),0,'provider settlement never credits/debits a wallet')
 const view=await owner.operationOverview();assert.doesNotMatch(JSON.stringify(view),/snapshot|synthetic-key|loginSecret/)
 state.result={state:'PENDING',code:'SYNTHETIC_PENDING',reference:'task-1'}
 const stop=await owner.queueServiceOperation(service.id,'SHUTDOWN',{kind:'CUSTOMER',id:user.id,key:'stop-0001'})
 await owner.runCloudOperation({id:stop.id});assert.equal((await get(stop.id)).status,'PENDING');assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:service.id}})).powerState,'RUNNING')
 await assert.rejects(owner.queueServiceOperation(service.id,'START',{key:'start-0001'}),/تعیین تکلیف/)
 state.result={state:'DONE',code:'SYNTHETIC_STOPPED',data:{powerState:'STOPPED'}};await owner.runCloudOperation({id:stop.id});assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:service.id}})).powerState,'STOPPED')
 await assert.rejects(owner.queueServiceOperation(service.id,'UNSUSPEND',{key:'invalid-state'}),/وضعیت سرویس/)
 await checkRecovery(user, active)
 await checkProxmoxRecovery(user)
 await checkWhmRecovery(user)
 const command={serviceId:active.id,confirm:active.hostname,acceptCost:true,command:'SNAPSHOT',requestKey:'snapshot-1'}
 await assert.rejects(owner.operateCloudResource(user.id,{...command,acceptCost:false}))
 await assert.rejects(owner.operateCloudResource(user.id,{...command,confirm:'wrong'}))
 await assert.rejects(owner.operateCloudResource(user.id,{...command,command:'SYNC_PLAN',plan:'test'}))
 await assert.rejects(owner.queueServiceOperation(active.id,'SNAPSHOT',{kind:'CUSTOMER',id:user.id,key:'invalid-snapshot'}))
 const snapshot=await owner.operateCloudResource(user.id,command)
 assert.equal((await owner.operateCloudResource(user.id,command)).id,snapshot.id)
 const previousWrites=state.writes
 state.result={state:'UNKNOWN',code:'NO_REPLY'}
 await owner.runCloudOperation({id:snapshot.id})
 await owner.runCloudOperation({id:snapshot.id})
 assert.equal(state.writes,previousWrites+1)
 assert.equal((await get(snapshot.id)).status,'UNKNOWN')
 state.result={state:'DONE',code:'SNAPSHOT_READY'}
 await owner.runCloudOperation({id:snapshot.id})
 assert.equal((await get(snapshot.id)).status,'DONE')
 assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:active.id}})).powerState,'STOPPED')
 const upgrade=await paid(user,{kind:'hosting-addon',addon:'UPGRADE',toProductId:active.productId,serviceId:active.id})
 await db.hostingAction.create({data:{actor:'CUSTOMER',actorId:user.id,serviceId:active.id,kind:'UPGRADE',status:'DONE',idempotencyKey:'addon:order:'+upgrade.id}})
 const stale=await owner.operateCloudResource(user.id,{...command,command:'SYNC_PLAN',plan:'test',requestKey:'stale-plan'})
 const writesBefore=state.writes
 const changeUpgrade=status=>db.hostingAction.updateMany({where:{serviceId:active.id,idempotencyKey:'addon:order:'+upgrade.id},data:{status}})
 await changeUpgrade('WAITING')
 await owner.runCloudOperation({id:stale.id})
 const failedPlan=await get(stale.id)
 assert.equal(failedPlan.status,'FAILED')
 assert.equal(state.writes,writesBefore,'a withdrawn upgrade cannot dispatch')
 await changeUpgrade('DONE')
 const plan=await owner.operateCloudResource(user.id,{...command,command:'SYNC_PLAN',plan:'test',requestKey:'paid-plan'})
 assert.equal(plan.orderId,upgrade.id)
 await owner.runCloudOperation({id:plan.id})
 assert.equal((await get(plan.id)).status,'DONE')
 // The admin UI creates a fresh request key for every click. The paid order is still the same.
 const repeatedPlan=await owner.operateCloudResource(user.id,{...command,command:'SYNC_PLAN',plan:'test',requestKey:'same-paid-plan'})
 assert.equal(repeatedPlan.id,plan.id,'one completed maintenance command per paid upgrade')
 assert.equal(await db.hostingOperation.count({where:{orderId:upgrade.id,command:'SYNC_PLAN',status:'DONE'}}),1)
 await assert.rejects(load('src/modules/hosting/server/cloud-operations/commands.ts').retryCloudOperation(user.id,stale.id,failedPlan.version))
 assert.equal(state.writes,writesBefore+1)

 assert.equal(await db.walletTx.count({where:{userId:user.id}}),0)
 // Off/revocation/config changes are checked at dispatch, after enqueue.
 let rejectedIntent
 for(const kind of ['module','section','global','staff','automation','provider']){
  const item=await make(),intent=await owner.queueServiceOperation(item.id,'CREATE',kind==='staff'?{kind:'STAFF',id:user.id}:{}),before=state.writes
  if(kind==='module')state.enabled=false;if(kind==='section')state.allowed=false;if(kind==='global')state.denied=true;if(kind==='staff')state.staff=false;if(kind==='provider')await db.hostingProvider.update({where:{id:provider.id},data:{secret:credentials.encryptPanelCredential('changed')}})
  if(kind==='automation')await db.hostingProvider.update({where:{id:provider.id},data:{config:'{"autoOperations":false}'}})
  await owner.runCloudOperation({id:intent.id});assert.equal((await get(intent.id)).status,'FAILED');assert.equal(state.writes,before,kind+' prevents dispatch')
  state.enabled=state.allowed=state.staff=true;state.denied=false
  if(kind==='automation')await db.hostingProvider.update({where:{id:provider.id},data:{config:provider.config}})
  rejectedIntent=intent
 }
 const commands=load('src/modules/hosting/server/cloud-operations/commands.ts'),rejected=await get(rejectedIntent.id),passwordBefore=common.decode(rejected.snapshot).input.password
 await commands.retryCloudOperation(user.id,rejected.id,rejected.version);state.result={state:'DONE',code:'SYNTHETIC_RETRIED',resourceId:'retry-resource'};await owner.runCloudOperation({id:rejected.id});assert.equal((await get(rejected.id)).status,'DONE');assert.equal(common.decode((await get(rejected.id)).snapshot).input.password,passwordBefore)
 const uncertain=await owner.queueServiceOperation(service.id,'START',{kind:'CUSTOMER',id:user.id,key:'credential-recovery'});state.result=null;await owner.runCloudOperation({id:uncertain.id});await db.hostingProvider.update({where:{id:provider.id},data:{secret:credentials.encryptPanelCredential('rotated-key')}});await owner.runCloudOperation({id:uncertain.id});assert.equal((await get(uncertain.id)).status,'BLOCKED');const blocked=await get(uncertain.id),writes=state.writes;await commands.reconcileCloudOperation(user.id,blocked.id,blocked.version);state.result={state:'DONE',code:'SYNTHETIC_RUNNING',data:{powerState:'RUNNING'}};await owner.runCloudOperation({id:blocked.id});assert.equal((await get(blocked.id)).status,'DONE');assert.equal(state.writes,writes,'credential rotation recovery inspects, never repeats writes')
 await assertOperationHistory(user.id, 'service', service.id, uncertain.id, 'START', 'DONE', ['queued', 'dispatch', 'blocked', 'reconcile', 'inspect', 'result'])
 const unpaired = await db.hostingAction.create({ data: {
  serviceId: service.id, kind: 'START', actor: 'SYSTEM', idempotencyKey: 'cloud-result:historic-start-' + service.id,
 } })
 const history = load('src/modules/hosting/server/service-history.ts')
 assert.ok((await history.memberServiceHistory(user.id, service.id, null)).rows.some(row =>
  row.source === 'record' && row.id === String(unpaired.id)), 'unpaired historical completions stay visible')
 const rollbackService=await make(),auditOwner=load('src/platform/audit/server.ts'),originalAudit=auditOwner.auditSystemStrict;auditOwner.auditSystemStrict=async()=>{throw Error('synthetic audit outage')};try{await assert.rejects(owner.queueServiceOperation(rollbackService.id),/audit outage/)}finally{auditOwner.auditSystemStrict=originalAudit}assert.equal((await db.hostingService.findUniqueOrThrow({where:{id:rollbackService.id}})).status,'PENDING');assert.equal(await db.hostingOperation.count({where:{serviceId:rollbackService.id}}),0,'audit failure rolls back state, intent and queue together')
 await assert.rejects(owner.customerPowerOperation(999999,service.id,'START','request-0001'),/پیدا نشد/)
 // Registrar acceptance is not activation or expiry advancement; renew is applied once on confirmed results.
 register('JOKER');const joker=await db.hostingProvider.create({data:{name:prefix+' registrar',family:'REGISTRAR',driver:'JOKER',secret:credentials.encryptPanelCredential('synthetic-registry'),config:JSON.stringify({autoOperations:true,jokerMaxPrice:'30',jokerCurrency:'USD',nameservers:['ns1.example.invalid','ns2.example.invalid']})}});ids.providers.push(joker.id)
 const tld=await db.domainTld.create({data:{suffix:'test'+Date.now(),registrarId:joker.id,registerMinor:100n,renewMinor:100n}});ids.tlds.push(tld.id)
 const order=await paid(user,{kind:'domain',jokerContact:'COCO-1234'}),domain=await db.domain.create({data:{userId:user.id,tldId:tld.id,name:prefix+'.com',orderId:order.id,renewMinor:100n}});ids.domains.push(domain.id)
 const registration=await owner.queueDomainOperation(domain.id,order.id,'REGISTER');state.result={state:'PENDING',code:'REGISTRY_PENDING',reference:'proc-1'};await owner.runCloudOperation({id:registration.id})
 assert.equal((await db.domain.findUniqueOrThrow({where:{id:domain.id}})).status,'PENDING');await assert.rejects(db.domain.updateMany({where:{id:domain.id,status:'PENDING'},data:{status:'CANCELLED'}}),/cloud operation is unresolved/)
 const expiry=new Date(Date.now()+370*86400000).toISOString();state.result={state:'DONE',code:'REGISTRY_CONFIRMED',data:{expiresAt:expiry}};await owner.runCloudOperation({id:registration.id});assert.equal((await db.domain.findUniqueOrThrow({where:{id:domain.id}})).expiresAt.toISOString(),expiry)
 const renewalOrder=await paid(user,{kind:'domain-renewal',domainId:domain.id,years:1}),renewal=await owner.queueDomainOperation(domain.id,renewalOrder.id,'RENEW');state.result={state:'PENDING',code:'REGISTRY_PENDING',reference:'proc-2'};await owner.runCloudOperation({id:renewal.id});assert.equal((await db.domain.findUniqueOrThrow({where:{id:domain.id}})).expiresAt.toISOString(),expiry)
 const extended=new Date(expiry);extended.setUTCFullYear(extended.getUTCFullYear()+1);state.result={state:'DONE',code:'REGISTRY_CONFIRMED',data:{expiresAt:extended.toISOString()}};await owner.runCloudOperation({id:renewal.id});await owner.runCloudOperation({id:renewal.id});assert.equal((await db.domain.findUniqueOrThrow({where:{id:domain.id}})).expiresAt.toISOString(),extended.toISOString())
 const { queueNameserverOperation } = load('src/modules/hosting/server/cloud-operations/domain-nameserver-intents.ts')
 const { requestNameservers } = load('src/modules/hosting/server/domain-nameservers.ts')
 const nsTarget = ['dns1.example.invalid', 'dns2.example.invalid']
 const dns = await requestNameservers(user.id, domain.id, nsTarget)
 const beforeDns = await db.domain.findUniqueOrThrow({where:{id:domain.id}})
 const queued = await Promise.all([queueNameserverOperation(dns.requestId, user.id), queueNameserverOperation(dns.requestId, user.id)])
 assert.equal(queued[0].id, queued[1].id)
 const operationId = queued[0].id
 const persisted = await get(operationId)
 assert.equal(persisted.nameserverActionId, dns.requestId)
 assert.equal(persisted.orderId, null)
 assert.deepEqual(common.decode(persisted.snapshot).input.nameservers, nsTarget)
 assert.equal(await db.backgroundJob.count({where:{dedupeKey:'hosting-operation:'+operationId+':1'}}),1)
 await assert.rejects(requestNameservers(user.id, domain.id, ['later1.example.invalid', 'later2.example.invalid']), /تعیین تکلیف/)
 const beforeDnsWrites = state.writes
 state.result = { state:'UNKNOWN', code:'REGISTRY_DNS_UNKNOWN' }
 await owner.runCloudOperation({id:operationId})
 const unknownDns = await get(operationId)
 assert.equal(unknownDns.status, 'UNKNOWN')
 assert.equal((await db.domain.findUniqueOrThrow({where:{id:domain.id}})).nameservers,beforeDns.nameservers)
 assert.equal((await db.domainAction.findUniqueOrThrow({where:{id:dns.requestId}})).status,'WAITING')
 await commands.reconcileCloudOperation(user.id, operationId, unknownDns.version)
 state.result = { state:'DONE', code:'REGISTRY_DNS_CONFIRMED', resourceId: domain.name, data:{nameservers:nsTarget} }
 await owner.runCloudOperation({id:operationId});await owner.runCloudOperation({id:operationId})
 assert.equal(state.writes, beforeDnsWrites + 1, 'uncertain DNS work only reconciles by reads')
 assert.equal((await get(operationId)).status,'DONE')
 const configured = await db.domain.findUniqueOrThrow({where:{id:domain.id}})
 assert.deepEqual(JSON.parse(configured.nameservers),nsTarget)
 assert.equal(configured.expiresAt.toISOString(),extended.toISOString())
 assert.equal((await db.domainAction.findUniqueOrThrow({where:{id:dns.requestId}})).status,'DONE')
 const nameserverNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'cloud-result:' + operationId } })
 assert.equal(nameserverNotice.userId, user.id)
 assert.equal(nameserverNotice.titleEn, 'Registrar nameservers updated')
 assert.equal(nameserverNotice.bodyEn, `The registrar confirmed the nameserver change for ${domain.name}.`)
 assert.equal(nameserverNotice.bodyFa, `ثبت‌کننده تغییر نیم‌سرورهای ${domain.name} را تأیید کرد.`)
 assert.equal(nameserverNotice.href, '/cloud/dashboard/domains/' + domain.id)
 assert.equal(await db.backgroundJob.count({ where: { dedupeKey: { in: ['sms', 'email', 'push'].map(channel => `notification:${nameserverNotice.id}:${channel}`) } } }), 0)
 const { deliverInboxCopy } = load('src/modules/notifications/server/inbox.ts')
 for (const channel of ['sms', 'email', 'push']) {
  assert.deepEqual(await deliverInboxCopy(nameserverNotice.id, channel), { skipped: 'channel-not-selected' })
 }
 await assertOperationHistory(user.id, 'domain', domain.id, registration.id, 'REGISTER', 'DONE', ['queued', 'dispatch', 'inspect', 'result'])
 await assertOperationHistory(user.id, 'domain', domain.id, renewal.id, 'RENEW', 'DONE', ['queued', 'dispatch', 'inspect', 'result'])
 await assertOperationHistory(user.id, 'domain', domain.id, operationId, 'SET_NAMESERVERS', 'DONE', ['queued', 'dispatch', 'reconcile', 'inspect', 'result'])
 console.log('Joker DNS: accepted operation remains pending until evidence, frozen request cannot be replaced, timeout reconciles with one write and one notice')
 // Starting in a previously billed stopped hour adds only the exact running-rate difference once.
 const now=new Date(),hour=new Date(Math.floor(now.getTime()/3600000)*3600000)
 await db.walletAccount.create({data:{userId:user.id,currency:'IRR',balanceMinor: 1000n * 10n}})
 const hourly=await db.hostingService.create({data:{userId:user.id,productId:product.id,providerId:provider.id,label:prefix,cycle:'HOURLY',priceMinor:100n,stoppedHourlyMinor:20n}})
 const hourlyCreate=await owner.queueServiceOperation(hourly.id)
 state.result={state:'DONE',code:'SERVER_CREATED',resourceId:'hourly-owned',data:{powerState:'STOPPED'}}
 await owner.runCloudOperation({id:hourlyCreate.id})
 await db.hostingService.update({where:{id:hourly.id},data:{startedAt:hour,chargedUntil:hour}})
 const startActor={kind:'CUSTOMER',id:user.id,key:'paid-hour-start'}
 const hourlyStart=await owner.queueServiceOperation(hourly.id,'START',startActor)
 assert.equal((await owner.queueServiceOperation(hourly.id,'START',startActor)).id,hourlyStart.id)
 assert.equal((await db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:user.id,currency:'IRR'}}})).balanceMinor / 10n,900n)
 assert.equal((await db.hostingUsageCharge.findFirstOrThrow({where:{serviceId:hourly.id}})).amountMinor,100n)
 assert.equal(await db.walletTx.count({where:{userId:user.id}}),2,'one stopped-hour debit plus one running difference, despite repeats')
 await checkFixedTermProviderResult(user, make)
 const terminating = await make()
 const createTerminating = await owner.queueServiceOperation(terminating.id)
 state.result = { state: 'DONE', code: 'SYNTHETIC_PROVISIONED', resourceId: 'terminating-' + terminating.id, data: { powerState: 'RUNNING' } }
 assert.deepEqual(await owner.runCloudOperation({ id: createTerminating.id }), { status: 'DONE' })
 const pendingAddon = await db.hostingAction.create({ data: {
  serviceId: terminating.id, actor: 'CUSTOMER', actorId: user.id, kind: 'TRAFFIC', status: 'WAITING',
 } })
 const termination = await owner.queueServiceOperation(terminating.id, 'TERMINATE', { kind: 'STAFF', id: user.id, key: 'test-termination' })
 assert.equal((await db.hostingAction.findUniqueOrThrow({ where: { id: pendingAddon.id } })).status, 'WAITING')
 state.result = { state: 'DONE', code: 'SYNTHETIC_TERMINATED', data: { powerState: 'STOPPED' } }
 assert.deepEqual(await owner.runCloudOperation({ id: termination.id }), { status: 'DONE' })
 assert.equal((await db.hostingService.findUniqueOrThrow({ where: { id: terminating.id } })).status, 'TERMINATED')
 assert.equal((await db.hostingAction.findUniqueOrThrow({ where: { id: pendingAddon.id } })).status, 'FAILED')
 const erased=await make(),erasureOp=await owner.queueServiceOperation(erased.id),financial=load('src/modules/identity/server/erasure/financial.ts');await db.$transaction(tx=>financial.eraseFinancialIdentity(tx,user.id),{timeout:15000});assert.equal((await get(erasureOp.id)).code,'ACCOUNT_ERASED');assert.equal(credentials.decryptPanelCredential((await get(op.id)).snapshot),'{"erased":true}');await owner.runCloudOperation({id:erasureOp.id})
 console.log('Cloud operations: encrypted frozen intents, exclusive dispatch, unknown-read-only recovery, DB/manual fences, authority, one settlement, zero wallet side effects, domain expiry, erasure verified')
}
main().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(async()=>{try{
 const ops=await db.hostingOperation.findMany({where:{providerId:{in:ids.providers}},select:{id:true}}),opIds=ops.map(o=>o.id)
 await db.backgroundJob.deleteMany({where:{OR:opIds.map(id=>({dedupeKey:{startsWith:'hosting-operation:'+id+':'}}))}})
 await db.auditLog.deleteMany({where:{targetType:'hosting-operation',targetId:{in:opIds}}})
 await db.hostingOperation.deleteMany({where:{id:{in:opIds}}});await db.userNotification.deleteMany({where:{userId:{in:ids.users}}})
 await db.hostingUsageCharge.deleteMany({where:{userId:{in:ids.users}}});await db.hostingService.deleteMany({where:{userId:{in:ids.users}}});await db.walletTx.deleteMany({where:{userId:{in:ids.users}}});await db.walletAccount.deleteMany({where:{userId:{in:ids.users}}});await db.domain.deleteMany({where:{id:{in:ids.domains}}});await db.domainTld.deleteMany({where:{id:{in:ids.tlds}}});await db.invoice.deleteMany({where:{orderId:{in:ids.orders}}});await db.order.deleteMany({where:{id:{in:ids.orders}}});await db.hostingProduct.deleteMany({where:{id:{in:ids.products}}});await db.hostingProvider.deleteMany({where:{id:{in:ids.providers}}});await db.user.deleteMany({where:{id:{in:ids.users}}})
 }finally{await db.$disconnect()}})
