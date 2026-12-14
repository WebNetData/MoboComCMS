const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()
const slug = 'edition-' + randomUUID()
let automatic = false
let actor = null,
  open = true,
  enabled = true
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/audit/server': { auditAdmin: async () => {} },
  '@/modules/identity/server/access': { requireAdmin: async () => actor },
  '@/extensions/server/modules': {
    isModuleEnabled: async () => true,
    getModuleStates: async () => ({ store: enabled }),
  },
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => new Set(open ? [] : ['store']) },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  '@/modules/ai/server/generation': {
    freeGenerationReady: async () => true,
    generateWithoutPaidFallback: async () => ({ text: JSON.stringify({ title: 'Product', summary: 'A test item' }) }),
  },
  './editions': {
    automaticDraftLocales: async () => (automatic ? ['en', 'ar'] : []),
    siteEditions: async () => ({ codes: ['en', 'ar'] }),
  },
  react: { ...require('react'), cache: (fn) => fn },
})
const { POST } = load('src/modules/content/server/translations/catalog-http.ts')
const { catalogDetail, catalogList, catalogType } = load('src/modules/content/server/translations/catalog.ts')
const { ITEM_TYPES } = load('src/modules/content/domain/items.ts')
const { localizedRequest } = load('src/modules/content/domain/publication-locales.ts')
const send = (action, body = {}) =>
  POST(
    new NextRequest('https://site.invalid/api/admin/content-translations/catalog', {
      method: 'POST',
      headers: { Origin: 'https://site.invalid', 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'product', locale: 'en', q: slug, action, ...body }),
    }),
  )
async function main() {
  for (const type of ITEM_TYPES.filter((t) => t !== 'post')) {
    assert.equal(catalogType(type), true)
    assert.equal(localizedRequest('/ar/catalog/' + type + '/1').rewrite, '/en/catalog/' + type + '/1')
  }
  assert.equal(catalogType('user'), false)
  const { id } = await db.product.create({
    data: {
      name: 'نمونه',
      description: 'محصول',
      priceMinor: 200n,
      slug,
      approval: 'APPROVED',
      active: true,
      access: 'PUBLIC',
    },
  })
  try {
    assert.equal((await send('list')).status, 403)
    actor = { id: 1, roleId: 4 }
    assert.equal((await send('list')).status, 403)
    actor.roleId = null
    assert.equal((await send('list', { locale: 'es' })).status, 404)
    const read = async () => (await (await send('list')).json()).items[0]
    const item = await read()
    assert.equal(item.id, id)
    assert.equal((await send('queue', { after: 0 })).status, 403)
    automatic = true
    const job = await (await send('queue', { after: id - 1, locale: 'ar' })).json()
    assert.equal(job.item.id, id)
    assert.equal((await send('automatic', { ...job.item, version: 0, locale: 'ar' })).status, 200)
    assert.equal((await send('automatic', { ...job.item, version: 0, locale: 'ar' })).status, 409)
    assert.equal(await catalogDetail('product', id, 'ar'), null)
    const suggested = await (await send('generate', item)).json()
    assert.equal(suggested.title, 'Product')
    const data = { ...item, ...suggested, body: 'Edition text' }
    assert.equal((await send('publish', data)).status, 409)
    assert.deepEqual(
      (await Promise.all([send('save', data), send('save', data)])).map((r) => r.status).sort(),
      [200, 409],
    )
    const detail = () => catalogDetail('product', id, 'en')
    assert.equal(await detail(), null)
    const first = await read()
    assert.equal((await send('publish', { ...first, body: 'Unreviewed' })).status, 409)
    assert.equal((await send('publish', first)).status, 200)
    assert.equal((await detail()).body, data.body)
    const published = await read()
    assert.equal(published.current, true)
    assert.equal((await (await send('publish', published)).json()).unchanged, true)
    assert.equal((await read()).version, published.version)
    assert((await catalogList('en')).some((e) => e.sourceId === id))
    assert.equal((await send('save', { ...(await read()), body: 'Draft edit' })).status, 200)
    assert.equal((await detail()).body, data.body)
    assert.equal((await read()).current, false)
    assert.equal((await read()).published, true)
    open = false
    assert.equal(await detail(), null)
    open = true
    enabled = false
    assert.equal(await detail(), null)
    enabled = true
    await db.product.update({ where: { id }, data: { active: false } })
    assert.equal(await detail(), null)
    await db.product.update({ where: { id }, data: { name: 'تغییر عنوان', active: true } })
    assert.equal(await detail(), null)
    assert(!(await catalogList('en')).some((e) => e.sourceId === id))
    const hidden = await read()
    assert.equal(hidden.live, '')
    assert.equal(hidden.published, true, 'withdrawal remains possible after the source changes')
    assert.equal((await send('withdraw', hidden)).status, 200)
    assert.equal((await read()).published, false)
    await db.product.update({ where: { id }, data: { name: 'نمونه' } })
    assert.equal(await detail(), null)
  } finally {
    await db.catalogEdition.deleteMany({ where: { type: 'product', itemId: id } })
    await db.product.delete({ where: { id } })
  }
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
