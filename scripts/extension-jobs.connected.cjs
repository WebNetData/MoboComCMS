const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const sourceLoader = require('./connected-source-loader.cjs')

const database = new URL(process.env.DATABASE_URL || 'invalid:')
assert.match(database.protocol, /^postgres(?:ql)?:$/)
assert.match(database.pathname, /_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const pluginId = 'extension-jobs-' + randomUUID()
const neighbor = pluginId + '-neighbor'
const unavailable = pluginId + '-unavailable'
const fixtureEmail = pluginId + '@example.invalid'
const sharedKey = 'same-source-record'
const legacyKey = `extension:${pluginId}:${sharedKey}`
const callLog = []
const record = jobName => async (payload, context) => {
  callLog.push([context.pluginId, jobName, payload])
  await context.storage.set(jobName, payload)
}
const ticketJobs = new Map()
const queueTicket = async (payload, context) => {
  const job = await context.enqueueJob('notify', payload, 'ticket-' + payload.ticketId)
  ticketJobs.set(context.pluginId, job.id)
}
const serverPlugins = {
  [pluginId]: {
    events: { 'ticket.created': async (payload, context) => {
      payload.priority = 'extension override'
      await queueTicket(payload, context)
      throw Error('synthetic extension handler failure')
    } },
    jobs: { eventIndex: record('eventIndex'), notify: record('notify'), export: record('export') },
  },
  [unavailable]: { events: { 'ticket.created': () => assert.fail('subscriber with unavailable state was invoked') } },
  [neighbor]: { events: { 'ticket.created': queueTicket }, jobs: { notify: record('notify') } },
}
const isExtensionEnabled = async id => {
  if (id === unavailable) throw Error('synthetic extension state failure')
  return Object.hasOwn(serverPlugins, id)
}
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  '@/extensions/generated/server-registry': { serverPlugins },
  '@/platform/observability/logger': { logEvent() {} },
  '@/extensions/server/state': { isExtensionEnabled },
  './state': { isExtensionEnabled },
  '@/modules/automation/server/engine': { emitAutomation: async () => {} },
  '@/modules/sms/server/sms': { notifyAdmins: async () => {} },
})

async function main() {
  const { enqueueExtensionJob, extensionStorage } = load('src/extensions/sdk/server.ts')
  const { processFulfillmentJob } = load('src/modules/fulfillment/server/jobs.ts')
  const legacy = await db.fulfillmentJob.create({ data: {
    kind: 'EXTENSION_JOB', dedupeKey: legacyKey,
    payload: JSON.stringify({ pluginId, jobName: 'eventIndex', payload: { index: 'original' } }),
  } })
  const same = await enqueueExtensionJob(pluginId, 'eventIndex', { index: 'discarded retry' }, sharedKey)
  assert.equal(same.id, legacy.id, 'existing retry must retain its row')
  assert.equal(same.payload, legacy.payload, 'existing retry must retain its payload')

  const [notify, output, adjacent] = await Promise.all([
    Promise.all(Array.from({ length: 8 }, () => enqueueExtensionJob(pluginId, 'notify', { notification: 42 }, sharedKey))),
    Promise.all(Array.from({ length: 8 }, () => enqueueExtensionJob(pluginId, 'export', { export: 17 }, sharedKey))),
    enqueueExtensionJob(neighbor, 'notify', { notification: 99 }, sharedKey),
  ])
  for (const jobs of [notify, output]) assert.equal(new Set(jobs.map(job => job.id)).size, 1)
  assert.equal(new Set([legacy.id, notify[0].id, output[0].id, adjacent.id]).size, 4)
  assert.equal((await enqueueExtensionJob(pluginId, 'notify', { notification: 808 }, sharedKey)).payload, notify[0].payload)

  for (const row of [legacy, notify[0], output[0], adjacent]) {
    assert.deepEqual(await processFulfillmentJob(row.id), { ok: true })
    assert.deepEqual(await processFulfillmentJob(row.id), { ok: true, skipped: true })
    assert.equal((await db.fulfillmentJob.findUniqueOrThrow({ where: { id: row.id } })).status, 'DONE')
  }
  assert.deepEqual(callLog, [
    [pluginId, 'eventIndex', { index: 'original' }],
    [pluginId, 'notify', { notification: 42 }],
    [pluginId, 'export', { export: 17 }],
    [neighbor, 'notify', { notification: 99 }],
  ])
  assert.deepEqual(await extensionStorage(pluginId).get('notify'), { notification: 42 })
  assert.deepEqual(await extensionStorage(neighbor).get('notify'), { notification: 99 })

  const { createSupportTicket } = load('src/modules/support/server/create-ticket.ts')
  const user = await db.user.create({ data: { email: fixtureEmail, name: 'Synthetic subscriber test', passwordHash: 'fixture-only' } })
  const ticket = await createSupportTicket({
    userId: user.id, subject: 'Synthetic hook delivery', message: 'Fixture body',
    priority: 'normal', department: 'SUPPORT', customFields: {},
  })
  const saved = await db.ticket.findUniqueOrThrow({ where: { id: ticket.id }, include: { messages: true } })
  assert.equal(saved.priority, 'normal')
  assert.equal(saved.messages.length, 1)
  const event = { ticketId: ticket.id, userId: user.id, priority: 'normal' }
  assert.deepEqual([...ticketJobs.keys()], [pluginId, neighbor])
  const deliveries = await db.fulfillmentJob.findMany({ where: { id: { in: [...ticketJobs.values()] } }, orderBy: { id: 'asc' } })
  assert.equal(deliveries.length, 2)
  for (const row of deliveries) assert.deepEqual(await processFulfillmentJob(row.id), { ok: true })
  assert.deepEqual(await extensionStorage(pluginId).get('notify'), { ...event, priority: 'extension override' })
  assert.deepEqual(await extensionStorage(neighbor).get('notify'), event)
  console.log('Extension jobs and events: isolated subscribers, preserved ticket, concurrent claims and separate plugin storage passed')
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
}).finally(async () => {
  try {
    const prefixes = [pluginId, neighbor].flatMap(id => [`extension:${id}:`, `extension-job:v2:["${id}",`])
    await db.fulfillmentJob.deleteMany({ where: { OR: prefixes.map(prefix => ({ dedupeKey: { startsWith: prefix } })) } })
    await db.setting.deleteMany({ where: { OR: [pluginId, neighbor].map(id => ({ key: { startsWith: `extension.${id}.data.` } })) } })
    await db.ticketMessage.deleteMany({ where: { ticket: { user: { email: fixtureEmail } } } })
    await db.ticket.deleteMany({ where: { user: { email: fixtureEmail } } })
    await db.user.deleteMany({ where: { email: fixtureEmail } })
  } finally { await db.$disconnect() }
})
