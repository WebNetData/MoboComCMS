// Real PostgreSQL with an in-process provider double. No connection leaves the test.
const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i, 'disposable database required')
const db = new PrismaClient()
let providerCalls = 0
let failProvider = false
let beforeResponse
const load = loadSource({
  '@/platform/database/prisma': { db },
  '@/modules/social/server/egress': {
    egressRoute: async () => 'direct',
    egressFetch: async () => {
      providerCalls++
      await beforeResponse?.()
      return failProvider
        ? new Response('{"error":{"message":"test rejection"}}', { status: 401 })
        : Response.json({ choices: [{ message: { content: 'test answer' } }], usage: { total_tokens: 31 } })
    },
  },
})
const { generate } = load('src/modules/ai/server/client.ts')
const { aiReadiness } = load('src/modules/ai/server/readiness.ts')
const { saveAiRoute } = load('src/modules/ai/server/routing.ts')
const route = async purpose => (await aiReadiness(0)).find(row => row.id === purpose).readiness
const config = { provider: 'custom', model: 'route-evidence-fixture', baseUrl: 'https://initial.example.invalid/v1', apiKey: 'fixture-only-1' }
const update = patch => saveAiRoute('support', { source: 'api', config: patch })
const ask = () => generate({ system: 'test', user: 'test question', maxTokens: 10 }, undefined, 'support')
let completed = false
process.on('exit', () => { if (!completed && !process.exitCode) process.exitCode = 1 })

async function main() {
  const where = { key: 'ai.routing.v1' }
  const previous = await db.setting.findUnique({ where })
  const invocation = { purpose: 'support', provider: config.provider, model: config.model }
  try {
    await update(config)
    await db.aiInvocation.create({ data: { ...invocation, status: 'SUCCEEDED', attempts: 1 } })
    assert.equal((await route('support')).lastExecution, null, 'legacy rows do not prove the configured connection')
    assert.equal(providerCalls, 0, 'readiness stays local')
    await ask()
    const observed = (await route('support')).lastExecution
    assert.equal(observed.status, 'SUCCEEDED')
    assert.equal(observed.totalTokens, 31)
    assert.equal(Object.hasOwn(observed, 'routeEvidence'), false)

    await update({ apiKey: 'fixture-only-2' })
    assert.equal((await route('support')).lastExecution, null, 'credential rotation invalidates evidence')
    failProvider = true
    await assert.rejects(ask())
    assert.equal((await route('support')).lastExecution.errorKind, 'auth')

    failProvider = false
    beforeResponse = () => update({ baseUrl: 'https://changed.example.invalid/v1', apiKey: 'fixture-only-2' })
    await ask()
    beforeResponse = undefined
    assert.equal((await route('support')).lastExecution, null, 'a late completion is associated with its original endpoint')
    await ask()
    assert.equal((await route('support')).lastExecution.status, 'SUCCEEDED')
    assert.ok(!(await route('prompts')).lastExecution, 'other purposes do not adopt the result')
    assert.equal(providerCalls, 4)
    completed = true
    console.log('AI route evidence passed for legacy rows, key and endpoint changes, in-flight change, real failure and private projection')
  } finally {
    await db.aiInvocation.deleteMany({ where: invocation })
    if (previous) await db.setting.update({ where, data: { value: previous.value } })
    else await db.setting.deleteMany({ where })
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
