const assert = require('node:assert/strict')
const loadSource = require('./connected-source-loader.cjs')

// Observe real Prisma reads, including the legacy sidebar fallback, without changing public content.
module.exports = async function publicReads(db) {
  const calls = []
  const observed = db.$extends({ query: { $allModels: {
    async $allOperations({ model, operation, args, query }) {
      calls.push([model, operation, args.take])
      return query(args)
    },
  } } })
  const load = loadSource({
    '@/platform/database/prisma': { db: observed },
    '@/modules/settings/server': { getSettings: async () => ({}) },
    '@/modules/catalog/server/public-plans': { getPublicPlans: async () => [] },
    '@/modules/vocabulary/server/vocabulary': { listLabels: async () => ({}) },
    '@/modules/media/server/queries': {},
    '@/modules/forum/server/forum': {},
    '@/modules/notifications/server/telegram': {},
    '@/modules/site/server/maintenance': {},
    '@/extensions/server/state': {},
    '@/platform/routing/aliases': {},
    '@/modules/recommendations/server/contextual': {},
    '@/modules/media/server/queries/cinema': {},
    '@/modules/account/server/item-audience': {},
    react: { ...require('react'), cache: fn => fn },
  })
  const { getBuilderLandingData } = load('src/modules/site/server/homepage.ts')
  const { softwareSidebar } = load('src/modules/media/server/queries/software.ts')
  await getBuilderLandingData(new Set(['heading']))
  assert.deepEqual(calls, [])
  await getBuilderLandingData(new Set(['network', 'form']))
  assert.deepEqual(calls.map(([model]) => model).sort(), ['MapLocation', 'SiteForm'])
  for (const mode of ['legacy', 'taxonomy', 'detail']) {
    calls.length = 0
    const sidebar = await softwareSidebar(mode)
    const titles = calls.filter(([model]) => model === 'SoftwareTitle')
    assert.equal(titles.some(([, , take]) => take === 5000), mode === 'legacy')
    assert.equal(titles.some(([, operation]) => operation === 'count'), mode !== 'detail')
    assert.ok(titles.some(([, , take]) => take === 8))
    assert.ok(sidebar.downloaded.length <= 8)
  }
}
