const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
module.exports = async function heartbeatScenarios(h) {
  const { prisma, load, admin, secondAdmin, limitedEditor, bank, sources, clock } = h
  const { NextRequest } = require('next/server')
  const { saveSmsSource } = load('src/modules/billing/server/pay/sms/admin.ts')
  const { configureSmsHeartbeat, receiveSmsHeartbeat } = load('src/modules/billing/server/pay/sms/heartbeat.ts')
  const { POST_smsHeartbeat } = load('src/modules/billing/server/http/pay-sms.ts')
  const { payAdminHttp } = load('src/modules/billing/server/http/pay.ts')
  const { transferMonitor } = load('src/modules/billing/server/pay/transfer-operations/monitor.ts')
  const settings = { label: 'Synthetic heartbeat source', bankAccountId: bank.id, format: 'FORWARDER_V1', verified: true, active: true,
    template: { bankCode: 'bankmeli', sender: 'bankmeli', creditTemplate: 'CREDIT {amount}', debitTemplate: 'DEBIT {amount}', unit: 'IRR', calendar: 'GREGORIAN' } }
  const created = await saveSmsSource(admin, settings)
  sources.push(created.source.id)
  const sourceId = created.source.id
  const view = async () => (await transferMonitor(admin)).sources.find(source => source.id === sourceId)
  assert.equal((await view()).connection.state, 'UNMONITORED')
  const payload = (sequence, sourceVersion = 1, configVersion = 1) => ({ version: 1, sourceVersion, configVersion, sequence, sentAt: new Date().toISOString() })
  const receive = (input, token = created.secret) => receiveSmsHeartbeat(sourceId, token, input)
  await assert.rejects(receive(payload(1)), error => error.code === 'SMS_HEARTBEAT_DISABLED')
  const configure = (configVersion, intervalSeconds, sourceVersion = 1, actor = admin) => configureSmsHeartbeat(actor, { sourceId, sourceVersion, configVersion, intervalSeconds })
  await assert.rejects(configure(0, 120, 1, limitedEditor), error => error.status === 403)
  await assert.rejects(configure(0, 59), error => error.status === 422)
  assert.equal((await configure(0, 120, 1, secondAdmin)).state, 'AWAITING')
  assert.equal((await prisma.paySmsSource.findUniqueOrThrow({ where: { id: sourceId } })).version, 1, 'liveness configuration must not rotate financial source bindings')
  await assert.rejects(configure(0, 300), error => error.status === 409)
  const counts = async () => Promise.all([prisma.payBaleNotice.count(), prisma.walletTx.count(), prisma.payment.count(), prisma.backgroundJob.count()])
  const before = await counts()
  await assert.rejects(receive(payload(1), 'x'.repeat(43)), error => error.status === 401)
  await assert.rejects(receive({ ...payload(1), extra: 'invalid' }), error => error.status === 422)
  await assert.rejects(receive(payload(1, 1, 2)), error => error.status === 409)
  const first = await receive(payload(2))
  assert.equal(first.financialApproval, false)
  assert.equal((await view()).connection.state, 'ONLINE')
  const storedSource = await prisma.paySmsSource.findUniqueOrThrow({ where: { id: sourceId } })
  for (const data of [
    { label: 'unclaimed change' }, { templateJson: '{}' }, { secretCiphertext: storedSource.secretCiphertext + 'x' },
    { active: false }, { verified: false }, { bankCode: 'otherbank' },
    { version: { increment: 1 }, heartbeatSequence: 10n },
    { heartbeatConfigVersion: { increment: 1 } }, { heartbeatIntervalSeconds: 60 },
    { heartbeatAt: null, heartbeatSequence: null, heartbeatSourceVersion: null },
    { heartbeatSequence: 1n }, { heartbeatAt: new Date(clock.now() + 1) },
    { heartbeatSequence: 3n, heartbeatAt: new Date(clock.now() - 1) }, { heartbeatSourceVersion: 2 },
  ]) await assert.rejects(prisma.paySmsSource.updateMany({ where: { id: sourceId }, data }), 'database must preserve financial source and monotonic liveness guards')
  await assert.rejects(prisma.paySmsSource.create({ data: { ...storedSource, id: randomUUID() } }), 'new sources cannot start with forged heartbeat observations')
  await assert.rejects(prisma.$executeRawUnsafe('UPDATE "PaySmsSource" SET "heartbeatSequence"="heartbeatSequence"+1,"heartbeatAt"=\'infinity\'::timestamp WHERE "id"=$1', sourceId), 'nonfinite receiver times cannot poison source reads')
  const beforeClockStep = clock.now()
  clock.set(beforeClockStep - 1)
  try { await assert.rejects(receive(payload(3)), error => error.code === 'SMS_HEARTBEAT_CLOCK') }
  finally { clock.set(beforeClockStep) }
  const start = clock.now()
  clock.set(start + 1000)
  const duplicate = await receive(payload(2))
  assert.equal(duplicate.duplicate, true)
  assert.equal(duplicate.serverReceivedAt, first.serverReceivedAt, 'replayed heartbeat cannot refresh liveness')
  await assert.rejects(receive(payload(1)), error => error.code === 'SMS_HEARTBEAT_REPLAY')
  const concurrent = await Promise.all([receive(payload(3)), receive(payload(3))])
  assert.equal(concurrent.filter(result => result.duplicate).length, 1)
  assert.equal((await view()).notices, 0)
  clock.set(start + 362001)
  assert.equal((await view()).connection.state, 'STALE')
  await assert.rejects(receive({ ...payload(4), sentAt: new Date(start).toISOString() }), error => error.code === 'SMS_HEARTBEAT_TIME')
  await assert.rejects(receive({ ...payload(4), sentAt: new Date(clock.now() + 61000).toISOString() }), error => error.code === 'SMS_HEARTBEAT_TIME')
  assert.equal((await view()).connection.state, 'STALE', 'ordinary source readiness never substitutes for collector heartbeat')
  assert.equal((await receive(payload(4))).financialApproval, false)
  assert.equal((await view()).connection.state, 'ONLINE')
  assert.deepEqual(await counts(), before, 'health messages never create financial notices, money or jobs')
  const revised = await saveSmsSource(admin, { ...settings, id: sourceId, version: 1, label: 'Rotated synthetic heartbeat source' })
  assert.equal(revised.source.version, 2)
  assert.equal((await view()).connection.state, 'AWAITING')
  await assert.rejects(receive(payload(5)), error => error.code === 'SMS_HEARTBEAT_CHANGED')
  await receive(payload(1, 2))
  const current = await configure(1, 60, 2)
  assert.equal(current.configVersion, 2); assert.equal(current.state, 'AWAITING')
  await assert.rejects(receive(payload(2, 2)), error => error.code === 'SMS_HEARTBEAT_CHANGED')
  const http = async (input, headers = {}) => POST_smsHeartbeat(new NextRequest('https://mobocom.invalid/api/payment/mobocom-pay/sms/' + sourceId + '/heartbeat', {
    method: 'POST', headers: { origin: 'https://mobocom.invalid', authorization: 'Bearer ' + created.secret, 'content-type': 'application/json', ...headers },
    body: typeof input === 'string' ? input : JSON.stringify(input),
  }), { params: Promise.resolve({ id: sourceId }) })
  const response = await http(payload(1, 2, 2))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.data.financialApproval, false)
  assert.equal(JSON.stringify(result).includes(created.secret), false)
  assert.equal((await http(payload(2, 2, 2), { origin: 'https://foreign.invalid' })).status, 403)
  assert.equal((await http(payload(2, 2, 2), { cookie: 'session=irrelevant' })).status, 403)
  assert.equal((await http('{"version":1,"version":1}')).status, 422)
  assert.equal((await http('x'.repeat(1025))).status, 413)
  const oldActive = await prisma.bankAccount.findUniqueOrThrow({ where: { id: bank.id } })
  await prisma.bankAccount.update({ where: { id: bank.id }, data: { active: false } })
  try { await assert.rejects(receive(payload(2, 2, 2)), error => error.status === 403) }
  finally { await prisma.bankAccount.update({ where: { id: bank.id }, data: { active: oldActive.active } }) }
  const module = await prisma.setting.findUniqueOrThrow({ where: { key: 'extension.mobocom-pay.state.v1' } })
  await prisma.setting.update({ where: { key: module.key }, data: { value: '{"enabled":false,"settings":{}}' } })
  try { await assert.rejects(receive(payload(2, 2, 2)), error => error.status === 403) }
  finally { await prisma.setting.update({ where: { key: module.key }, data: { value: module.value } }) }
  const configureRequest = (origin) => payAdminHttp(new NextRequest('https://mobocom.invalid/api/admin/mobocom-pay/sms-heartbeat', {
    method: 'PATCH', headers: { ...Object.fromEntries(admin.req.headers), ...(origin ? { origin } : {}) },
    body: JSON.stringify({ sourceId, sourceVersion: 2, configVersion: 2, intervalSeconds: null }),
  }), { params: Promise.resolve({ resource: 'sms-heartbeat' }) })
  const foreign = await configureRequest('https://foreign.invalid')
  assert.equal(foreign.status, 403)
  const withoutOrigin = new Headers(admin.req.headers); withoutOrigin.delete('origin')
  const denied = await payAdminHttp(new NextRequest('https://mobocom.invalid/api/admin/mobocom-pay/sms-heartbeat', { method: 'PATCH', headers: withoutOrigin,
    body: JSON.stringify({ sourceId, sourceVersion: 2, configVersion: 2, intervalSeconds: null }) }), { params: Promise.resolve({ resource: 'sms-heartbeat' }) })
  assert.equal(denied.status, 403)
  for (let sequence = 10; sequence < 24; sequence++) {
    const reply = await http(payload(sequence, 2, 2))
    if (reply.status === 429) { assert.ok(sequence < 23); break }
    assert.equal(reply.status, 200)
    assert.notEqual(sequence, 23, 'heartbeat secret endpoint must enforce its strict source limit')
  }
  assert.equal((await configureRequest('https://mobocom.invalid')).status, 200)
  assert.equal((await view()).connection.state, 'UNMONITORED')
  assert.deepEqual(await counts(), before)
}
