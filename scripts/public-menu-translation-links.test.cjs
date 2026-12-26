const assert = require('node:assert/strict')
const source = require('./connected-source-loader.cjs')

const bare = source()
const { defaultPermalinks } = bare('src/shared/routing/permalinks.ts')
const { MAINTENANCE_SECTIONS } = bare('src/modules/site/domain/maintenance.ts')
const load = source({
  '@/extensions/server/state': { getPublicExtensionRuntime: async () => ({
    journal: { enabled: true, paths: ['/blog'] },
    store: { enabled: true, paths: ['/products'] },
    hosting: { enabled: false, paths: ['/cloud', '/hosting'] },
    forum: { enabled: true, paths: ['/forum'] },
    software: { enabled: true, paths: ['/software'] },
  }) },
  '@/modules/content/server/translations/source': {
    publicPostFields: { status: true },
    translationSourceIsPublic: async post => post.status === 'PUBLISHED',
  },
  '@/modules/site/server/routes/state': {
    publicRouteAliases: aliases => aliases,
    readRoutingState: async () => ({ aliases: { '/blog': '/journal' }, permalinks: defaultPermalinks() }),
  },
  '@/modules/site/server/maintenance': {
    closedSectionPlugins: async reader => reader.closed,
    maintenanceBases: () => ({ magazine: ['/blog'], forum: ['/forum'] }),
  },
})
const { publicCategoryTranslationLinks, publicTranslationLinks } = load('src/modules/navigation/server/public-menu-translation-links.ts')
const reader = (closed = [], storefront = false) => ({
  closed: new Set(closed),
  setting: { findUnique: async () => ({ value: String(storefront) }) },
  page: { findUnique: async ({ where }) => ({ status: where.slug === 'about' ? 'PUBLISHED' : 'DRAFT' }) },
  post: { findUnique: async ({ where }) => ({ status: where.slug === 'released' ? 'PUBLISHED' : 'DRAFT' }) },
  product: { findFirst: async ({ where }) => {
    assert.deepEqual({ ...where, slug: '' }, { slug: '', active: true, approval: 'APPROVED', audienceGroups: '' })
    return where.slug === 'public-product' ? { id: 1 } : null
  } },
  postCategory: { findUnique: async ({ where }) => where.slug === 'reviews' ? { id: 1 } : null },
})

async function main() {
  const allows = await publicTranslationLinks(reader())
  for (const href of ['/', '/#faq', '/search?q=MoboCom', '/blog', '/journal', '/blog?category=reviews', '/p/about', '/journal/released']) {
    assert.equal(await allows(href), true, href)
  }
  for (const href of [
    '//example.invalid/blog', 'https://example.invalid/blog', '/cloud', '/dashboard', '/api/health', '/admin',
    '/products', '/compare', '/games/private-title', '/p/private-draft', '/blog/private-draft',
    '/blog?category=missing', '/p/about?preview=1', '/forum/new', '/unknown', '/p/about%2F',
    '/admin/../blog', '/%252e%252e/blog', '/%5cexample.invalid/p/about', '/blog\\unsafe',
  ]) {
    assert.equal(await allows(href), false, href)
  }
  const storefront = await publicTranslationLinks(reader([], true))
  assert.equal(await storefront('/products'), true)
  assert.equal(await storefront('/products/public-product'), true)
  assert.equal(await storefront('/products/private-product'), false)
  assert.equal(await (await publicTranslationLinks(reader(['journal'])))('/journal/released'), false)
  assert.equal(await (await publicTranslationLinks(reader(MAINTENANCE_SECTIONS.map(({ plugin }) => plugin))))('/'), false)

  const category = await publicCategoryTranslationLinks(reader(['forum']))
  assert.equal(category('/software/category/windows/security'), true)
  assert.equal(category('/software/category/%D8%A7%D8%A8%D8%B2%D8%A7%D8%B1'), true)
  assert.equal(category('/forum/c/private'), false)
  assert.equal(category('/p/about'), true)
  assert.equal(category('/products?category=hardware'), false)
  assert.equal(category('/software/unproven'), false)
  assert.equal(category('/journal?category=reviews'), true)
  console.log('Menu translation destination checks passed against the shared route and module policy.')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
