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
const publication = loadSource('src/modules/content/domain/publication-locales.ts')
const { directionOfLanguage } = loadSource('src/i18n/language-direction.ts')
const { translationRequestScope, translatedDirection, translationDocumentNavigation } = loadSource('src/i18n/translation.ts')
const { englishInterfacePath, editionLink } = loadSource('src/i18n/site-navigation.ts')
test('English UI links stay within public routes and keep published slugs and filters', () => {
  for (const path of ['/products', '/games/slug', '/music/track/abc', '/prompts/library', '/games/category/a/b']) assert.equal(englishInterfacePath(path), true, path)
  for (const path of ['/en/admin','/cart','/checkout','/music/history','/cinema/history','/api','/en','/blog','/products//x',
    '/products\\x','/products/../admin','/products/%2e%2e','/products/%2Fadmin','/products/%252Fadmin','https://example.com/products','//example.com/products']) {
    assert.equal(englishInterfacePath(path), false, path)
  }
  assert.equal(editionLink('en', {}, '/games', '/play?category=abc#list'), '/en/play?category=abc#list')
  assert.equal(editionLink('ar', { '/p/info': '/ar/p/about' }, '/p/info', '/p/info#top'), '/ar/p/about#top')
  assert.equal(editionLink('en', {}, '/p/missing', '/p/missing'), '/p/missing')
  assert.equal(editionLink('en', {}, '/checkout', '/checkout'), '/checkout')
  assert.equal(editionLink('en', {}, '/en/games', '/en/games'), '/en/games')
  assert.equal(editionLink('fr', {}, '/', '/'), '/fr')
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
  for (const page of ['src/app/games/top/page.tsx', 'src/app/software/browse/page.tsx', 'src/app/cinema/[slug]/detail-view.tsx', 'src/components/forum/TopicView.tsx']) assert.match(read(page), /<SectionName id="/, page)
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
