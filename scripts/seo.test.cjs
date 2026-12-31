const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

function load(relative) {
  const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '..', relative), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', source)(require, mod, mod.exports)
  return mod.exports
}
const seo = load('src/modules/seo/domain/seo.ts')
test('translated packages and hosting editions are checked without requesting plan fragments', async () => {
  const read = require('./connected-source-loader.cjs')()
  const { validMarkupPath, isHostingPlanReference } = read('src/modules/seo/domain/edition-audit.ts')
  const { checkEditionMarkupRange } = read('src/modules/seo/domain/edition-markup.ts')
  assert.ok(validMarkupPath('/ar/catalog/repository-package/42', 'repository-package'))
  for (const path of ['/ar/catalog/product/42', '/ar/catalog/repository-package/0', '/ar/admin', '/invalid']) {
    assert.equal(validMarkupPath(path, 'repository-package'), false)
  }
  const source = '/servers?plan=cloud#plan-cloud'
  assert.ok(isHostingPlanReference(source))
  for (const path of ['/servers?plan=a#plan-b', '/admin?plan=a#plan-a', '/hosting?plan=%2F#plan-%2F', '/servers?plan=a&b#plan-a&b']) {
    assert.equal(isHostingPlanReference(path), false)
  }
  const path = '/en/catalog/hosting-plan/42'
  const sample = { path, title: '', section: 'hosting-plan', alternatePaths: { en: path, fa: source, 'x-default': source } }
  const seen = []
  await checkEditionMarkupRange([sample], 'https://example.test', new AbortController().signal, {
    read: async url => { seen.push(url); return new Response('', { status: 404 }) },
  })
  assert.deepEqual(seen, [path])
  await assert.rejects(checkEditionMarkupRange([{ ...sample, path: source }], 'https://example.test', new AbortController().signal))
})
test('only canonical category and storefront landing queries are eligible for public SEO probes', () => {
  const read = require('./connected-source-loader.cjs')()
  const { validMarkupPath } = read('src/modules/seo/domain/edition-audit.ts')
  const { publicProbePath } = read('src/modules/seo/server/public-probe.ts')
  for (const [path, section] of [
    ['/blog?category=' + encodeURIComponent('خبر'), 'magazine-category'],
    ['/blog?page=1', 'magazine-category'],
    ['/blog?category=audio&page=2', 'magazine-category'],
    ['/products?category=audio', 'store-listing'],
    ['/products?kind=VIRTUAL', 'store-listing'],
    ['/products?kind=PHYSICAL', 'store-listing'],
    ['/products?files=1', 'store-listing'],
  ]) {
    assert.equal(validMarkupPath(path, section), true, path)
    assert.equal(publicProbePath(path), true, path)
  }
  for (const path of ['/pay?category=audio', '/admin?files=1', '/products?category=audio&page=2', '/blog?category=%0A',
    '/blog?category=one&category=two', '/blog?category=audio&page=1', '/blog?page=0', '/blog?page=2&',
    '/blog?kind=VIRTUAL', '/products?q=audio', '/products?files=1#item']) {
    assert.equal(publicProbePath(path), false, path)
  }
})
test('server 404 analytics uses the original public document path and HTTP status', () => {
  const { channel } = require('node:diagnostics_channel')
  const recorded = []
  let permitted = true
  const source = require('./connected-source-loader.cjs')({
    '@/platform/http/rate-limit': { rateLimitHit: () => ({ ok: permitted }) },
    '@/platform/observability/logger': { logEvent: () => {} },
    './collect': { recordServerMissingDocument: async value => recorded.push(value) },
  })
  const { startMissingDocumentObserver } = source('src/modules/analytics/server/missing-documents.ts')
  startMissingDocumentObserver()
  startMissingDocumentObserver()
  function simulate(url, { status = 404, type = 'text/html; charset=utf-8', method = 'GET', headers = {} } = {}) {
    const request = { url, method, headers }
    const response = { statusCode: status, getHeader: () => type }
    channel('http.server.request.start').publish({ request, response })
    request.url = '/internal-render-route'
    channel('http.server.response.finish').publish({ request, response })
    channel('http.server.response.finish').publish({ request, response })
  }
  simulate('/blog/gone?campaign=sample')
  simulate('/en/blog/retired')
  simulate('/blog/present', { status: 200 })
  simulate('/api/absent')
  simulate('/en/dashboard/absent')
  simulate('/miniapp/absent')
  simulate('/static/absent.pdf')
  simulate('/blog/head', { method: 'HEAD' })
  simulate('/blog/preview', { headers: { 'next-router-prefetch': '1' } })
  simulate('/blog/flight', { type: 'text/x-component' })
  permitted = false
  simulate('/blog/busy')
  assert.deepEqual(recorded, ['/blog/gone', '/en/blog/retired'])
})

test('Telegram private entrypoints keep robots metadata and crawler exclusions', () => {
  for (const [prefix, file] of [['/miniapp','miniapp/layout'], ['/login','login/telegram/callback/layout'], ['/telegram/connect','telegram/connect/page']]) {
    assert.ok(seo.PRIVATE_PATHS.includes(prefix))
    assert.match(fs.readFileSync(path.resolve(__dirname, '../src/app/' + file + '.tsx'), 'utf8'), /robots: \{ index: false, follow: false/)
  }
})
test('store social metadata follows the canonical listing, category, filters and section settings', async () => {
  let enabled = true
  const { generateMetadata } = require('./connected-source-loader.cjs')({
    '@/modules/catalog/server/pages/products/page': {},
    '@/modules/catalog/server/storefront': { isStoreEnabled: async () => enabled },
    '@/modules/catalog/server/seo': { productCategoryName: async slug => slug === 'books' ? 'کتاب' : null },
    '@/i18n/server': { getServerLocale: async () => 'fa' },
    '@/modules/site/server/seo': { pageMeta: async ({title,description,path}) => ({
      title, description, alternates:{canonical:path},openGraph:{url:path,title,description},twitter:{title,description},
    }) },
    '@/modules/site/server/section-seo': { withSectionSeo: async (_,meta) => ({...meta,openGraph:{...meta.openGraph,title:'Custom'},description:'Owner copy'}) },
  })('src/app/products/page.tsx')
  const meta = params => generateMetadata({searchParams:Promise.resolve(params)})
  const home = await meta({})
  assert.equal(home.twitter.title, 'Custom')
  assert.equal(home.twitter.description, 'Owner copy')
  for (const [query, path] of [[{category:'books'},'/products?category=books'],[{kind:'virtual'},'/products?kind=VIRTUAL']]) {
    const result = await meta(query)
    assert.equal(result.alternates.canonical,path)
    assert.equal(result.openGraph.url,path)
    assert.equal(result.twitter.title,result.title)
  }
  for (const query of [{category:'missing'}, {q:'test'}, {category:'books',sort:'price'}]) {
    const result = await meta(query)
    assert.equal(result.alternates.canonical,'/products')
    assert.deepEqual(result.robots,{index:false,follow:true})
  }
  enabled = false
  assert.deepEqual((await meta({})).robots,{index:false,follow:false})
})
const loadSource = require('./connected-source-loader.cjs')()
test('rendered link coverage includes navigation once and keeps body links when capped', () => {
  const { DomUtils, parseDocument } = require('htmlparser2')
  const { renderedSeoLinks } = loadSource('src/modules/seo/domain/rendered-links.ts')
  const document = parseDocument('<header><nav><a href="/p/menu">Menu</a></nav></header>' +
    '<main><article><a href="/p/body">Body</a></article></main>' +
    '<footer><a href="/p/menu">Repeated</a><a href="/p/footer">Footer</a></footer>')
  const article = DomUtils.getElementsByTagName('article', document.children, true)[0]
  assert.deepEqual(renderedSeoLinks(document.children, article.children, false), { renderedLinks: ['/p/body'], bounded: false })
  assert.deepEqual(renderedSeoLinks(document.children, article.children, true), {
    renderedLinks: ['/p/body', '/p/menu', '/p/footer'], bounded: false,
  })
  const many = parseDocument('<nav>' + Array.from({ length: 256 }, (_, id) => `<a href="/p/extra-${id}">Extra</a>`).join('') + '</nav>')
  const capped = renderedSeoLinks(many.children, article.children, true)
  assert.equal(capped.renderedLinks.length, 256)
  assert.equal(capped.renderedLinks[0], '/p/body')
  assert.equal(capped.bounded, true)
})
const publication = loadSource('src/modules/content/domain/publication-locales.ts')
const { organizationProfileJsonLd, safeJsonLd, translatedPageJsonLd } = loadSource('src/shared/seo/json-ld.ts')
const { directionOfLanguage } = loadSource('src/i18n/language-direction.ts')
const { translationRequestScope, translatedDirection, translationDocumentNavigation } = loadSource('src/i18n/translation.ts')
const { englishInterfacePath, editionLink } = loadSource('src/i18n/site-navigation.ts')
test('edition audit checks canonical sources and alternates without mixing catalog entities or form slugs', () => {
  const { auditEditionPaths, validEditionAuditPath } = loadSource('src/modules/seo/domain/edition-audit.ts')
  const form = {
    path: '/en/forms/request', defaultPath: '/forms/request', title: 'Request',
    links: { en: '/en/forms/request', ar: '/ar/forms/request' },
  }
  assert.deepEqual(auditEditionPaths(form, 'form', 'en', ['en', 'ar']), [])
  assert.deepEqual(auditEditionPaths({
    ...form, defaultPath: '/ar/forms/request', links: { ar: '/ar/forms/unrelated' },
  }, 'form', 'en', ['en', 'ar']).map(row => row.code), [
    'edition-source-invalid', 'edition-alternate-self-mismatch', 'edition-alternate-invalid',
  ])
  const game = {
    title: 'Game', path: '/en/catalog/game/1', defaultPath: '/play/game-title',
    links: { en: '/en/catalog/game/1', ar: '/ar/catalog/game/2' },
  }
  assert.deepEqual(auditEditionPaths(game, 'game', 'en', ['en', 'ar']).map(row => row.code), ['edition-alternate-invalid'])
  assert.deepEqual(auditEditionPaths({ ...game, path: '/en/games/sample', links: { en: '/en/games/sample' } },
    'game', 'en', ['en']).map(row => row.code), ['edition-canonical-invalid', 'edition-alternate-invalid'])
  const page = { title: 'Page', path: '/en/p/contact', defaultPath: '/info/contact', links: { en: '/en/p/contact', ar: '/ar/p/%D8%AA%D9%85%D8%A7%D8%B3' } }
  assert.deepEqual(auditEditionPaths(page, 'page', 'en', ['en', 'ar']), [])
  assert.deepEqual(auditEditionPaths(page, 'page', 'en', ['en']).map(row => row.code), ['edition-alternate-invalid'])
  for (const path of ['//site.invalid/switch', '/forms/%2e%2e', '/forms/%2fhidden', '/forms/%5citem', '/forms/%', '/forms/item?copy=1']) {
    assert.equal(validEditionAuditPath(path), false, path)
  }
})

test('the edition SEO report includes form metadata and route findings in its current sample', async () => {
  const load = require('./connected-source-loader.cjs')({
    '@/modules/content/server/translations/public': {},
    '@/modules/content/server/translations/catalog-sitemap': {},
    '@/modules/content/server/translations/editions': { siteEditions: async () => ({ codes: ['en', 'ar'] }) },
    '@/modules/site/server/routes': { loadRouteAliases: async () => ({}) },
    '@/modules/site/server/seo': { siteBase: async () => 'https://site.invalid' },
    '@/modules/forms/server/localization-sitemap': {
      sampleFormSitemapRows: async (locale, limit, after) => {
        assert.deepEqual([locale, limit, after], ['en', 100, 19])
        return {
          entries: [{ path: '/en/forms/entry', defaultPath: '/forms/entry', title: 'Form live title', summary: '', links: { ar: '/ar/forms/entry' } }],
          next: 73,
        }
      },
    },
  })
  const { runEditionAudit } = load('src/modules/seo/server/edition-audit.ts')
  const report = await runEditionAudit(new URLSearchParams({ lang: 'en', section: 'form', after: '19' }))
  assert.deepEqual(report.summaries, [{ section: 'form', indexable: 1, issues: 2, next: 73 }])
  assert.deepEqual(report.findings.map(row => [row.kind, row.title, row.code]), [
    ['form', 'Form live title', 'edition-alternate-self-mismatch'],
    ['form', 'Form live title', 'description-missing'],
  ])
  assert.equal(report.publicOrigin, 'https://site.invalid')
  assert.deepEqual(report.markupSamples, [{ section: 'form', title: 'Form live title', path: '/en/forms/entry',
    alternatePaths: { fa: '/forms/entry', ar: '/ar/forms/entry', 'x-default': '/forms/entry' } }])
})

test('public markup needs one canonical and every reciprocal language link at the configured origin', () => {
  const { inspectEditionMarkup } = loadSource('src/modules/seo/domain/edition-markup.ts')
  const base = 'https://site.invalid'
  const paths = { fa: '/p/sample', en: '/en/p/trial', ar: '/ar/p/مثال', 'x-default': '/p/sample' }
  const alternate = ([language, path]) => `<link rel="alternate" hreflang="${language.toUpperCase()}" href="${new URL(path, base)}">`
  const canonical = (path) => `<link rel="canonical" href="${new URL(path, base)}">`
  const document = (head, body = '') => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`
  const links = Object.entries(paths).map(alternate)
  for (const path of new Set(Object.values(paths))) {
    assert.deepEqual(inspectEditionMarkup(document(canonical(path) + links.join('')), path, paths, base), [])
  }
  assert.deepEqual(inspectEditionMarkup(document(canonical(paths.ar) + canonical(paths.ar)
    + links[0] + links[2] + links[3] + alternate(['de', '/de/p/stale']), links[2]), paths.ar, paths, base), [
    { code: 'canonical' }, { code: 'alternate', language: 'en' }, { code: 'alternate', language: 'ar' },
    { code: 'unexpected' }, { code: 'outside-head' },
  ])
  assert.deepEqual(inspectEditionMarkup(document(canonical(paths.en) + links.join('').replace('https://site.invalid/p/sample', 'https://other.invalid/p/sample')),
    paths.en, paths, base), [{ code: 'alternate', language: 'fa' }])
})

test('homepage audits accept the public root and require reciprocal localized index markup', async () => {
  const { validMarkupPath } = loadSource('src/modules/seo/domain/edition-audit.ts')
  const { inspectEditionMarkup } = loadSource('src/modules/seo/domain/edition-markup.ts')
  const origin = 'https://site.invalid'
  const paths = { fa: '/', en: '/en', ar: '/ar', 'x-default': '/' }
  assert.equal(validMarkupPath('/', 'site-index'), true)
  assert.equal(validMarkupPath('/', 'page'), false)
  assert.equal(validMarkupPath('//example.invalid', 'site-index'), false)
  for (const tab of ['cinema', 'music']) {
    const path = `/celebrities?section=${tab}`
    assert.equal(validMarkupPath(path, 'section-directory'), true)
    assert.equal(validMarkupPath(path, 'site-index'), false)
    assert.equal(validMarkupPath(path + '&page=2', 'section-directory'), false)
  }
  const tag = '/feed?tag=' + encodeURIComponent('بازی')
  assert.equal(validMarkupPath('/repository', 'repository-index'), true)
  assert.equal(validMarkupPath('/repository?kind=THEME', 'repository-index'), false)
  assert.equal(validMarkupPath('/repository/public-theme', 'repository-package'), true)
  for (const path of ['/repository', '/repository/public-theme?kind=THEME', '/repository/theme%2Fpreview', '/repository/-draft', '/repository/public-theme/files']) {
    assert.equal(validMarkupPath(path, 'repository-package'), false, path)
  }
  assert.equal(validMarkupPath(tag, 'community-tag'), true)
  assert.equal(validMarkupPath(tag, 'section-directory'), false)
  for (const path of ['/feed', '/feed?tag=Upper', '/feed?tag=%XX', '/feed?tag=ab%252Fcd', tag + '&mode=following']) {
    assert.equal(validMarkupPath(path, 'community-tag'), false, path)
  }
  const { getRouteAliases, setRouteAliases } = loadSource('src/shared/routing/aliases.ts')
  const previousAliases = getRouteAliases()
  setRouteAliases({ '/feed': '/social' })
  try {
    assert.equal(validMarkupPath(tag.replace('/feed', '/social'), 'community-tag'), true)
    assert.equal(validMarkupPath(tag, 'community-tag'), false)
  } finally { setRouteAliases(previousAliases) }
  const check = (lang, type, url, inLanguage = lang) => inspectEditionMarkup(
    '<head><link rel="canonical" href="' + new URL(paths[lang], origin) + '">' +
      Object.entries(paths).map(([code, path]) => '<link rel="alternate" hreflang="' + code + '" href="' + new URL(path, origin) + '">').join('') +
      '</head><body><script type="application/ld+json">' + JSON.stringify({ '@type': type, url, inLanguage }) + '</script></body>',
    paths[lang], paths, origin, 'site-index',
  )
  assert.deepEqual(check('fa', 'WebPage', origin + '/'), [])
  assert.deepEqual(check('en', 'WebPage', origin + '/en'), [])
  assert.deepEqual(check('ar', 'CollectionPage', origin + '/ar'), [])
  assert.deepEqual(check('en', 'WebPage', origin + '/'), [{ code: 'schema-reference' }])
  assert.deepEqual(check('ar', 'CollectionPage', origin + '/ar', 'fa'), [{ code: 'schema-reference' }])
  const rootHead = '<head><link rel="canonical" href="' + origin + '">' +
    Object.entries(paths).map(([code, value]) => '<link rel="alternate" hreflang="' + code + '" href="' + (value === '/' ? origin : origin + value) + '">').join('') +
    '</head><body><script type="application/ld+json">' + JSON.stringify({ '@type': 'WebPage', url: origin + '/', inLanguage: 'fa' }) + '</script></body>'
  assert.deepEqual(inspectEditionMarkup(rootHead, '/', paths, origin, 'site-index'), [])
  assert.deepEqual(inspectEditionMarkup(rootHead.replace('href="' + origin + '"', 'href="https://other.invalid"'), '/', paths, origin, 'site-index'), [{ code: 'canonical' }])
  const loadPage = require('./connected-source-loader.cjs')({
    '@/modules/site/server/pages/home/page': {},
    '@/modules/site/server/pages/localized-publication': {},
    '@/components/AppLink': {},
    '@/components/site/JsonLd': {},
    '@/i18n/TranslationDocument': {},
    '@/i18n/server': { getServerLocale: async () => 'fa', getTranslatedPublicationLocale: async () => 'en' },
    '@/modules/site/server/seo': { getSiteSeo: async () => ({ base: origin, name: 'Site', tagline: 'Public' }), shareCard: async meta => meta },
    '@/modules/content/server/translations/public': { publishedIndexes: async () => ({ en: '/en', ar: '/ar' }), listLocalizedPublications: async () => [{}] },
  })
  for (const [file, canonical] of [['src/app/page.tsx', origin + '/'], ['src/app/en/page.tsx', origin + '/en']]) {
    const meta = await loadPage(file).generateMetadata()
    assert.equal(meta.alternates.canonical, canonical)
    assert.deepEqual(meta.alternates.languages, Object.fromEntries(Object.entries(paths).map(([code, value]) => [code, origin + value])))
  }
})

test('the public HTML audit checks JSON-LD for the actual source and translated edition', () => {
  const { inspectEditionMarkup } = loadSource('src/modules/seo/domain/edition-markup.ts')
  const origin = 'https://site.invalid'
  const links = { fa: '/cinema/example', en: '/en/catalog/title/3', 'x-default': '/cinema/example' }
  const source = origin + links.fa
  const translation = origin + links.en
  const node = { '@type': ['CreativeWork', 'Movie'], name: 'Example' }
  const page = { '@type': 'WebPage', inLanguage: 'en', url: translation, translationOfWork: { url: source } }
  const tag = data => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>'
  const check = (scripts, path, section = 'title') => inspectEditionMarkup(
    '<html><head><link rel="canonical" href="' + origin + path + '">' +
      Object.entries(links).map(([code, href]) => '<link rel="alternate" hreflang="' + code + '" href="' + origin + href + '">').join('') +
      '</head><body>' + scripts + '</body></html>', path, links, origin, section,
  )
  assert.deepEqual(check(tag({ '@graph': [node] }), links.fa), [])
  assert.deepEqual(check(tag([page]), links.en), [])
  assert.deepEqual(check(tag({ '@type': 'Organization' }), links.fa), [{ code: 'schema-missing' }])
  const original = `<head><link rel="canonical" href="${source}"></head><body>
    <link rel="alternate" hreflang="en" href="${translation}">${tag({ '@type': 'Movie' })}</body>`
  assert.deepEqual(inspectEditionMarkup(original, links.fa, null, origin, 'title'), [])
  assert.deepEqual(inspectEditionMarkup(original, links.fa, null, origin, 'game'), [{ code: 'schema-missing' }])
  assert.deepEqual(inspectEditionMarkup(original, '/another', null, origin, 'title'), [{ code: 'canonical' }])
  assert.deepEqual(check(tag({ ...page, translationOfWork: { url: 'https://other.invalid/original' } }), links.en), [{ code: 'schema-reference' }])
  assert.deepEqual(check(tag({ ...page, url: source, inLanguage: 'ar' }), links.en), [{ code: 'schema-reference' }])
  assert.deepEqual(check(tag(node) + '<script type="APPLICATION/LD+JSON">broken</script>', links.fa), [{ code: 'schema-invalid' }])
  assert.deepEqual(check('<script type="application/ld+json">false</script>', links.en), [{ code: 'schema-invalid' }, { code: 'schema-missing' }])
  assert.deepEqual(check('<script type="text/javascript">invalid JSON</script>', links.fa, 'form'), [{ code: 'schema-missing' }])
  const form = { '@type': 'WebPage', url: source, inLanguage: 'fa' }
  assert.deepEqual(check(tag(form), links.fa, 'form'), [])
  assert.deepEqual(check(tag({ ...form, inLanguage: 'en' }), links.fa, 'form'), [{ code: 'schema-reference' }])
  const thread = { '@type': 'DiscussionForumPosting', url: source, inLanguage: 'fa' }
  assert.deepEqual(check(tag(thread), links.fa, 'thread'), [])
  assert.deepEqual(check(tag({ ...thread, url: translation }), links.fa, 'thread'), [{ code: 'schema-reference' }])
  assert.deepEqual(check(tag({ ...thread, inLanguage: 'en' }), links.fa, 'thread'), [{ code: 'schema-reference' }])
  const release = { '@type': 'SoftwareApplication', url: source, inLanguage: 'fa', softwareVersion: '1.0' }
  assert.deepEqual(check(tag(release), links.fa, 'software-release'), [])
  assert.deepEqual(check(tag({ ...release, url: translation }), links.fa, 'software-release'), [{ code: 'schema-reference' }])
  const playlist = { '@type': 'CollectionPage', url: source }
  assert.deepEqual(check(tag(playlist), links.fa, 'music-playlist'), [])
  assert.deepEqual(check(tag({ ...playlist, url: translation }), links.fa, 'music-playlist'), [{ code: 'schema-reference' }])
  const studioReviews = { '@type': 'CollectionPage', url: source }
  assert.deepEqual(check(tag(studioReviews), links.fa, 'studio-reviews'), [])
  assert.deepEqual(check(tag({ ...studioReviews, url: translation }), links.fa, 'studio-reviews'), [{ code: 'schema-reference' }])
  const forumTag = { '@type': 'CollectionPage', url: source }
  assert.deepEqual(check(tag(forumTag), links.fa, 'forum-tag'), [])
  assert.deepEqual(check(tag({ ...forumTag, url: translation }), links.fa, 'forum-tag'), [{ code: 'schema-reference' }])
  const member = { '@type': 'ProfilePage', url: source, mainEntity: { '@type': 'Person', url: source } }
  assert.deepEqual(check(tag(member), links.fa, 'forum-profile'), [])
  assert.deepEqual(check(tag({ ...member, mainEntity: { ...member.mainEntity, url: translation } }), links.fa, 'forum-profile'), [{ code: 'schema-reference' }])
  const collectionPath = '/collections/27'
  const packagePath = '/repository/public-theme'
  const packageUrl = origin + packagePath
  const packageMarkup = url => inspectEditionMarkup(
    '<head><link rel="canonical" href="' + packageUrl + '"></head>' + tag({ '@type': 'Product', url, name: 'Theme' }),
    packagePath, null, origin, 'repository-package',
  )
  assert.deepEqual(packageMarkup(packageUrl), [])
  assert.deepEqual(packageMarkup(packageUrl + '/wrong'), [{ code: 'schema-reference' }])
  const collection = { '@type': 'CollectionPage', url: origin + collectionPath, mainEntity: { '@type': 'ItemList' } }
  const collectionCheck = value => inspectEditionMarkup(
    `<head><link rel="canonical" href="${collection.url}"></head><body>${tag(value)}</body>`, collectionPath, null, origin, 'collection',
  )
  assert.deepEqual(collectionCheck(collection), [])
  assert.deepEqual(collectionCheck({ ...collection, url: source }), [{ code: 'schema-reference' }])
  assert.deepEqual(collectionCheck({ ...collection, mainEntity: { '@type': 'Thing' } }), [{ code: 'schema-reference' }])
  assert.deepEqual(collectionCheck({ '@type': 'WebSite' }), [{ code: 'schema-missing' }])
  for (const section of ['taxonomy', 'forum-category', 'franchise', 'directory']) {
    const native = { '@type': 'CollectionPage', url: source }
    assert.deepEqual(check(tag(native), links.fa, section), [])
    assert.deepEqual(check(tag({ ...native, url: translation }), links.fa, section), [{ code: 'schema-reference' }])
    assert.deepEqual(check(tag({ '@type': 'WebSite' }), links.fa, section), [{ code: 'schema-missing' }])
  }
  assert.deepEqual(check(tag(page), links.en, 'form'), [])
  assert.deepEqual(check(tag({ ...page, translationOfWork: { url: translation } }), links.en, 'form'), [{ code: 'schema-reference' }])
  assert.deepEqual(check(tag({ '@type': 'WebPage', url: source }), links.fa, 'studio-section'), [])
  assert.deepEqual(check(tag({ '@type': 'WebPage', url: translation }), links.fa, 'studio-section'), [{ code: 'schema-reference' }])
  assert.deepEqual(check(tag({ '@type': 'WebSite', url: source }), links.fa, 'studio-section'), [{ code: 'schema-missing' }])
  assert.deepEqual(check(tag({ '@type': 'CollectionPage', url: source }), links.fa, 'section-directory'), [])
  assert.deepEqual(check(tag({ '@type': 'CollectionPage', url: translation }), links.fa, 'section-directory'), [{ code: 'schema-reference' }])
  assert.deepEqual(check(tag({ '@type': 'WebPage', url: source }), links.fa, 'public-service'), [])
  assert.deepEqual(check(tag({ '@type': 'CollectionPage', url: translation, inLanguage: 'en' }), links.en, 'magazine-index'), [])
  assert.deepEqual(check(tag({ '@type': 'CollectionPage', url: translation, inLanguage: 'fa' }), links.en, 'magazine-index'), [{ code: 'schema-reference' }])
  const post = { '@type': 'BlogPosting', inLanguage: 'en', mainEntityOfPage: { '@id': translation } }
  assert.deepEqual(check(tag(post), links.en, 'post'), [])
  assert.deepEqual(check(tag({ ...post, mainEntityOfPage: { '@id': source } }), links.en, 'post'), [{ code: 'schema-reference' }])
})

test('public editions follow enabled languages in detail, links, listing and sitemap reads', async () => {
  const date = new Date('2026-12-01T12:00:00Z')
  const rows = ['en', 'ar'].map((locale, index) => ({
    id: index + 1, kind: 'pages', pageId: 10, locale, liveSlug: locale + '-guide', liveTitle: locale,
    liveSummary: '', liveDocument: '{}', page: { id: 10, slug: 'guide' }, post: null,
    publicationUpdated: date, publishedAt: date, paths: [{ slug: locale + '-guide' }],
  }))
  let codes = ['en', 'ar']
  const db = {
    contentTranslation: { findMany: async ({ where, select }) => {
      const allowed = typeof where.locale === 'string' ? [where.locale] : where.locale?.in ?? ['en', 'ar']
      return rows.filter(row => allowed.includes(row.locale) && (where.id?.gt === undefined || row.id > where.id.gt)
        && (where.id?.lte === undefined || row.id <= where.id.lte))
        .map(row => select.locale && Object.keys(select).length === 1 ? { locale: row.locale } : row)
    } },
    contentTranslationPath: { findUnique: async ({ where }) => {
      const key = where.kind_locale_slug
      const translation = rows.find(row => row.locale === key.locale && row.liveSlug === key.slug)
      return translation ? { translation } : null
    } },
    catalogEdition: { findMany: async () => [] },
  }
  const load = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db },
    './catalog': { catalogList: async () => [] },
    './editions': { siteEditions: async () => ({ codes }) },
    './source': { journalTranslationsOpen: async () => true, translationSourceIsPublic: async () => true },
    react: { cache: operation => operation },
  })
  const publicEditions = load('src/modules/content/server/translations/public.ts')
  const discovery = () => publicEditions.publishedIndexes()
  const links = () => publicEditions.translationLinks('pages', 10)
  const sample = locale => publicEditions.sampleDocumentSitemapRows(locale, 'pages', 30)
  assert.deepEqual(await links(), { en: '/en/p/en-guide', ar: '/ar/p/ar-guide' })
  assert.deepEqual(await discovery(), { en: '/en', ar: '/ar' })
  codes = ['en']
  assert.deepEqual(await links(), { en: '/en/p/en-guide' })
  assert.deepEqual(await discovery(), { en: '/en' })
  assert.equal(await publicEditions.readLocalizedPublication('pages', 'ar', 'ar-guide'), null)
  assert.deepEqual((await publicEditions.readLocalizedPublication('pages', 'en', 'en-guide')).alternates,
    { fa: '/p/guide', en: '/en/p/en-guide', 'x-default': '/p/guide' })
  assert.deepEqual(await publicEditions.listLocalizedPublications('ar', 'pages'), [])
  assert.deepEqual((await publicEditions.listLocalizedPublications()).map(row => row.locale), ['en'])
  assert.equal(await publicEditions.nextDocumentSitemapId('ar', 'pages', 0), null)
  assert.deepEqual(await publicEditions.documentSitemapRows('ar', 'pages', 0, 30), [])
  assert.deepEqual(await sample('ar'), { entries: [], next: null })
  assert.deepEqual((await sample('en')).entries[0].links, { en: '/en/p/en-guide' })
  rows[0].paths = [{ slug: 'historical-guide' }]
  assert.deepEqual(await links(), {})
  assert.deepEqual(await publicEditions.listLocalizedPublications(), [])
  rows[0].paths = [{ slug: 'en-guide' }]
  codes = ['en', 'ar']
  assert.equal((await publicEditions.readLocalizedPublication('pages', 'ar', 'ar-guide')).path, '/ar/p/ar-guide')
  codes = []
  assert.deepEqual(await links(), {})
  assert.deepEqual(await discovery(), {})
})

test('the publication reader leaves redirects unresolved and requests public HTML without credentials', async () => {
  const { checkEditionMarkup } = loadSource('src/modules/seo/domain/edition-markup.ts')
  const calls = []
  const previous = global.fetch
  try {
    global.fetch = async (path, options) => {
      calls.push(path)
      assert.deepEqual([options.credentials, options.mode, options.redirect], ['omit', 'same-origin', 'manual'])
      if (path === '/en/p/trial') return new Response('', { status: 307, headers: { location: '/somewhere' } })
      if (path === '/fa-example') return new Response('not HTML', { headers: { 'content-type': 'application/json' } })
      return new Response(' '.repeat(2 * 1024 * 1024 + 1), { headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    const signal = new AbortController().signal
    const sample = { path: '/en/p/trial', alternatePaths: { en: '/en/p/trial', fa: '/fa-example', 'x-default': '/fa-example', ar: '/ar/p/trial' } }
    assert.deepEqual(await checkEditionMarkup(sample, 'https://site.invalid', signal), [
      { path: '/en/p/trial', findings: [{ code: 'redirect' }] },
      { path: '/fa-example', findings: [{ code: 'unavailable' }] },
      { path: '/ar/p/trial', findings: [{ code: 'size' }] },
    ])
    await assert.rejects(checkEditionMarkup({ ...sample, path: '//other.invalid/scan' }, 'https://site.invalid', signal), /Invalid public/)
    assert.deepEqual(calls, ['/en/p/trial', '/fa-example', '/ar/p/trial'])
  } finally { global.fetch = previous }
})

test('the range audit checks each selected address once, reports progress and stops on cancellation', async t => {
  const { checkEditionMarkupRange } = loadSource('src/modules/seo/domain/edition-markup.ts')
  const base = 'https://site.invalid'
  const calls = []
  let pending = 0
  let maxPending = 0
  t.mock.method(global, 'fetch', async (path, options) => {
    calls.push(path)
    assert.deepEqual([options.credentials, options.mode, options.redirect], ['omit', 'same-origin', 'manual'])
    pending++
    maxPending = Math.max(maxPending, pending)
    await Promise.resolve()
    pending--
    if (path.endsWith('/third')) return new Response('missing', { status: 404 })
    const tags = path.endsWith('/first') ? '<link rel="alternate" hreflang="ar" href="' + base + '/ar/p/first">' : ''
    const formSchema = JSON.stringify({ '@type': 'WebPage', url: base + path, inLanguage: 'fa' })
    return new Response('<head><link rel="canonical" href="' + base + path + '">' + tags +
      '</head><body><script type="application/ld+json">' + formSchema + '</script></body>', {
      headers: { 'content-type': 'text/html' },
    })
  })
  const samples = [
    { section: 'form', path: '/en/forms/first', alternatePaths: { ar: '/ar/p/first' } },
    { section: 'form', path: '/forms/second', alternatePaths: null },
    { section: 'form', path: '/forms/third', alternatePaths: null },
  ]
  const progress = []
  const signal = new AbortController().signal
  const invalid = { section: 'form', path: '/forms/last', alternatePaths: { ar: '//other.invalid/sample' } }
  await assert.rejects(checkEditionMarkupRange([...samples, invalid], base, signal), /Invalid public/)
  await assert.rejects(checkEditionMarkupRange(Array(101).fill(samples[0]), base, signal), /sample size/)
  assert.deepEqual(calls, [])
  const rows = await checkEditionMarkupRange([...samples, samples[0]], base, signal, { onProgress: (...state) => progress.push(state) })
  assert.deepEqual(calls, samples.map(({ path }) => path))
  assert.equal(maxPending, 2)
  assert.deepEqual(progress, [[0, 3], [2, 3], [3, 3]])
  assert.deepEqual(rows.map(row => row.findings), [[], [], [{ code: 'unavailable' }]])

  calls.length = 0
  const controller = new AbortController()
  await assert.rejects(checkEditionMarkupRange(samples, base, controller.signal, { onProgress: checked => {
    if (checked === 2) controller.abort()
  } }), { name: 'AbortError' })
  assert.deepEqual(calls, samples.slice(0, 2).map(({ path }) => path))
})

test('scheduled SEO monitoring is off for old settings and requires an explicit boolean', () => {
  const { normalizeSeoConfig } = loadSource('src/modules/seo/domain/seo.ts')
  assert.equal(normalizeSeoConfig({}).scheduledMarkupCheck, false)
  assert.equal(normalizeSeoConfig({ scheduledMarkupCheck: 'true' }).scheduledMarkupCheck, false)
  assert.equal(normalizeSeoConfig({ scheduledMarkupCheck: true }).scheduledMarkupCheck, true)
})

test('translated structured data names its canonical original and preserves visible public text', () => {
  const title = 'راهنمای خرید & پرداخت'
  const publishedAt = new Date('2026-12-01T12:00:00.000Z')
  const updatedAt = new Date('2026-12-02T12:00:00.000Z')
  const output = safeJsonLd(translatedPageJsonLd({
    base: 'https://site.invalid', path: '/ar/catalog/game/12', sourcePath: '/play/sample-game',
    language: 'ar', title, publishedAt, updatedAt,
  }))
  assert.ok(!output.includes('&'))
  assert.deepEqual(JSON.parse(output), {
    '@context': 'https://schema.org', '@type': 'WebPage', name: title,
    url: 'https://site.invalid/ar/catalog/game/12', inLanguage: 'ar',
    datePublished: publishedAt.toISOString(), dateModified: updatedAt.toISOString(),
    translationOfWork: { '@type': 'WebPage', url: 'https://site.invalid/play/sample-game' },
  })
  const profile = JSON.parse(safeJsonLd(organizationProfileJsonLd({ name: 'Sample studio', logo: '/logo.png' })))
  assert.equal(profile['@type'], 'ProfilePage')
  assert.deepEqual(profile.mainEntity, { '@type': 'Organization', name: 'Sample studio', logo: '/logo.png' })
})

test('canonical catalog metadata links only to current published editions on the primary URL', async () => {
  const ref = { type: 'game', id: 21 }
  const calls = []
  let current = { en: '/en/catalog/game/21', ar: '/ar/catalog/game/21' }
  const load = require('./connected-source-loader.cjs')({
    '@/modules/content/server/translations/catalog-language-paths': {
      catalogLanguagePaths: async requested => {
        calls.push(requested)
        return current
      },
    },
    './routes': {
      loadRouteAliases: async () => {
        load('src/shared/routing/aliases.ts').setRouteAliases({ '/games': '/play' })
      },
    },
  })
  const { getRouteAliases, setRouteAliases } = load('src/shared/routing/aliases.ts')
  const { catalogItemAlternates } = load('src/modules/site/server/catalog-alternates.ts')
  const before = getRouteAliases()
  try {
    assert.deepEqual(await catalogItemAlternates(ref, '/games/sample'), {
      canonical: '/play/sample',
      languages: { fa: '/play/sample', ...current, 'x-default': '/play/sample' },
    })
    assert.deepEqual(await catalogItemAlternates(ref, '/games/sample?page=2', false), { canonical: '/play/sample?page=2' })
    assert.deepEqual(calls, [ref])
    current = {}
    assert.deepEqual(await catalogItemAlternates(ref, '/games/sample'), { canonical: '/play/sample' })
  } finally {
    setRouteAliases(before)
  }
})

test('a catalog edition points to the Persian canonical permalink after a product URL change', async () => {
  const originalPath = '/products/sample-item'
  const translatedPath = '/en/catalog/product/37'
  const load = require('./connected-source-loader.cjs')({
    '@/i18n/server': { getTranslatedPublicationLocale: async () => 'en' },
    '@/components/content/builder/ThemeChrome': {},
    '@/i18n/TranslationDocument': {},
    '@/modules/content/server/translations/catalog': {
      catalogDetail: async () => ({
        locale: 'en', path: translatedPath, defaultPath: originalPath,
        links: { en: translatedPath }, title: 'Sample item',
      }),
    },
    '@/modules/site/server/routes': {
      loadRouteAliases: async () => {
        const { defaultPermalinks, setPermalinks } = load('src/shared/routing/permalinks.ts')
        const permalinks = defaultPermalinks()
        permalinks.templates.product = '/items/{slug}'
        setPermalinks(permalinks)
      },
    },
    '@/platform/database/prisma': {},
    '@/modules/settings/server': { getSettings: async () => ({ siteUrl: 'https://site.invalid' }) },
    '@/modules/site/config/store': { getSiteConfig: async () => ({ brand: 'MoboCom', tagline: { en: 'Site' } }) },
    '@/modules/seo/server/config': { getSeoConfig: async () => ({ description: 'Site', verification: {} }) },
  })
  const { getPermalinks, setPermalinks } = load('src/shared/routing/permalinks.ts')
  const before = getPermalinks()
  try {
    const { generateMetadata } = load('src/app/en/catalog/[type]/[id]/page.tsx')
    const metadata = await generateMetadata({ params: Promise.resolve({ type: 'product', id: '37' }) })
    assert.deepEqual(metadata.alternates, {
      canonical: 'https://site.invalid' + translatedPath,
      languages: {
        fa: 'https://site.invalid/items/sample-item',
        en: 'https://site.invalid' + translatedPath,
        'x-default': 'https://site.invalid/items/sample-item',
      },
    })
  } finally {
    setPermalinks(before)
  }
})

test('interface coverage counts dictionary entries without using publication-language fallbacks', () => {
  const { dictionaries } = loadSource('src/i18n/dictionaries.ts')
  const { translatedLocales } = loadSource('src/i18n/publication-languages.ts')
  const { dictionaryCoverage } = loadSource('src/i18n/dictionary-coverage.ts')
  const { total, live } = dictionaryCoverage(translatedLocales)
  const baseKeys = Object.keys(dictionaries.fa)
  assert.equal(total, baseKeys.length)
  assert.deepEqual(Object.keys(live), [...translatedLocales])
  assert.ok(live.en > 0)
  for (const locale of translatedLocales) assert.equal(live[locale], baseKeys.filter(key => dictionaries[locale]?.[key]?.trim()).length, locale)
})
test('English UI links stay within public routes and keep published slugs and filters', () => {
  for (const path of ['/products', '/games/slug', '/music/track/abc', '/prompts/library', '/games/category/a/b']) assert.equal(englishInterfacePath(path), true, path)
  for (const path of ['/en/admin','/cart','/checkout','/checkout/product/book','/music/history','/cinema/history','/api','/en','/blog','/products//x',
    '/products\\x','/products/../admin','/products/%2e%2e','/products/%2Fadmin','/products/%252Fadmin','https://example.com/products','//example.com/products']) {
    assert.equal(englishInterfacePath(path), false, path)
  }
  assert.equal(editionLink('en', {}, '/games', '/play?category=abc#list'), '/en/play?category=abc#list')
  assert.equal(editionLink('ar', { '/p/info': '/ar/p/about' }, '/p/info', '/p/info#top'), '/ar/p/about#top')
  assert.equal(editionLink('en', {}, '/p/missing', '/p/missing'), '/p/missing')
  assert.equal(editionLink('en', {}, '/checkout', '/checkout'), '/checkout')
  assert.equal(editionLink('en', {}, '/cart', '/cart'), '/cart?locale=en')
  assert.equal(editionLink('en', {}, '/checkout/cart?step=review#summary', '/checkout/cart?step=review#summary'), '/checkout/cart?step=review&locale=en#summary')
  const direct = '/checkout/product/book?variant=19#summary'
  assert.equal(editionLink('en', {}, direct, direct), '/checkout/product/book?variant=19&locale=en#summary')
  for (const path of ['/checkout/product/%2e%2e', '/checkout/product/book%2foptions', '/checkout/product/book/options', '/checkout/product/book?locale=fa', '/payment/result?invoice=1']) {
    assert.equal(editionLink('en', {}, path, path), path)
  }
  assert.equal(editionLink('en', {}, '/cart?locale=fa', '/cart?locale=fa'), '/cart?locale=fa')
  assert.equal(editionLink('en', {}, '/api/cart/checkout', '/api/cart/checkout'), '/api/cart/checkout')
  assert.equal(editionLink('ar', {}, '/cart', '/cart'), '/cart?locale=ar')
  assert.equal(editionLink('en', {}, '/en/games', '/en/games'), '/en/games')
  assert.equal(editionLink('fr', {}, '/', '/'), '/fr')
})

test('English checkout displays numeric delivery slots without rewriting custom labels', () => {
  const { deliveryCalendar, deliveryDate, deliverySlotLabel } = loadSource('src/modules/checkout/ui/delivery-language.ts')
  assert.equal(deliverySlotLabel('۹ تا ۱۲', 'en'), '9–12')
  assert.equal(deliverySlotLabel('٠٩:٣٠ تا ۱۲:۳۰', 'en'), '09:30–12:30')
  assert.equal(deliverySlotLabel('۹ تا ۱۲', 'fa'), '۹ تا ۱۲')
  assert.equal(deliverySlotLabel('سرویس بعدازظهر ۲', 'en'), 'سرویس بعدازظهر ۲')
  assert.equal(deliveryCalendar.en.full.format(deliveryDate('2026-12-16')), 'Wednesday, December 16')
})

test('VIP landing reserves pricing requests for the membership catalog', () => {
  const { membershipPlansPath, membershipPricingRequest } = loadSource('src/modules/membership/domain/presentation.ts')
  assert.equal(membershipPlansPath('fa'), '/vip?plans=1#plans')
  assert.equal(membershipPlansPath('en'), '/en/vip?plans=1#plans')
  assert.deepEqual(membershipPricingRequest({ plan: '17' }), { selectedPlanId: 17, showPricing: true })
  assert.deepEqual(membershipPricingRequest({ plans: '1' }), { selectedPlanId: null, showPricing: true })
  for (const query of [{}, { plans: ['1'] }, { plans: '0' }, { plan: '017' }, { plan: ['17', '18'] }]) {
    assert.deepEqual(membershipPricingRequest(query), { selectedPlanId: null, showPricing: false })
  }
})

test('English VIP entry preserves the selected public plan and keeps private paths closed', () => {
  const { membershipPlanSelection, membershipAccountPath, membershipEnglishError } = loadSource('src/modules/membership/domain/presentation.ts')
  assert.equal(editionLink('en', {}, '/vip', '/membership?plan=17#plans'), '/en/membership?plan=17#plans')
  assert.equal(editionLink('en', {}, '/vip/account', '/vip/account?gift=code'), '/vip/account?gift=code')
  assert.equal(membershipPlanSelection('17'), 17)
  for (const value of ['017', '-17', '1.7', '2147483648', ['17'], null, 17]) assert.equal(membershipPlanSelection(value), null)
  assert.equal(membershipAccountPath('en', new URLSearchParams({ gift: 'a&team=b' })), '/vip/account?gift=a%26team%3Db&locale=en')
  assert.equal(membershipEnglishError('TRIAL_USED', 'fallback'), 'You have already used a trial for this tier.')
  assert.equal(membershipEnglishError('OTHER', 'fallback'), 'fallback')
})

test('publication paths reserve language prefixes without exposing private route aliases', () => {
  assert.deepEqual(publication.localizedRequest('/en'), { locale: 'en', guardPath: '/' })
  assert.deepEqual(publication.localizedRequest('/en/p/buying-guide'), { locale: 'en', guardPath: '/p' })
  assert.deepEqual(publication.localizedRequest('/en/blog/review'), { locale: 'en', guardPath: '/blog' })
  assert.deepEqual(publication.localizedRequest('/fr/p/guide'), { locale: 'fr', guardPath: '/p', rewrite: '/en/p/guide' })
  assert.deepEqual(publication.localizedRequest('/ar/blog'), { locale: 'ar', guardPath: '/blog', rewrite: '/en/blog' })
  assert.deepEqual(publication.localizedRequest('/zh-cn'), { locale: 'zh-cn', guardPath: '/', rewrite: '/en' })
  for (const route of ['/en/admin', '/fr/api/settings', '/ar/p/a/b', '/en/checkout', '/fa/p/a', '/eng/blog']) {
    assert.equal(publication.localizedRequest(route), null, route)
  }
  assert.equal(publication.translationSlug('  Café-&-Tea  '), null)
  assert.equal(publication.translationSlug('../admin'), null)
  assert.equal(publication.translationSlug('  Cafe\u0301-Guide  '), 'café-guide')
  assert.equal(publication.localizedPath('en', 'pages', 'café-guide'), '/en/p/caf%C3%A9-guide')
  assert.equal(publication.publicationAlternates('/p/a', {}), undefined)
  assert.deepEqual(publication.publicationAlternates('/p/a', { en: '/en/p/b' }), { fa: '/p/a', en: '/en/p/b', 'x-default': '/p/a' })
  assert.equal(publication.publicationAlternates('/p/a', { 'zh-cn': '/zh-cn/p/b' })['zh-CN'], '/zh-cn/p/b')
})

test('active language and script determine page direction without opening private routes to translation', () => {
  for (const code of ['en', 'fr', 'zh-CN', 'az-Latn', 'fa-Latn']) assert.equal(directionOfLanguage(code), 'ltr', code)
  for (const code of ['fa', 'ar', 'he', 'ur', 'ckb', 'az-Arab']) assert.equal(directionOfLanguage(code), 'rtl', code)
  assert.equal(translatedDirection('/fa/es'), 'ltr')
  assert.equal(translatedDirection('%2Ffa%2Faz-Arab'), 'rtl')
  assert.equal(translationRequestScope('/p/guide', ''), 'public')
  assert.equal(translationRequestScope('/p/guide', 'next-auth.session-token=fixture'), 'private')
  assert.equal(translationRequestScope('/admin/pages', ''), 'guest')
  assert.equal(translationDocumentNavigation('', 'https://site.test/ar/p/guide', '/fr/p/guide'), true)
  assert.equal(translationDocumentNavigation('', 'https://site.test/fr/p/guide', '/'), true)
  assert.equal(translationDocumentNavigation('', 'https://site.test/fr/p/guide', '/fr/blog'), false)
  assert.equal(translationDocumentNavigation('fr', 'https://site.test/p/guide', '/p/other'), true)
  assert.equal(translationDocumentNavigation('fr', 'https://site.test/p/guide', 'https://other.test'), false)
})

test('SEO settings are normalized: templates, tokens, URLs and IndexNow keys', () => {
  const config = seo.normalizeSeoConfig({
    titleTemplate: 'no placeholder', description: '  a  b  ', keywords: 'موبایل، لپ‌تاپ, موبایل',
    verification: { google: '<meta name="google-site-verification" content="abc_DEF-123" />', bing: 'x"><script>' },
    sameAs: ['https://instagram.com/mobocom', 'javascript:alert(1)', 'not a url'],
    ogImage: '//evil.example/x.png', logo: '/images/logo.png', indexNow: { key: 'short' }, allowAiCrawlers: false,
    organization: { email: 'a@b.ir<script>', phone: '+98 21 <b>1234' },
  })
  assert.equal(config.titleTemplate, seo.DEFAULT_SEO.titleTemplate)
  assert.equal(config.description, 'a b')
  assert.deepEqual(config.keywords, ['موبایل', 'لپ‌تاپ'])
  assert.equal(config.verification.google, 'abc_DEF-123')
  assert.doesNotMatch(config.verification.bing, /[<>"]/)
  assert.deepEqual(config.sameAs, ['https://instagram.com/mobocom'])
  assert.equal(config.ogImage, '')
  assert.equal(config.logo, '/images/logo.png')
  assert.equal(config.indexNow.key, '')
  assert.equal(config.allowAiCrawlers, false)
  assert.doesNotMatch(config.organization.email + config.organization.phone, /[<>]/)
})

test('meta descriptions are trimmed at a word boundary without markup', () => {
  const long = '<p>' + 'کلمه '.repeat(80) + '</p>'
  const out = seo.metaDescription(long)
  assert.ok(out.length <= 155)
  assert.ok(out.endsWith('…'))
  assert.doesNotMatch(out, /<p>/)
  assert.equal(seo.metaDescription('کوتاه'), 'کوتاه')
})

test('content audit flags missing descriptions, images, thin pages and duplicate titles', () => {
  const issues = seo.auditContent([
    { kind: 'post', title: 'A', path: '/blog/a', description: '', image: '', words: 40 },
    { kind: 'product', title: 'A', path: '/products/a', description: 'x'.repeat(80), image: '/i.png', words: 0 },
  ])
  const codes = issues.map((issue) => `${issue.path}:${issue.code}`)
  for (const code of ['/blog/a:description-missing', '/blog/a:image-missing', '/blog/a:thin-content', '/blog/a:title-duplicate', '/products/a:title-duplicate']) assert.ok(codes.includes(code), code)
  assert.equal(codes.some((code) => code.startsWith('/products/a:description')), false)
})

test('llms.txt and RSS are well formed and escape user content', () => {
  const llms = seo.buildLlmsTxt({ name: 'موبوکام', summary: 'فروشگاه\nدیجیتال', details: ['جزئیات'], sections: [{ title: 'بخش‌ها', links: [{ title: 'فروشگاه [ویژه]', url: 'https://x.ir/products', note: 'کالا' }] }, { title: 'خالی', links: [] }] })
  assert.match(llms, /^# موبوکام\n\n> فروشگاه دیجیتال\n/)
  assert.match(llms, /- \[فروشگاه ویژه\]\(https:\/\/x\.ir\/products\): کالا/)
  assert.doesNotMatch(llms, /## خالی/)
  const rss = seo.buildRss({ title: 'M & Co', url: 'https://x.ir', description: '<b>', language: 'fa-IR', items: [{ title: 'a<script>', url: 'https://x.ir/blog/a', description: '"q"', date: new Date(0) }] })
  assert.match(rss, /<title>M &amp; Co<\/title>/)
  assert.match(rss, /a&lt;script&gt;/)
  assert.match(rss, /&quot;q&quot;/)
  assert.match(rss, /Thu, 01 Jan 1970/)
})

test('AI crawlers and private paths are declared', () => {
  for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) assert.ok(seo.AI_CRAWLERS.includes(bot), bot)
  for (const path of ['/admin', '/dashboard', '/api/']) assert.ok(seo.PRIVATE_PATHS.includes(path), path)
})

test('links that leave the site use the public section address (renamed sections such as /magazine)', () => {
  const fs = require('node:fs'), path = require('node:path'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  assert.match(read('src/modules/social/server/social.ts'), /absolute\(base, toPublicPath\(item\.url\)\)/, 'Telegram, Instagram and push links')
  assert.match(read('src/modules/seo/server/indexnow.ts'), /toPublicPath\(item\.startsWith\('\/'\)/, 'IndexNow submissions')
  assert.match(read('src/modules/site/server/seo.ts'), /item: `\$\{base\}\$\{toPublicPath\(t\.path\)\}`/, 'breadcrumb JSON-LD')
  assert.match(read('src/modules/site/server/section-seo.ts'), /sectionDisplayName\(moduleId/, 'the journal name comes from the central section names')
  for (const page of ['src/modules/site/server/pages/blog/page.tsx', 'src/modules/site/server/pages/blog/[slug]/page.tsx']) assert.match(read(page), /sectionName\('journal'/, page)
  assert.doesNotMatch(read('src/modules/site/server/pages/blog/page.tsx'), /<span>\{t\.blog\}<\/span>/, 'no fixed «وبلاگ» crumb')
})

test('every section name is managed in one place and shown everywhere', () => {
  const fs = require('node:fs'), path = require('node:path'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  const ts = require('typescript-api'), src = read('src/modules/site/domain/section-names.ts')
  const compile = (code) => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  // The label rule lives in the shared layer; resolve its @/ import the way the app does.
  const localRequire = (specifier) => { if (!specifier.startsWith('@/')) return require(specifier); const dep = { exports: {} }; new Function('exports', 'module', 'require', compile(read(`src/${specifier.slice(2)}.ts`)))(dep.exports, dep, localRequire); return dep.exports }
  const out = compile(src), mod = { exports: {} }
  new Function('exports', 'module', 'require', out)(mod.exports, mod, localRequire)
  const { normalizeSectionNames: n, sectionLabel: label } = mod.exports
  assert.deepEqual(n({ journal: { fa: '  مجله  ', en: 'Magazine' }, games: { fa: '', en: '' }, 'Bad Id': { fa: 'x' }, store: { fa: '<b>فروشگاه</b>' }, x: 'str' }), { journal: { fa: 'مجله', en: 'Magazine' }, games: { fa: '', en: '' }, store: { fa: 'b فروشگاه /b', en: '' } }, 'an emptied name stays as an empty entry')
  assert.equal(n({ a1: { fa: 'ک'.repeat(90) } }).a1.fa.length, 60)
  const names = { journal: { fa: 'مجلهٔ فناوری', en: '' } }
  assert.equal(label(names, 'journal', true, { fa: 'مجله', en: 'Magazine' }), 'مجلهٔ فناوری')
  assert.equal(label(names, 'journal', false, { fa: 'مجله', en: 'Magazine' }), 'Magazine', 'English falls back to the built-in English name')
  assert.equal(label(names, 'games', true, { fa: 'بازی' }), 'بازی')
  assert.match(read('src/modules/site/server/section-names.ts'), /createSectionSettingsHistory\(KEY, 'settings-section-names'/, 'revisioned and audited')
  assert.match(read('src/modules/content/server/http/history.ts'), /type === 'settings-section-names'/, 'restorable from history')
  assert.match(read('src/modules/site/server/http/admin/sections/route.ts'), /saveSectionName\(id,/)
  assert.match(read('src/app/api/admin/extensions/navigation/route.ts'), /title: names\[row\.manifest\.id\]\?\.fa \|\|/, 'admin menu titles follow the name')
  assert.match(read('src/app/layout.tsx'), /<SectionNamesProvider names=\{sectionNames\}>/)
  for (const page of ['src/app/games/top/BrowseView.tsx', 'src/app/software/browse/BrowseView.tsx', 'src/app/cinema/[slug]/detail-view.tsx', 'src/components/forum/TopicView.tsx']) assert.match(read(page), /<SectionName id="/, page)
  assert.match(read('src/modules/catalog/server/pages/products/[slug]/page.tsx'), /sectionDisplayName\('store'/)
  assert.match(read('src/app/maintenance/page.tsx'), /sectionDisplayName\(entry\.plugin/)
})

test('English captions use saved translations, then the built-in label at each depth', () => {
  const { localizeMenu } = loadSource('src/modules/site/config/menus.ts')
  const items = [{ label: { fa: 'مجله', en: 'Editorial' }, href: '/blog', children: [
    { href: '/blog?category=news', label: { fa: 'اخبار', en: '' }, description: { fa: 'تازه‌ترین مطالب', en: '' } },
    { href: '/blog?category=hidden', label: { fa: 'آموزش', en: '' }, enabled: false },
  ] }]
  const [menu] = localizeMenu(items, 'en')
  assert.equal(menu.label, 'Editorial')
  assert.equal(menu.children.length, 1)
  assert.equal(menu.children[0].label, 'News')
  assert.equal(menu.children[0].description, 'Latest stories')
  assert.equal(localizeMenu(items, 'fa')[0].children[0].label, 'اخبار')
})

test('menus and the cloud pages follow a renamed section without changing the saved menu', () => {
  const fs = require('node:fs'), path = require('node:path'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  const { withSectionMenuNames: rename } = loadSource('src/modules/site/config/menus.ts')
  const L = (fa, en) => ({ fa, en })
  const site = { navigation: [{ href: '/cloud', label: L('موبوکام کلاد', 'MoboCom Cloud'), children: [{ href: '/dashboard/cloud', label: L('پنل موبوکام کلاد', 'Cloud dashboard') }, { href: '/domains', label: L('دامنه', 'Domains') }] }, { href: '/games', label: L('دنیای بازی', 'Games') }], footer: [{ href: '/hosting', label: L('موبوکام کلاد', 'MoboCom Cloud') }] }
  const sections = [{ id: 'hosting', bases: ['/cloud', '/hosting', '/servers', '/domains'], defaults: { fa: ['موبوکام کلاد'], en: ['MoboCom Cloud'] } }, { id: 'games', bases: ['/games'], defaults: { fa: ['گیم', 'بازی'], en: ['Games'] } }]
  const next = rename(site, sections, { hosting: { fa: 'ابر موبوکام', en: '' }, games: { fa: 'سرگرمی', en: 'Play' } })
  assert.equal(next.navigation[0].label.fa, 'ابر موبوکام')
  assert.equal(next.navigation[0].label.en, 'MoboCom Cloud', 'an empty English name keeps the English text')
  assert.equal(next.navigation[0].children[0].label.fa, 'پنل ابر موبوکام', 'children of the section entry follow too')
  assert.equal(next.navigation[0].children[1].label.fa, 'دامنه')
  assert.equal(next.navigation[1].label.fa, 'دنیای بازی', 'a label the owner wrote is kept')
  assert.equal(next.footer[0].label.fa, 'ابر موبوکام')
  assert.equal(site.navigation[0].label.fa, 'موبوکام کلاد', 'the saved menu is not changed')
  assert.equal(rename(site, sections, {}), site)
  assert.match(read('src/modules/site/config/store.ts'), /withRenamedSections\(await readPublicSiteConfig\(\)\)/)
  assert.match(read('src/app/cloud/dashboard/layout.tsx'), /sectionDisplayName\('hosting'/)
  assert.match(read('src/components/hosting/CloudBar.tsx'), /sectionDisplayName\('hosting'/)
  assert.match(read('src/components/hosting/CloudLanding.tsx'), /chرا \{name\}|چرا \{name\}/)
})

test('edition settings import the saved site languages until the independent list is saved', () => {
  const { editionLanguages, editionPaths } = loadSource('src/i18n/publication-languages.ts')
  const previous = 'EN, ar, فا, fa, zh-CN, ar, unsupported'
  assert.deepEqual(editionLanguages('inherit', previous), ['en', 'ar', 'zh-cn'])
  assert.deepEqual(editionLanguages('tr،fr', previous), ['tr', 'fr'])
  assert.deepEqual(editionPaths(editionLanguages('ar,TR'), true), { ar: '/ar/blog', tr: '/tr/blog' })
  assert.deepEqual(editionPaths(editionLanguages('inherit')), { en: '/en' })
})

test('native catalog audit reads guest-visible bodies in stable ID windows', async () => {
  const cards = Array.from({ length: 25 }, (_, index) => ({ id: index + 1, title: 'Source ' + index,
    url: '/games/item-' + index, access: index === 1 ? 'MEMBERS' : 'PUBLIC' }))
  const queried = []
  const registry = { publicCatalogPage: async (kind, after, limit) => {
    assert.equal(kind, 'game')
    return cards.filter(card => card.id > after).slice(0, limit)
  } }
  const db = { gameTitle: { findMany: async ({ where }) => {
    queried.push(where.id.in)
    assert.equal(where.status, 'PUBLISHED')
    assert.equal(where.access, 'PUBLIC')
    assert.equal(where.audienceGroups, '')
    return where.id.in.filter(id => id !== 3).map(id => ({ id,
      content: id === 1 ? '<a href="/p/real">Real</a>' : '', summary: '<a href="/p/literal">Literal</a>' }))
  } } }
  const source = require('./connected-source-loader.cjs')({ '@/platform/database/prisma': { db }, '@/modules/content/server/registry': registry })
  const { nativeCatalogAuditWindow } = source('src/modules/seo/server/native-catalog-sources.ts')
  const first = await nativeCatalogAuditWindow('game', 0)
  assert.equal(first.next, 24)
  assert.equal(first.sources.length, 22)
  assert.equal(first.sources[0].content, '<a href="/p/real">Real</a>')
  assert.match(first.sources[1].content, /&lt;a href=/)
  assert.ok(!queried[0].includes(2))
  const next = await nativeCatalogAuditWindow('game', first.next)
  assert.deepEqual(next.sources.map(row => row.path), ['/games/item-24'])
  assert.equal(next.next, null)
  const cancelled = new AbortController()
  cancelled.abort()
  await assert.rejects(nativeCatalogAuditWindow('game', 0, cancelled.signal), { name: 'AbortError' })
})

test('native catalog audit uses the body representation of the public detail route', async () => {
  const link = '<a href="/p/linked">Link</a>'
  const makeTable = model => ({ findMany: async () => [model] })
  let showArtistBiography = true
  let showPersonBiography = true
  const db = {
    softwareTitle: makeTable({ id: 1, content: '', summary: link }),
    gameTitle: makeTable({ id: 1, content: link, summary: '' }),
    studio: makeTable({ id: 1, summary: link }),
    cinemaTitle: makeTable({ id: 1, summary: link }),
    musicAlbum: makeTable({ id: 1, description: link }),
    musicArtist: { findMany: async ({ where }) => {
      assert.equal(where.mergedIntoId, null)
      return [{ id: 1, bio: link }]
    } },
    cinemaPerson: { findMany: async ({ where }) => {
      assert.equal(where.mergedIntoId, null)
      assert.equal(where.credits.some.title.status, 'PUBLISHED')
      assert.equal(where.credits.some.title.audienceGroups, '')
      return [{ id: 1, bio: link }]
    } },
    product: makeTable({ id: 1, description: link }),
    businessProfile: makeTable({ id: 1, description: link }),
    promptTemplate: makeTable({ id: 1, summary: link }),
  }
  const registry = { publicCatalogPage: async kind => [{ id: 1, access: 'PUBLIC', title: 'Fixture', url: '/' + kind + '/1' }] }
  const source = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db },
    '@/modules/content/server/registry': registry,
    '@/modules/music/server/admin': { getMusicSettings: async () => ({ showArtistBiography }) },
    '@/modules/cinema/server/admin': { getCinemaSettings: async () => ({ showPersonBiography }) },
  })
  const { nativeCatalogAuditBatches, nativeCatalogAuditWindow } = source('src/modules/seo/server/native-catalog-sources.ts')
  const actual = new Map()
  for await (const batch of nativeCatalogAuditBatches()) for (const row of batch) actual.set(row.kind, row.content)
  for (const kind of ['software', 'studio', 'business', 'prompt']) assert.match(actual.get(kind), /&lt;a href=/)
  for (const kind of ['game', 'title', 'album', 'artist', 'person', 'product']) assert.match(actual.get(kind), /<a href="\/p\/linked"/)
  showArtistBiography = false
  showPersonBiography = false
  assert.deepEqual((await nativeCatalogAuditWindow('artist', 0)).sources, [])
  assert.deepEqual((await nativeCatalogAuditWindow('person', 0)).sources, [])
  registry.publicCatalogPage = async () => null
  assert.deepEqual(await nativeCatalogAuditWindow('game', 0), { sources: [], next: null })
})

test('form audit includes the first public presentation and escapes literal markup', () => {
  const load = require('./connected-source-loader.cjs')()
  const { DEFAULT_SETTINGS } = load('src/modules/forms/domain/forms.ts')
  const { publicFormSeoText } = load('src/modules/forms/domain/seo-text.ts')
  const steps = [{ id: 'one', title: 'First step', description: 'First description' },
    { id: 'two', title: 'Second step', description: 'Later description' }]
  const field = (id, type, extra = {}) => ({ id, type, label: id, required: false, options: [], ...extra })
  const form = {
    id: 1, slug: 'fixture', title: 'Title', description: '<a href="/p/literal">Literal</a>', published: true,
    successText: 'After submit secret', settings: { ...DEFAULT_SETTINGS, steps, closedMessage: 'Closed explanation' },
    fields: [field('hidden', 'hidden', { value: 'Hidden value', help: 'Hidden help' }),
      field('section', 'heading', { step: 'one' }), field('note', 'paragraph', { step: 'one', help: 'Public note' }),
      field('choice', 'radio', { step: 'one', options: ['Original option'] }),
      field('conditional', 'text', { step: 'one', help: 'Conditional text', showIf: [{ field: 'choice', op: 'eq', value: 'Original option' }] }),
      field('later', 'text', { step: 'two', help: 'Later text' })],
  }
  const copy = { 'field.choice.option.0': 'Translated option' }
  const open = publicFormSeoText(form, 'open', copy)
  for (const word of ['&lt;a href=', 'First step', 'Second step', 'First description', 'section', 'Public note', 'Translated option']) assert.ok(open.includes(word), word)
  for (const word of ['Hidden value', 'Hidden help', 'Conditional text', 'Later text', 'Later description', 'After submit secret', 'Original option']) assert.ok(!open.includes(word), word)
  assert.ok(!open.includes('<a '))
  const closed = publicFormSeoText(form, 'closed', copy)
  assert.ok(closed.includes('Closed explanation'))
  assert.ok(!closed.includes('Public note'))
  const conversational = publicFormSeoText({ ...form, settings: { ...form.settings, style: { ...form.settings.style, layout: 'conversational' } } }, 'open', copy)
  assert.ok(conversational.includes('Public note') && conversational.includes('Translated option'))
  assert.ok(!conversational.includes('Second step') && !conversational.includes('Later text'))
})

test('form audit follows live translation hashes, public eligibility and bounded cursors', async () => {
  const rows = Array.from({ length: 25 }, (_, index) => ({ id: index + 1, slug: `form-${index + 1}`, title: 'Form',
    published: true, description: 'Original', successText: '', fields: '[]', settings: '{}' }))
  rows[1].settings = '{"requireLogin":true}'
  rows[2].settings = '{"payment":{"enabled":true}}'
  rows[3].settings = '{"maxSubmissions":1,"closedMessage":"Full message"}'
  const keys = new Map()
  let enabled = true, locales = ['en']
  const db = { siteForm: { findMany: async ({ where, take }) => rows.filter(row => row.id > where.id.gt).slice(0, take) },
    setting: { findMany: async ({ where }) => where.key.in.flatMap(key => keys.has(key) ? [{ key, value: keys.get(key) }] : []) },
    formSubmission: { count: async () => 1 } }
  const load = require('./connected-source-loader.cjs')({ '@/platform/database/prisma': { db },
    '@/extensions/server/modules': { isModuleEnabled: async () => enabled },
    '@/modules/content/server/translations/editions': { siteEditions: async () => ({ codes: locales }) } })
  const { parseForm } = load('src/modules/forms/domain/forms.ts')
  const { formCopyHash } = load('src/modules/forms/server/localization.ts')
  const { publishedFormSeoWindow } = load('src/modules/forms/server/seo-text.ts')
  for (const row of [rows[0], rows[1], rows[2], rows[4], rows[24]]) {
    keys.set(`forms.translation.${row.id}.en`, JSON.stringify({ version: 1, draft: null, live: {
      source: row.id === 5 ? 'stale' : formCopyHash(parseForm(row)), values: { description: 'Published English body' },
    } }))
  }
  const original = await publishedFormSeoWindow(null, 0)
  assert.equal(original.next, 24)
  assert.ok(original.sources.some(row => row.path === '/forms/form-4' && row.content.includes('Full message')))
  assert.ok(!original.sources.some(row => ['/forms/form-2', '/forms/form-3'].includes(row.path)))
  const first = await publishedFormSeoWindow('en', 0)
  assert.deepEqual(first.sources.map(({ path, content }) => [path, content]), [['/en/forms/form-1', 'Published English body']])
  const next = await publishedFormSeoWindow('en', first.next)
  assert.deepEqual(next.sources.map(row => row.path), ['/en/forms/form-25'])
  assert.equal(next.next, null)
  locales = []
  assert.deepEqual((await publishedFormSeoWindow('en', 0)).sources, [])
  enabled = false
  assert.deepEqual(await publishedFormSeoWindow(null, 0), { sources: [], next: null, unavailable: [] })
})

test('crawler metadata is blocking for Googlebot and the installed default limited bots', () => {
  const { HTML_LIMITED_BOT_UA_RE } = require('next/dist/shared/lib/router/utils/html-bots')
  const { htmlLimitedBots } = require('../next.config.js')('phase-production-server')
  assert.ok(htmlLimitedBots.test('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'))
  for (const agent of ['Bingbot', 'DuckDuckBot', 'FacebookExternalHit', 'Slackbot', 'Chrome-Lighthouse', 'Google-InspectionTool']) {
    assert.equal(htmlLimitedBots.test(agent), HTML_LIMITED_BOT_UA_RE.test(agent), agent)
  }
  assert.equal(htmlLimitedBots.test('Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36'), false)
})
