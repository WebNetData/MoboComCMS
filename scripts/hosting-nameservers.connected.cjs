// Owned PostgreSQL, synthetic domains and a deterministic DNS resolver. No registrar requests.
const assert = require('node:assert/strict')
const { randomBytes, randomUUID } = require('node:crypto')
const { NextRequest, NextResponse } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

const db = new PrismaClient()
process.env.PANEL_CREDENTIAL_KEY = randomBytes(32).toString('hex')
const tag = 'dns-fixture-' + randomUUID()
const name = tag + '.com'
const base = 'http://localhost:3000'
const state = { user: null, staff: null, allowed: true, failAudit: false, answer: [], lookups: 0 }
const observation = { enabled: true, rateAllowed: true, rateCalls: [], reads: 0, status: 'matches', duringRead: null }
const jokerDelegation = ['C.NS.JOKER.COM.', 'a.ns.joker.com', 'b.ns.joker.com']
const active = ['old1.example.invalid', 'old2.example.invalid']
const desired = ['next1.example.invalid', 'next2.example.invalid']
const replacement = ['other1.example.invalid', 'other2.example.invalid']
const request = (path, body, origin = base) => new NextRequest(base + path, {
  method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify(body),
})
const load = source({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': {
    isModuleEnabled: async () => observation.enabled,
    moduleGuard: async () => observation.enabled ? null : NextResponse.json({ error: 'fixture module disabled' }, { status: 503 }),
  },
  '@/modules/identity/server/access': {
    requireUser: async () => state.user,
    requirePerm: async (_request, permission) => {
      assert.equal(permission, 'hosting.manage')
      return state.staff
    },
  },
  '@/modules/account/server/section-access': { userOpensSection: async () => state.allowed },
  '@/modules/account/server/maintenance-access': { sectionClosedFor: async () => false },
  '@/platform/http/rate-limit': { rateLimitStrict: async (...args) => {
    observation.rateCalls.push(args)
    return { ok: observation.rateAllowed }
  } },
  './drivers/joker-operations': { observeJokerDnsRecord: async (connection, domain, change) => {
    observation.reads++
    observation.input = { connection, domain, change }
    await observation.duringRead?.()
    return observation.status
  } },
  'node:dns/promises': { Resolver: class {
    async resolveNs(domain) {
      state.lookups++
      assert.equal(domain, name + '.')
      if (!state.answer) throw Error('synthetic DNS failure')
      return state.answer
    }
    cancel() {}
  } },
})
const audit = load('src/platform/audit/server.ts')
const auditStrict = audit.auditAdminStrict
audit.auditAdminStrict = (...args) => {
  if (state.failAudit) throw Error('synthetic audit failure')
  return auditStrict(...args)
}
const { GET_domain, POST_domain, GET_admin_domains, POST_admin_domains } = load('src/modules/hosting/server/domain-http.ts')
const { requestNameservers } = load('src/modules/hosting/server/domain-nameservers.ts')
const { binding, encode } = load('src/modules/hosting/server/cloud-operations/common.ts')
const { encryptPanelCredential } = load('src/modules/providers/server/panel-credentials.ts')

let operator, owner, stranger, tld, id, registrar
async function main() {
  const make = (suffix, role) => db.user.create({ data: { email: tag + suffix + '@example.invalid', passwordHash: 'fixture', role } })
  operator = await make('-staff', 'ADMIN')
  owner = await make('', 'CUSTOMER')
  stranger = await make('-stranger', 'CUSTOMER')
  tld = await db.domainTld.create({ data: { suffix: tag, registerMinor: 100n, renewMinor: 100n } })
  const domain = await db.domain.create({ data: {
    name, userId: owner.id, tldId: tld.id, status: 'ACTIVE', renewMinor: 100n, nameservers: JSON.stringify(active),
    registeredAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000),
  } })
  id = domain.id
  const path = '/api/hosting/domains/' + id
  const params = { params: Promise.resolve({ id: String(id) }) }
  const send = (action, origin = base) => POST_domain(request(path, action, origin), params)
  const get = async () => (await (await GET_domain(new NextRequest(base + path), params)).json()).domain
  const complete = (actionId, origin = base, note = '') => POST_admin_domains(request('/api/admin/hosting/domains', { op: 'complete-task', id: actionId, note }, origin))
  assert.equal((await send({ action: 'check-nameservers' })).status, 401)
  state.user = stranger
  assert.equal((await send({ action: 'check-nameservers' })).status, 404)
  assert.equal((await send({ action: 'nameservers', nameservers: desired })).status, 404)
  assert.equal(state.lookups, 0)
  state.user = owner
  state.allowed = false
  assert.equal((await send({ action: 'check-nameservers' })).status, 403)
  state.allowed = true
  assert.equal((await send({ action: 'nameservers', nameservers: desired }, '')).status, 403)
  assert.equal((await send({ action: 'nameservers', nameservers: ['192.0.2.1', '192.0.2.2'] })).status, 400)
  const results = await Promise.all(Array.from({ length: 4 }, () => requestNameservers(owner.id, id, desired)))
  assert.equal(new Set(results.map(result => result.requestId)).size, 1)
  const first = results[0].requestId
  const original = (await get()).dns
  assert.deepEqual(original.recorded, active)
  assert.deepEqual(original.pending.nameservers, desired)
  assert.equal(original.pending.id, first)
  state.answer = ['NEXT2.example.invalid.', 'next1.example.invalid', 'next1.example.invalid.']
  const response = await send({ action: 'check-nameservers', hostname: 'other.invalid' })
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const checked = await response.json()
  assert.deepEqual(checked.nameservers, desired)
  assert.equal(checked.matches, true)
  assert.equal(checked.comparedWith, 'pending')
  assert.deepEqual((await get()).dns, original, 'A matching DNS reply leaves task state and recorded setup untouched')
  state.answer = null
  assert.equal((await send({ action: 'check-nameservers' })).status, 503)
  const second = await requestNameservers(owner.id, id, replacement)
  const retired = await db.domainAction.findUniqueOrThrow({ where: { id: first } })
  assert.equal(retired.status, 'SUPERSEDED')
  assert.deepEqual(JSON.parse(retired.nameserverTarget), desired)
  assert.equal((await complete(second.requestId)).status, 403)
  state.staff = { id: operator.id, email: operator.email, role: 'ADMIN' }
  assert.equal((await complete(second.requestId, 'https://foreign.invalid')).status, 403)
  assert.equal((await complete(first)).status, 409)
  state.failAudit = true
  await assert.rejects(complete(second.requestId), /synthetic audit failure/)
  state.failAudit = false
  assert.deepEqual((await get()).dns.recorded, active)
  const staffNote = 'Synthetic note for the owner'
  const completed = await Promise.all([complete(second.requestId, base, staffNote), complete(second.requestId, base, staffNote)])
  assert.deepEqual(completed.map(result => result.status).sort(), [200, 409])
  assert.deepEqual((await get()).dns, { recorded: replacement, pending: null })
  assert.equal(await db.auditLog.count({ where: { targetId: String(second.requestId), action: 'hosting.domain.task', actorUserId: operator.id } }), 1)
  const notice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'domain:' + id + ':task:' + second.requestId } })
  assert.equal(notice.userId, owner.id)
  assert.equal(notice.href, '/dashboard/domains/' + id)
  assert.equal(notice.titleEn, 'Nameserver change recorded')
  assert.equal(notice.bodyEn, `A specialist confirmed that the nameservers for ${name} were applied.`)
  assert.ok(!JSON.stringify(notice).includes(staffNote))
  assert.equal(await db.domainAction.count({ where: { domainId: id, actorId: operator.id, kind: 'NOTE', detail: staffNote } }), 1)
  assert.equal((await requestNameservers(owner.id, id, [...replacement].reverse())).requestId, null)
  state.answer = active
  const mismatch = await (await send({ action: 'check-nameservers' })).json()
  assert.equal(mismatch.matches, false)
  assert.equal(mismatch.comparedWith, 'recorded')
  console.log('Domain nameservers: same-origin authorization, concurrent replay, superseded history, DNS comparison, audit rollback and one staff confirmation passed.')

  const change = { operation: 'replace', type: 'A', label: 'WWW', expected: { value: '192.0.2.1' }, proposed: { value: '192.0.2.2', ttl: 600 } }
  const record = (payload = change, origin = base) => send({ action: 'dns-record', change: payload }, origin)
  const review = (requestId, decision, note = '', origin = base) => POST_admin_domains(request('/api/admin/hosting/domains',
    { op: 'review-dns-record', id: requestId, decision, note }, origin))
  state.user = stranger
  assert.equal((await record()).status, 404)
  state.user = owner
  assert.equal((await record(change, 'https://foreign.invalid')).status, 403)
  state.allowed = false
  assert.equal((await record()).status, 403)
  state.allowed = true
  assert.equal((await record({ ...change, label: domain.name + '.' })).status, 400)
  const concurrentRecords = await Promise.all(Array.from({ length: 4 }, () => record()))
  assert.ok(concurrentRecords.every(item => item.status === 200 && item.headers.get('cache-control') === 'private, no-store'))
  const recordIds = await Promise.all(concurrentRecords.map(async item => (await item.json()).requestId))
  assert.equal(new Set(recordIds).size, 1)
  const recordId = recordIds[0]
  assert.equal((await record({ ...change, label: 'other' })).status, 409)
  const pendingDomain = await get()
  assert.deepEqual(pendingDomain.pendingDnsRecord.change, { ...change, label: 'www' })
  assert.equal(pendingDomain.actions.find(action => action.id === recordId).dnsRecordChange.label, 'www')
  const staffList = await GET_admin_domains(new NextRequest(base + '/api/admin/hosting/domains?status=TASKS'))
  assert.equal(staffList.status, 200)
  assert.equal((await staffList.json()).domains.find(item => item.id === id).pendingDnsRecord.id, recordId)
  await checkDnsObservation(recordId, first, pendingDomain.pendingDnsRecord.change)
  state.staff = null
  assert.equal((await review(recordId, 'applied')).status, 403)
  state.staff = { id: operator.id, email: operator.email, role: 'ADMIN' }
  assert.equal((await review(recordId, 'applied', '', '')).status, 403)
  assert.equal((await review(recordId, 'rejected')).status, 400)
  state.failAudit = true
  await assert.rejects(review(recordId, 'applied'), /synthetic audit failure/)
  state.failAudit = false
  assert.equal((await get()).pendingDnsRecord.id, recordId)
  const recordReviews = await Promise.all([review(recordId, 'applied'), review(recordId, 'applied')])
  assert.deepEqual(recordReviews.map(result => result.status).sort(), [200, 409])
  assert.equal((await get()).pendingDnsRecord, null)
  assert.equal(await db.auditLog.count({ where: { targetId: String(recordId), action: 'hosting.domain.dns-record.review' } }), 1)
  const appliedNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'domain:' + id + ':task:' + recordId } })
  assert.equal(appliedNotice.userId, owner.id)
  assert.equal(appliedNotice.href, '/dashboard/domains/' + id)
  assert.equal(appliedNotice.bodyFa, name)
  assert.equal(appliedNotice.bodyEn, `The DNS record change for ${name} was recorded.`)
  const removal = await (await record({ ...change, operation: 'remove', proposed: null })).json()
  assert.equal((await review(removal.requestId, 'rejected', 'مقدار فعلی مطابقت ندارد')).status, 200)
  const rejected = (await get()).actions.find(action => action.id === removal.requestId)
  assert.equal(rejected.status, 'FAILED')
  assert.equal(rejected.dnsRecordNote, 'مقدار فعلی مطابقت ندارد')
  const rejectedNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'domain:' + id + ':task:' + removal.requestId } })
  assert.equal(rejectedNotice.userId, owner.id)
  assert.equal(rejectedNotice.href, '/dashboard/domains/' + id)
  assert.equal(rejectedNotice.bodyFa, `${name} · مقدار فعلی مطابقت ندارد`)
  assert.equal(rejectedNotice.bodyEn, `The DNS record request for ${name} was rejected. · مقدار فعلی مطابقت ندارد`)
  assert.deepEqual((await get()).dns.recorded, replacement)
  const verified = await (await record({ ...change, operation: 'add', expected: null })).json()
  const verifiedEvidence = await checkVerifiedDnsRecord(verified.requestId)
  const addition = await (await record({ ...change, operation: 'add', expected: null })).json()
  const history = (cursor = null) => GET_domain(new NextRequest(base + path + '?view=history' + (cursor ? '&cursor=' + cursor : '')), params)
  const auth = await db.domainAction.create({ data: {
    domainId: id, actorId: owner.id, actor: 'CUSTOMER', kind: 'AUTHCODE', status: 'WAITING', detail: 'private-transfer-fixture',
  } })
  await db.domainAction.createMany({ data: Array.from({ length: 25 }, (_, index) => ({
    domainId: id, actor: 'SYSTEM', kind: 'NOTE', detail: 'History fixture ' + index,
    createdAt: new Date(+auth.createdAt + 1000),
  })) })
  const proof = await db.hostingOperation.findFirstOrThrow({ where: { domainId: id, command: 'REGISTER' } })
  const verifiedAt = new Date(+auth.createdAt + 2000)
  await db.auditLog.createMany({ data: [
    { actorUserId: operator.id, actorEmail: operator.email, targetType: 'hosting-operation', targetId: proof.id,
      action: 'hosting.operation.inspect', createdAt: verifiedAt, metadata: 'private-audit-fixture' },
    { actorUserId: operator.id, actorEmail: operator.email, targetType: 'hosting-operation', targetId: proof.id,
      action: 'hosting.operation.reconcile', createdAt: new Date(+verifiedAt + 1000) },
  ] })
  const beforeHistory = [state.lookups, observation.reads, await db.backgroundJob.count()]
  const stages = (operation, before = null) => GET_domain(new NextRequest(base + path + '?view=operation-history&operation='
    + encodeURIComponent(operation) + (before ? '&before=' + before : '')), params)
  await db.auditLog.createMany({ data: Array.from({ length: 20 }, (_, index) => ({
    actorUserId: operator.id, actorEmail: operator.email, targetType: 'hosting-operation', targetId: proof.id,
    action: index === 19 ? 'hosting.operation.private-action' : 'hosting.operation.result', metadata: 'private-audit-fixture',
  })) })
  assert.equal((await get()).pendingAuthCode, true, 'An older waiting transfer stays visible after twenty new entries')
  assert.equal((await history('invalid')).status, 400)
  assert.equal((await stages('not-owned')).status, 404)
  assert.equal((await stages(proof.id, '99999999999')).status, 400)
  const stageResponse = await stages(proof.id)
  assert.equal(stageResponse.headers.get('cache-control'), 'private, no-store')
  const firstStages = await stageResponse.json()
  assert.equal(firstStages.rows.length, 20)
  assert.ok(firstStages.next > 0)
  const moreStages = await (await stages(proof.id, firstStages.next)).json()
  assert.deepEqual(moreStages.rows.map(row => row.stage), ['hosting.operation.inspect'])
  assert.equal(moreStages.next, null)
  assert.doesNotMatch(JSON.stringify([...firstStages.rows, ...moreStages.rows]), /private-audit-fixture|private-action|actorEmail/)
  const ownRows = []
  let cursor
  do {
    const response = await history(cursor)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    const result = await response.json()
    assert.ok(result.rows.length <= 20)
    assert.doesNotMatch(JSON.stringify(result), /private-transfer-fixture|private-audit-fixture|fixture-secret|encv1:/)
    ownRows.push(...result.rows)
    cursor = result.next
  } while (cursor)
  assert.ok(ownRows.length > 25)
  assert.equal(new Set(ownRows.map(row => row.source + ':' + row.id)).size, ownRows.length)
  assert.equal(ownRows.find(row => row.id === proof.id).verificationStartedAt, verifiedAt.toISOString())
  assert.equal(ownRows.find(row => row.id === String(removal.requestId)).dnsRecordNote, 'مقدار فعلی مطابقت ندارد')
  assert.deepEqual(ownRows.find(row => row.id === String(verified.requestId)).dnsRecordEvidence, verifiedEvidence)
  assert.equal(ownRows.find(row => row.id === String(recordId)).dnsRecordEvidence, undefined)
  assert.equal(ownRows.find(row => row.id === String(auth.id)).detail, undefined)
  assert.deepEqual([state.lookups, observation.reads, await db.backgroundJob.count()], beforeHistory)
  state.user = stranger
  assert.equal((await history()).status, 404)
  assert.equal((await stages(proof.id)).status, 404)
  state.user = owner
  await db.domain.update({ where: { id }, data: { userId: stranger.id } })
  state.user = stranger
  const reassigned = await get()
  assert.equal(reassigned.pendingDnsRecord, null)
  assert.ok(reassigned.actions.every(action => action.kind !== 'DNS_RECORD'))
  const reassignedHistory = []
  cursor = null
  do {
    const result = await (await history(cursor)).json()
    reassignedHistory.push(...result.rows)
    cursor = result.next
  } while (cursor)
  assert.ok(reassignedHistory.every(row => row.kind !== 'DNS_RECORD'))
  state.user = owner
  assert.equal((await history()).status, 404)
  state.user = stranger
  assert.equal((await review(addition.requestId, 'applied')).status, 409)
  assert.equal((await review(addition.requestId, 'rejected', 'مالک عوض شد')).status, 200)
  assert.equal(await db.userNotification.count({ where: { userId: stranger.id, dedupeKey: 'domain:' + id + ':task:' + addition.requestId } }), 0)
  assert.equal(await db.domainAction.count({ where: { domainId: id, kind: 'NOTE', detail: 'مالک عوض شد' } }), 0)
  console.log('DNS records: tenant ownership, request and review races, audit rollback, rejection and history passed.')
}

async function checkDnsObservation(recordId, nameserverId, change) {
  const path = '/api/admin/hosting/domains'
  const observe = (origin = base, actionId = recordId) => POST_admin_domains(request(path, {
    op: 'observe-dns-record', id: actionId, domain: 'other.invalid', change: { label: 'untrusted' },
  }, origin))
  const readStatus = async status => {
    const response = await observe()
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(await response.json(), { status })
  }
  const staff = state.staff
  const countBeforeDenials = observation.rateCalls.length
  const lookupsBeforeDenials = state.lookups
  state.staff = null
  assert.equal((await observe()).status, 403)
  state.staff = staff
  assert.equal((await observe('')).status, 403)
  assert.equal((await observe('https://foreign.invalid')).status, 403)
  assert.equal(observation.rateCalls.length, countBeforeDenials)
  observation.rateAllowed = false
  assert.equal((await observe()).status, 429)
  assert.deepEqual(observation.rateCalls.at(-1), [`domains:observe-dns-record:${operator.id}`, 6, 60_000])
  observation.rateAllowed = true
  observation.enabled = false
  assert.equal((await observe()).status, 503)
  observation.enabled = true
  assert.equal((await observe(base, nameserverId)).status, 404)
  assert.equal((await observe()).status, 409, 'Registration proof is required before a network read')
  assert.equal(state.lookups, lookupsBeforeDenials)
  assert.equal(observation.reads, 0)

  registrar = await db.hostingProvider.create({ data: {
    name: tag, family: 'REGISTRAR', driver: 'JOKER', url: 'https://registrar.invalid',
    username: 'fixture-staff', secret: encryptPanelCredential('fixture-secret'), config: '{"autoOperations":true}',
  } })
  await db.domainTld.update({ where: { id: tld.id }, data: { registrarId: registrar.id } })
  const operationId = randomUUID()
  await db.hostingOperation.create({ data: {
    id: operationId, key: tag, providerId: registrar.id, domainId: id, command: 'REGISTER', status: 'DONE',
    snapshot: encode({
      input: { operationId, action: 'REGISTER', domainId: id, name }, connection: { driver: 'JOKER', config: {} },
      binding: binding(registrar), ownerId: owner.id, expected: 'PENDING', actor: 'SYSTEM',
    }),
  } })
  const snapshot = () => Promise.all([
    db.domain.findUniqueOrThrow({ where: { id } }),
    db.domainAction.findMany({ where: { domainId: id }, orderBy: { id: 'asc' } }),
    db.hostingOperation.findMany({ where: { domainId: id }, orderBy: { id: 'asc' } }),
    db.auditLog.count({ where: { actorUserId: { in: [operator.id, owner.id, stranger.id] } } }),
    db.userNotification.count({ where: { userId: { in: [operator.id, owner.id, stranger.id] } } }),
    db.backgroundJob.count(),
  ])
  const beforeReads = await snapshot()
  state.answer = jokerDelegation.slice(0, 2)
  await readStatus('unavailable')
  assert.equal(observation.reads, 0, 'Partial delegation does not reach the provider')
  state.answer = jokerDelegation
  for (const status of ['matches', 'differs', 'unavailable']) {
    observation.status = status
    await readStatus(status)
  }
  assert.equal(observation.reads, 3)
  assert.deepEqual(observation.input, {
    connection: { driver: 'JOKER', url: 'https://registrar.invalid', username: 'fixture-staff', secret: 'fixture-secret', config: { autoOperations: true } },
    domain: name, change,
  })
  observation.status = 'matches'
  observation.duringRead = () => { state.answer = replacement }
  await readStatus('unavailable')
  observation.duringRead = null
  state.answer = jokerDelegation
  assert.deepEqual(await snapshot(), beforeReads, 'Observations leave persisted domain state, history, audit, notices and jobs unchanged')

  const domainChange = data => db.domain.update({ where: { id }, data })
  const actionChange = data => db.domainAction.update({ where: { id: recordId }, data })
  const providerChange = data => db.hostingProvider.update({ where: { id: registrar.id }, data })
  for (const [invalidate, restore] of [
    [() => domainChange({ userId: stranger.id }), () => domainChange({ userId: owner.id })],
    [() => actionChange({ status: 'DONE' }), () => actionChange({ status: 'WAITING' })],
    [() => providerChange({ username: 'changed' }), () => providerChange({ username: registrar.username })],
  ]) {
    observation.duringRead = invalidate
    assert.equal((await observe()).status, 409, 'A concurrent change discards the provider result')
    observation.duringRead = null
    const previousReads = observation.reads
    assert.equal((await observe()).status, 409, 'An already stale request never reaches the provider')
    assert.equal(observation.reads, previousReads)
    await restore()
  }
  observation.duringRead = () => {
    observation.enabled = false
    throw new Error('synthetic provider failure during module shutdown')
  }
  assert.equal((await observe()).status, 404)
  observation.enabled = true
  observation.duringRead = null
  console.log('Staff DNS evidence: authorization, actor rate key, delegation, private responses, stale reads and PostgreSQL read-only state passed.')
}

async function checkVerifiedDnsRecord(recordId) {
  const confirm = (origin = base, evidence = { source: 'JOKER', checkedAt: '2000-01-01T00:00:00.000Z' }) => POST_admin_domains(request('/api/admin/hosting/domains', {
    op: 'confirm-dns-record', id: recordId, note: 'fixture verified', evidence,
  }, origin))
  const readRecord = () => db.domainAction.findUniqueOrThrow({ where: { id: recordId } })
  const staff = state.staff
  const initialReads = observation.reads
  state.staff = null
  assert.equal((await confirm()).status, 403)
  state.staff = staff
  assert.equal((await confirm('https://foreign.invalid')).status, 403)
  observation.rateAllowed = false
  assert.equal((await confirm()).status, 429)
  observation.rateAllowed = true
  assert.equal(observation.reads, initialReads)
  const waiting = await readRecord()
  for (const status of ['differs', 'unavailable']) {
    observation.status = status
    assert.equal((await confirm()).status, 409)
    assert.deepEqual(await readRecord(), waiting)
  }
  observation.status = 'matches'
  observation.duringRead = () => db.hostingProvider.update({ where: { id: registrar.id }, data: { username: 'stale-confirmation' } })
  assert.equal((await confirm()).status, 409)
  observation.duringRead = null
  await db.hostingProvider.update({ where: { id: registrar.id }, data: { username: registrar.username } })
  assert.deepEqual(await readRecord(), waiting)
  state.failAudit = true
  await assert.rejects(confirm(), /synthetic audit failure/)
  state.failAudit = false
  assert.deepEqual(await readRecord(), waiting)
  assert.equal(await db.userNotification.count({ where: { dedupeKey: `domain:${id}:task:${recordId}` } }), 0)
  const start = Date.now()
  const responses = await Promise.all([confirm(), confirm()])
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409])
  const done = await readRecord()
  assert.equal(done.status, 'DONE')
  const evidence = JSON.parse(done.detail).evidence
  assert.equal(evidence.source, 'JOKER')
  assert.ok(Date.parse(evidence.checkedAt) >= start && Date.parse(evidence.checkedAt) <= done.finishedAt.getTime())
  assert.equal(await db.auditLog.count({ where: { targetId: String(recordId), action: 'hosting.domain.dns-record.review' } }), 1)
  assert.equal(await db.userNotification.count({ where: { dedupeKey: `domain:${id}:task:${recordId}`, userId: owner.id } }), 1)
  console.log('DNS provider confirmation: denied requests, stale and differing reads, rollback, server evidence and concurrent confirmation passed.')
  return evidence
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    if (operator) await db.auditLog.deleteMany({ where: { actorUserId: operator.id } })
    if (owner) await db.userNotification.deleteMany({ where: { userId: { in: [owner.id, ...(stranger ? [stranger.id] : [])] } } })
    if (id) await db.hostingOperation.deleteMany({ where: { domainId: id } })
    if (id) await db.domain.delete({ where: { id } })
    if (tld) await db.domainTld.delete({ where: { id: tld.id } })
    if (registrar) await db.hostingProvider.delete({ where: { id: registrar.id } })
    await db.user.deleteMany({ where: { id: { in: [operator?.id, owner?.id, stranger?.id].filter(Boolean) } } })
  } finally {
    await db.$disconnect()
  }
})
