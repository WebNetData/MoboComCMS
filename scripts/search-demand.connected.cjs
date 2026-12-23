const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { mkdirSync, writeFileSync } = require('node:fs')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
const db = new PrismaClient()
const seed = 'demand' + randomUUID().slice(0, 8).replace(/\d/g, 'x')
const terms = Object.fromEntries(['supply', 'production', 'review', 'sufficient', 'rare'].map(key => [key, seed + ' ' + key]))
const disabled = new Set()
const users = [], roles = []
const load = require('./connected-source-loader.cjs')({
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': {
    isModuleEnabled: async id => !disabled.has(id),
    moduleGuard: async id => disabled.has(id) ? new Response(null, { status: 404 }) : null,
    getModuleStates: async () => ({}),
    getModuleSettings: async () => ({}),
  },
  '@/modules/analytics/server/dashboard': { analyticsDashboard: async () => ({}) },
})
const { GET_admin } = load('src/modules/analytics/server/http/routes.ts')
const { recordSearch } = load('src/modules/analytics/server/collect.ts')
const { tehranDay } = load('src/shared/time/day.ts')

async function actor(label, permissions) {
  const role = permissions ? await db.role.create({ data: { name: seed + label, permissions } }) : null
  if (role) roles.push(role.id)
  const user = await db.user.create({ data: {
    email: seed + label + '@example.invalid', passwordHash: 'fixture', role: 'ADMIN', roleId: role?.id,
  } })
  users.push(user.id)
  return user.id
}

const report = id => GET_admin(new NextRequest('http://fixture.invalid/api/admin/analytics?days=7', {
  headers: { 'x-fixture-user': String(id) },
}))

async function priority(id) {
  const response = await report(id)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return (await response.json()).demandPriority
}

async function observations(value, type, locale, results) {
  await Promise.all(results.map(result => recordSearch(value, result, { query: value, type, locale })))
}

async function main() {
  const full = await actor('full')
  const stock = await actor('stock', 'analytics.view,cms.products')
  const editor = await actor('editor', 'analytics.view,cms.posts')
  const basic = await actor('basic', 'dashboard.view')
  const unauthorized = await actor('unauthorized', 'settings.manage')
  await observations(terms.supply, 'product', 'fa', [0, 0, 0, 0, 4])
  await observations(terms.production, 'post', 'es', [1, 2, 1])
  await observations(terms.review, 'all', 'ar', [1, 1, 2])
  await observations(terms.sufficient, 'product', 'fa', [0, 0, 0, 4, 4, 4])
  await observations(terms.rare, 'post', 'es', [0, 1])
  await db.analyticsDimension.create({ data: {
    day: tehranDay(new Date(Date.now() - 10 * 86_400_000)), dim: 'search-demand:fa:product:empty',
    value: terms.rare, count: 4,
  } })

  const output = (await priority(full)).recommendations
  assert.deepEqual(output.supply.find(row => row.value === terms.supply),
    { value: terms.supply, type: 'product', locale: 'fa', empty: 4, few: 0, total: 5 })
  assert.deepEqual(output.production.find(row => row.value === terms.production),
    { value: terms.production, type: 'post', locale: 'es', empty: 0, few: 3, total: 3 })
  assert.ok(output.review.some(row => row.value === terms.review && row.locale === 'ar'))
  for (const lane of [output.supply, output.production, output.review]) {
    assert.ok(lane.every(row => row.value !== terms.sufficient && row.value !== terms.rare))
  }
  assert.ok(output.production.every(row => row.value !== terms.supply))

  const buyerView = (await priority(stock)).recommendations
  assert.ok(buyerView.canViewSupply && !buyerView.canViewProduction && buyerView.production.length === 0)
  assert.ok(buyerView.supply.some(row => row.value === terms.supply))
  const editorialView = (await priority(editor)).recommendations
  assert.ok(editorialView.canViewProduction && !editorialView.canViewSupply && editorialView.supply.length === 0)
  assert.ok(editorialView.production.some(row => row.value === terms.production))
  assert.equal(await priority(basic), undefined)
  assert.equal((await report(unauthorized)).status, 403)

  disabled.add('support')
  const withoutRequests = await priority(stock)
  assert.equal(withoutRequests.canViewRequests, false)
  assert.ok(withoutRequests.recommendations.supply.some(row => row.value === terms.supply))
  disabled.add('store')
  assert.equal((await priority(stock)).recommendations.canViewSupply, false)

  if (process.env.MOBOCOM_CAPTURE_DEMAND_FIXTURE === '1') {
    mkdirSync('var/search-keyboard', { recursive: true })
    writeFileSync('var/search-keyboard/search-demand-browser-data.json', JSON.stringify({ recommendations: {
      ...output,
      supply: output.supply.filter(row => row.value === terms.supply),
      production: output.production.filter(row => row.value === terms.production),
      review: output.review.filter(row => row.value === terms.review),
    } }))
  }
  console.log('Search demand passed scoped aggregation, recommendation thresholds, distinct staff permissions and module controls.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.analyticsDimension.deleteMany({ where: { value: { startsWith: seed + ' ' } } })
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.role.deleteMany({ where: { id: { in: roles } } })
  } finally { await db.$disconnect() }
})
