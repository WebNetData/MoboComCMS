const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

// Minimal TS loader with "@/" path mapping (domain modules only import each other).
const cache = new Map()
function load(relative) {
  const file = path.resolve(__dirname, '..', relative.endsWith('.ts') ? relative : `${relative}.ts`)
  if (cache.has(file)) return cache.get(file).exports
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const mod = { exports: {} }
  cache.set(file, mod)
  const localRequire = (specifier) => (specifier.startsWith('@/') ? load(`src/${specifier.slice(2)}`) : specifier.startsWith('.') ? load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(file), specifier))) : require(specifier))
  new Function('require', 'module', 'exports', source)(localRequire, mod, mod.exports)
  return mod.exports
}

const mm = load('src/modules/navigation/domain/megamenu')
const tt = load('src/modules/site/domain/theme-templates')
const menus = load('src/modules/site/config/menus')
const { validateMenu, validateSite } = load('src/modules/site/config/validation')
const { menuNodes } = load('src/modules/navigation/domain/presentation')
const { sectionMenuPreset, mergeMenuPreset } = load('src/modules/navigation/domain/presets')
const contact = load('src/modules/site/domain/company-contact')
const { activeSectionItem } = load('src/modules/navigation/domain/active-section')

test('optional section hosts are explicit unique first-party aliases and retain the main identity origin', () => {
  const {checkSectionHosts,sectionHostRoute,mainSiteOrigin}=load('src/modules/site/domain/section-hosts')
  const sections=[{module:'hosting',base:'/cloud'},{module:'hosting',base:'/servers'},{module:'journal',base:'/blog'}],origin='https://mobocom.net'
  assert.equal(mainSiteOrigin('https://mobocom.net/evil'), '');assert.equal(mainSiteOrigin('https://user@mobocom.net'), '')
  const hosts=checkSectionHosts({'/cloud':' CLOUD.MOBOCOM.NET ','/blog':''},sections,origin);assert.deepEqual(hosts,{'/cloud':'cloud.mobocom.net'})
  assert.deepEqual(checkSectionHosts(hosts,sections,'https://www.mobocom.net'),hosts)
  for(const host of ['evil.net','mobocom.net','www.mobocom.net','https://cloud.mobocom.net','cloud.mobocom.net/path','cloud.mobocom.net:443','*.mobocom.net','mobocom.net.evil.net','-cloud.mobocom.net','cloud..mobocom.net','cloud.mobocom.net.'])assert.throws(()=>checkSectionHosts({'/cloud':host},sections,origin))
  assert.throws(()=>checkSectionHosts({'/cloud':'cloud.mobocom.net','/blog':'cloud.mobocom.net'},sections,origin),e=>e.status===409)
  assert.throws(()=>checkSectionHosts({'/admin':'admin.mobocom.net'},sections,origin));assert.throws(()=>checkSectionHosts([],sections,origin))
  const route=(path,host='cloud.mobocom.net')=>sectionHostRoute({host,path,hosts,sections,origin,aliases:{'/cloud':'/infra'}})
  assert.deepEqual(route('/'),{kind:'rewrite',path:'/cloud',base:'/cloud',module:'hosting'})
  for(const path of ['/cloud','/infra'])assert.equal(route(path).path,'/')
  for(const path of ['/servers','/servers/vps','/cloud/plans','/api/public/products','/_next/image','/logo.svg'])assert.equal(route(path).kind,'pass')
  for(const path of ['/api/auth/session','/api/auth/callback/credentials','/pay/merchant','/pay/merchant/terminals'])assert.equal(route(path).origin,origin)
  for(const path of ['/dashboard/cloud','/login','/admin/site','/admin/anything.js','/blog','/blog/a','/cloudish']){assert.equal(route(path).kind,'redirect');assert.equal(route(path).origin,origin)}
  assert.equal(route('/','mobocom.net'),null);assert.equal(route('/','evil.net'),null);assert.equal(route('/','cloud.mobocom.net@evil.net'),null)
})


test('one Cloud host keeps plural service paths, old Cloud links and private URLs separate', () => {
  const { cloudEntryLinks, sectionHostRoute, checkSectionHosts } = load('src/modules/site/domain/section-hosts')
  const { entryLink } = load('src/shared/routing/aliases')
  const origin = 'https://mobocom.net'
  const host = 'cloud.mobocom.net'
  const sections = ['/cloud', '/hosting', '/servers', '/domains'].map(base => ({ base, module: 'hosting' }))
  const hosts = checkSectionHosts({ '/cloud': host, '/servers': 'old.mobocom.net' }, sections, origin)
  const aliases = { '/cloud': '/infra', '/domains': '/names' }
  const link = path => entryLink(path, cloudEntryLinks(hosts, aliases, origin))
  const route = (path, name = host) => sectionHostRoute({ host: name, path, hosts, sections, aliases, origin })
  for (const path of ['/hosting', '/servers', '/domains']) {
    assert.equal(link(path + '?a=1#plans'), 'https://' + host + path + '?a=1#plans')
    assert.equal(route(path).kind, path === '/domains' ? 'rewrite' : 'pass')
  }
  assert.equal(link('/names'), 'https://' + host + '/domains')
  assert.equal(route('/names').path, '/domains')
  assert.equal(route('/domains').path, '/domains')
  assert.equal(link('/cloud'), 'https://' + host + '/')
  assert.equal(link('/cloud/status'), 'https://' + host + '/status')
  assert.equal(link('/infra/status'), 'https://' + host + '/status')
  assert.deepEqual(route('/status'), { kind: 'rewrite', path: '/cloud/status', base: '/cloud', module: 'hosting' })
  assert.equal(route('/infra/status').path, '/status')
  assert.equal(route('/status', 'old.mobocom.net').origin, 'https://' + host)
  assert.equal(link('/'), undefined)
  const onCloud = cloudEntryLinks(hosts, aliases, origin, host + ':443')
  assert.equal(entryLink('/', onCloud), origin + '/')
  assert.equal(entryLink('/?ref=cloud', onCloud), origin + '/?ref=cloud')
  assert.equal(entryLink('/cloud', onCloud), 'https://' + host + '/')
  assert.equal(route('/', 'old.mobocom.net').origin, 'https://' + host)
  assert.equal(route('/', 'old.mobocom.net').path, '/servers')
  for (const path of ['/cloud/dashboard', '/infra/dashboard', '/dashboard/cloud', '/api/hosting', '/domain', '//other.net/cloud', '/hosting-other', '/servers/private'])
    assert.equal(link(path), undefined)
  assert.equal(route('/cloud/dashboard/orders').origin, origin)
  assert.equal(route('/infra/dashboard/orders').path, '/cloud/dashboard/orders')
  for (const path of ['/dashboard', '/dashboard/']) {
    assert.deepEqual(route(path), { kind: 'redirect', path: '/cloud/dashboard', origin, base: '/cloud', module: 'hosting' })
  }
  assert.equal(route('/dashboard/club').path, '/dashboard/club')
  assert.equal(route('/dashboard', 'old.mobocom.net').path, '/dashboard')
  assert.equal(route('/dashboard', 'mobocom.net'), null)
  assert.deepEqual(cloudEntryLinks({}, aliases, origin), {})
})

test('Cloud canonical addresses follow the public entry registry and the configured host', async () => {
  const { checkSectionHosts } = load('src/modules/site/domain/section-hosts')
  const aliases = { '/cloud': '/infra', '/domains': '/names' }
  const sections = ['/cloud', '/hosting', '/servers', '/domains'].map(base => ({ base, module: 'hosting' }))
  const origin = 'https://site.example.invalid'
  let hosts = {}
  let unavailable = false
  const { cloudCanonicalUrls, cloudCanonicalUrl, cloudRequestOrigin } = require('./connected-source-loader.cjs')({
    react: { cache: fn => fn },
    '@/extensions/server/modules': { isModuleEnabled: async () => true },
    '@/modules/site/server/maintenance': {
      closedSectionPlugins: async () => new Set(),
      loadMaintenance: async () => ({ site: { enabled: false } }),
    },
    '@/modules/site/server/routes': {
      loadRouteAliases: async () => aliases,
      loadSectionHosts: async () => {
        if (unavailable) throw new Error('section settings unavailable')
        return { hosts }
      },
      sectionHostsOrigin: () => origin,
    },
    '@/modules/site/server/seo': { siteBase: async () => origin },
  })('src/modules/site/server/cloud-urls.ts')
  const canonicals = {
    '/cloud': origin + '/infra',
    '/hosting': origin + '/hosting',
    '/servers': origin + '/servers',
    '/domains': origin + '/names',
    '/cloud/status': origin + '/infra/status',
  }
  assert.deepEqual(Object.fromEntries(await cloudCanonicalUrls()), canonicals)
  const cloud = 'https://cloud.site.example.invalid'
  hosts = checkSectionHosts({ '/cloud': new URL(cloud).hostname }, sections, origin)
  assert.deepEqual(Object.fromEntries(await cloudCanonicalUrls()), canonicals)
  assert.equal(await cloudRequestOrigin(new URL(cloud).host + ':443'), cloud)
  assert.equal(await cloudRequestOrigin('unrelated.invalid'), null)
  assert.equal(await cloudCanonicalUrl('/cloud/status'), origin + '/infra/status')
  unavailable = true
  assert.equal(await cloudRequestOrigin(new URL(cloud).host), null)
  assert.equal(await cloudCanonicalUrl('/cloud/status'), origin + '/infra/status')
  for (const path of ['/cloud/dashboard', '/', '//outside.invalid', '/hosting/private']) {
    await assert.rejects(cloudCanonicalUrl(path), /registered public Cloud route/)
  }
})

test('cloud menu supplies valid public and member destinations through the shared mega menu', () => {
  const site = load('src/modules/site/config/defaults').defaultSite
  const cloud = site.navigation.filter(link => link.href === '/cloud')
  assert.equal(cloud.length, 1); assert.equal(validateSite(site), true)
  assert.equal(cloud[0].menuDisplay, 'mega'); assert.equal(cloud[0].menuColumns, 3)
  assert.deepEqual(cloud[0].children.map(link => link.href), ['/hosting', '/servers', '/domains', '/dashboard/cloud', '/dashboard/cloud/new', '/dashboard/tickets'])
  const publicCloud = menus.localizeMenu(cloud, 'fa')[0]
  assert.equal(publicCloud.label, 'موبوکام کلاد'); assert(publicCloud.children.every(link => link.description && link.icon))
})

test('cloud menu respects module-off and the owners saved visibility without modifying configuration', () => {
  const site = structuredClone(load('src/modules/site/config/defaults').defaultSite)
  const { hideDisabledModules } = load('src/modules/site/config/visibility')
  const runtime = { hosting: { enabled: false, paths: ['/cloud', '/hosting', '/servers', '/domains'] } }, before = JSON.stringify(site)
  assert.equal(hideDisabledModules(site, runtime).navigation.some(link => link.href === '/cloud'), false)
  assert.equal(JSON.stringify(site), before)
  site.navigation.find(link => link.href === '/cloud').enabled = false
  assert.equal(menus.localizeMenu(site.navigation, 'fa').some(link => link.href === '/cloud'), false)
})

test('section selection distinguishes query facets and selects only the most specific matching entry', () => {
  const items = [{key:'all',href:'/prompts/library'}, {key:'writing',href:'/prompts/library?category=WRITING'}, {key:'design',href:'/prompts/library?category=DESIGN'}, {key:'writing-images',href:'/prompts/library?category=WRITING&kind=IMAGE'}]
  assert.equal(activeSectionItem(items, '/prompts/library', 'category=WRITING&q=hello&page=2'), 'writing')
  assert.equal(activeSectionItem(items, '/prompts/library', 'category=WRITING&kind=IMAGE'), 'writing-images')
  assert.equal(activeSectionItem(items, '/prompts/library', 'category=DESIGN'), 'design')
  assert.equal(activeSectionItem(items, '/prompts/library', ''), 'all')
  assert.equal(activeSectionItem(items, '/prompts', ''), null)
  assert.equal(activeSectionItem([{key:'home',href:'/'}], '/prompts', ''), null)
  assert.equal(activeSectionItem([{key:'one',href:'/games/action'},{key:'two',href:'/games/action'}], '/games/action/example', ''), 'one')
  assert.equal(activeSectionItem([{key:'external',href:'https://external.invalid/prompts'},{key:'bad',href:'/%xy'}], '/prompts', ''), null)
})

test('section recipes include deep canonical categories and repeat safely without replacing owner edits', () => {
  let n = 0
  const bar = { items: [], quick: [{ label: 'همه', href: '/blog' }], categoryCatalog: [
    { key: 'c1', parentKey: null, label: 'والد', href: '/blog?category=a', icon: '' },
    { key: 'c2', parentKey: 'c1', label: 'فرزند', href: '/blog?category=b', inMenu: false },
    { key: 'c3', parentKey: 'c2', label: 'نوه', href: '/blog?category=c' },
  ] }
  const preset = sectionMenuPreset('blog', bar, () => 'recipe-'+ ++n), child = preset.children[0]
  assert.equal(child.icon, ''); assert.equal(child.children[0].enabled, false); assert.equal(child.children[0].children[0].href, '/blog?category=c')
  const custom = { ...preset, label: { fa: 'نام دلخواه', en: '' }, icon: '', enabled: false, menuDisplay: 'dropdown', children: [{ ...child, label: { fa: 'والد دلخواه', en: '' }, children: [] }] }
  const result = mergeMenuPreset([custom], sectionMenuPreset('blog', bar, () => 'again-'+ ++n))
  assert.equal(result.length, 1); assert.equal(result[0].label.fa, 'نام دلخواه'); assert.equal(result[0].icon, ''); assert.equal(result[0].enabled, false); assert.equal(result[0].menuDisplay, 'dropdown'); assert.equal(result[0].children[0].label.fa, 'والد دلخواه')
  assert.equal(result[0].children[0].children[0].children.length, 1); assert.equal(custom.children[0].children.length, 0)
  assert.deepEqual(mergeMenuPreset(result, preset), result)
})

test('section recipes reject oversized, duplicate and cyclic category forests rather than silently dropping data', () => {
  const node = { key: 'c1', parentKey: null, label: 'دسته', href: '/blog' }, base = { items: [], quick: [], categoryCatalog: [node] }
  assert.throws(() => sectionMenuPreset('blog', { ...base, categoryCatalog: Array.from({length:120},(_,i)=>({...node,key:'c'+i})) }), /ظرفیت/)
  assert.throws(() => sectionMenuPreset('blog', { ...base, categoryCatalog: [node,node] }), /تکراری/)
  assert.throws(() => sectionMenuPreset('blog', { ...base, categoryCatalog: [{ ...node,parentKey:'c1' }] }), /حلقه/)
  assert.throws(() => sectionMenuPreset('blog', { ...base, categoryCatalog: [{ ...node,parentKey:'c2' },{...node,key:'c2',parentKey:'c1'}] }), /حلقه/)
})

test('map imports use selected pin rather than map camera or city coordinates and never fetch a URL', () => {
  assert.deepEqual(contact.coordinatesFromMapLink('https://www.google.com/maps/place/example/@36.4745071,52.8729857,19z/data=!3d36.4634867!4d52.8577787!3m3!8m2!3d36.474506!4d52.872342?entry=ttu'), {latitude:36.474506,longitude:52.872342})
  assert.deepEqual(contact.coordinatesFromMapLink('https://www.openstreetmap.org/?mlat=0&mlon=0'), {latitude:0,longitude:0})
  assert.deepEqual(contact.coordinatesFromMapLink('https://maps.google.com/?q=-33.7,151.2'), {latitude:-33.7,longitude:151.2})
  for(const url of ['https://www.openstreetmap.org/?mlat=&mlon=', 'https://maps.google.com/?q=91,0', 'https://maps.google.com/?q=0,181', 'https://evil.invalid/?q=1,2', 'https://www.google.com@evil.invalid/?q=1,2', 'http://www.google.com/?q=1,2', 'javascript:alert(1)']) assert.throws(()=>contact.coordinatesFromMapLink(url), undefined, url)
})

test('contact settings remain optional, validate all channels and only build explicit public map URLs', () => {
  assert.equal(contact.normalizeCompanyContact(undefined).mapEnabled,false)
  assert.equal(contact.companyMapLinks(contact.emptyCompanyContact()), null)
  assert.equal(contact.contactSocialHref('telegram','@mobocom'), 'https://t.me/mobocom')
  assert.equal(contact.contactSocialHref('x','https://twitter.com/mobocom/'), 'https://x.com/mobocom')
  for(const value of [{phone:'bad'}, {email:'bad'}, {latitude:1}, {latitude:NaN,longitude:1}, {mapEnabled:true}, {zoom:20}, {address:'<script>'}, {telegram:'https://evil.invalid/mobocom'}, {instagram:'https://instagram.com/user?redirect=evil'}, {x:'javascript:evil'}]) assert.throws(()=>contact.normalizeCompanyContact(value))
  const value=contact.normalizeCompanyContact({latitude:36.474506,longitude:52.872342,mapEnabled:true,phone:'+98 111 222 3333',email:'owner@example.invalid'})
  const links=contact.companyMapLinks(value),url=new URL(links.embed)
  assert.equal(url.origin,'https://www.openstreetmap.org');assert.equal(url.searchParams.get('marker'),'36.474506,52.872342')
  // The about and contact map links to the map apps visitors use, built only from the saved pin (owner, 2026-10-28).
  assert.equal(links.coordinates,'36.474506,52.872342')
  assert.equal(new URL(links.neshan).origin,'https://neshan.org');assert.ok(links.neshan.includes('@36.474506,52.872342,'))
  assert.equal(new URL(links.balad).searchParams.get('latitude'),'36.474506');assert.equal(new URL(links.waze).searchParams.get('ll'),'36.474506,52.872342')
  assert.equal(new URL(links.osm).searchParams.get('mlat'),'36.474506')
  const defaults=load('src/modules/site/config/defaults').defaultSite
  assert.equal(validateSite({...defaults,contact:value}),true);assert.equal(validateSite({...defaults,contact:{...value,email:'bad'}}),false)
})

test('company map frame allowlist is limited to managed pages and Studio without broadening other policies', () => {
  const { contentSecurityPolicy } = load('src/platform/http/csp')
  for(const path of ['/p/about','/p/contact','/admin/studio']) assert.ok(contentSecurityPolicy({path,nonce:null,production:true}).split(';').find(s=>s.trim().startsWith('frame-src')).includes('https://www.openstreetmap.org'))
  for(const path of ['/builder-preview/97','/builder-preview/tpl-surface-a123']){
    const policy=contentSecurityPolicy({path,nonce:null,production:true})
    const frames=policy.split(';').find(s=>s.trim().startsWith('frame-src'))
    assert.deepEqual(frames.split(' ').filter(source=>source.includes('openstreetmap')),['https://www.openstreetmap.org/export/embed.html'])
    assert.equal(policy.replace(' https://www.openstreetmap.org/export/embed.html',''),contentSecurityPolicy({path:'/builder-preview/home',nonce:null,production:true}))
  }
  for(const path of ['/','/blog','/login','/api/admin/site','/builder-preview/tpl-archive-a123','/builder-preview/97/more','/builder-preview/tpl-surface-','/admin/builder/97']) assert.ok(!contentSecurityPolicy({path,nonce:null,production:true}).includes('openstreetmap.org'))
})

test('shared people navigation follows Music/Cinema switches without changing stored recipes', () => {
  const { siteLinkDisabled, hideDisabledModules } = load('src/modules/site/config/visibility')
  const off = { music: { enabled:false,paths:['/music'] },cinema:{ enabled:false,paths:['/cinema'] } }
  assert.equal(siteLinkDisabled('/celebrities',off),true)
  const musicOnly={...off,music:{...off.music,enabled:true}}
  assert.equal(siteLinkDisabled('/celebrities',musicOnly),false);assert.equal(siteLinkDisabled('/celebrities?role=actor',musicOnly),true);assert.equal(siteLinkDisabled('/celebrities?role=singer',musicOnly),false)
  const cinemaOnly={...off,cinema:{...off.cinema,enabled:true}}
  assert.equal(siteLinkDisabled('/celebrities?role=credit-COMPOSER',cinemaOnly),true);assert.equal(siteLinkDisabled('/celebrities?section=music',cinemaOnly),true);assert.equal(siteLinkDisabled('/celebrities?role=director',cinemaOnly),false)
  const original=load('src/modules/site/config/defaults').defaultSite,before=JSON.stringify(original),filtered=hideDisabledModules(original,off)
  assert.equal(filtered.navigation.some(i=>i.href==='/celebrities'),false);assert.equal(JSON.stringify(original),before)
})

test('header display choices and descriptions survive localization and visibility without rewriting legacy trees', () => {
  const child = { id: 'learn', label: { fa: 'آموزش', en: 'Learn' }, href: '/blog', icon: '', description: { fa: 'مطالب آموزشی', en: 'Learning articles' } }
  const links = [{ id: 'home', label: { fa: 'خانه', en: 'Home' }, href: '/', menuDisplay: 'mega', menuColumns: 4, description: { fa: 'بخش‌های سایت', en: 'Explore' }, children: [child, { ...child, id: 'hidden', enabled: false }] }]
  assert.equal(validateMenu(links), true)
  const before = JSON.stringify(links), projected = menus.localizeMenu(menus.filterMenu(links, () => true), 'fa')[0]
  assert.equal(projected.menuDisplay, 'mega'); assert.equal(projected.menuColumns, 4); assert.equal(projected.description, 'بخش‌های سایت')
  assert.equal(projected.children.length, 1); assert.equal(projected.children[0].description, 'مطالب آموزشی'); assert.equal(projected.children[0].icon, '')
  assert.equal(menus.localizeMenu(links, 'en')[0].children[0].description, 'Learning articles')
  assert.equal(JSON.stringify(links), before)
  assert.deepEqual(menus.localizeMenu([{ label: child.label, href: '/' }], 'fa'), [{ id: undefined, label: 'آموزش', href: '/' }])
})

test('header display configuration rejects unknown modes, wrong column types and invalid or oversized captions', () => {
  const link = { label: { fa: 'خانه', en: 'Home' }, href: '/' }
  for (const menuDisplay of ['html', '', 1, {}, true]) assert.equal(validateMenu([{ ...link, menuDisplay }]), false)
  for (const menuColumns of [0, 1, 5, '3', 3.5, null]) assert.equal(validateMenu([{ ...link, menuColumns }]), false)
  for (const description of ['raw', {}, { fa: 'a', en: 1 }, { fa: 'a'.repeat(181), en: '' }]) assert.equal(validateMenu([{ ...link, description }]), false)
  assert.equal(validateMenu([{ ...link, menuDisplay: 'dropdown', menuColumns: 3, description: { fa: '', en: '' } }]), true)
})

test('nested menus preserve old links, explicit icon removal and hidden ancestor semantics', () => {
  const links = [{ label: { fa: 'مجله', en: 'Magazine' }, href: '/blog', icon: '', children: [{ label: { fa: 'آموزش', en: 'Learn' }, href: '/blog?category=learn', icon: 'book' }] }]
  assert.equal(validateMenu(links), true)
  assert.equal(menus.localizeMenu(links, 'fa')[0].icon, '')
  assert.equal(menus.localizeMenu(links, 'fa')[0].children[0].label, 'آموزش')
  assert.deepEqual(menus.filterMenu([{ ...links[0], enabled: false }], () => true), [])
  assert.equal(links[0].children.length, 1, 'public filtering never mutates stored branches')
  assert.deepEqual(menus.filterMenu(links, link => !link.href.startsWith('/blog')), [])
})

test('menus bound depth/size, reject unsafe descendants, duplicate IDs and wrong child shapes', () => {
  const leaf = () => ({ label: { fa: 'یک', en: 'One' }, href: '/' })
  let tree = [leaf()]
  for (let i = 1; i < menus.MENU_DEPTH; i++) tree = [{ ...leaf(), children: tree }]
  assert.equal(validateMenu(tree), true)
  assert.equal(validateMenu([{ ...leaf(), children: tree }]), false)
  assert.equal(validateMenu(Array.from({ length: menus.MENU_ITEMS + 1 }, leaf)), false)
  for (const children of [{}, 'x', { length: 0 }]) assert.equal(validateMenu([{ ...leaf(), children }]), false)
  assert.equal(validateMenu([{ ...leaf(), children: [{ ...leaf(), href: 'javascript:alert(1)' }] }]), false)
  assert.equal(validateMenu([{ ...leaf(), icon: '<svg onload=x>' }]), false)
  assert.equal(validateMenu([{ ...leaf(), id: 'same' }, { ...leaf(), id: 'same' }]), false)
  const site = load('src/modules/site/config/defaults').defaultSite
  assert.equal(validateSite({ ...site, footerAccount: tree, footerExplore: [], automaticPageLinks: false }), true)
})

test('automatic categories keep canonical IDs, prune hidden families and apply menu-only overrides', () => {
  const nodes = [{ id: 1, parentId: null, label: 'root', href: '/a', icon: 'book' }, { id: 2, parentId: 1, label: 'child', href: '/b' }, { id: 3, parentId: 2, label: 'deep', href: '/c' }, { id: 4, parentId: null, label: 'other', href: '/d' }]
  const cfg = mm.defaultSectionConfig()
  assert.deepEqual(menuNodes(nodes, { ...cfg, nodeOverrides: { c1: { hidden: true } } }).map(n => n.id), [4])
  assert.deepEqual(menuNodes(nodes.map(n => n.id === 1 ? { ...n, inMenu: false } : n), cfg).map(n => n.id), [4])
  const displayed = menuNodes(nodes, { ...cfg, itemOrder: ['c4'], nodeOverrides: { c1: { label: 'Changed', icon: '' } } })
  assert.equal(displayed[0].id, 4); assert.equal(displayed[1].label, 'Changed'); assert.equal(displayed[1].icon, '')
  assert.equal(nodes[0].label, 'root'); assert.equal(nodes[0].icon, 'book')
})

test('section settings preserve custom trees, allow restoring automatic icons and reject executable links', () => {
  const cfg = mm.normalizeSectionConfig({ customItems: [{ label: { fa: 'تازه', en: 'New' }, href: '/games', children: [{ label: { fa: 'آرشیو', en: 'Browse' }, href: '/games/browse', icon: '' }] }], homeIcon: '', nodeOverrides: { c1: { icon: '', label: 'New' }, 'Windows PC': { hidden: true } } })
  assert.equal(cfg.customItems[0].children[0].icon, '')
  assert.equal(cfg.nodeOverrides.c1.icon, '')
  assert.equal(mm.normalizeSectionConfig({ homeIcon: null }, cfg).homeIcon, undefined)
  assert.throws(() => mm.normalizeSectionConfig({ customItems: [{ label: { fa: 'بد', en: 'Bad' }, href: 'data:text/html,test' }] }))
  assert.throws(() => mm.normalizeSectionConfig({ nodeOverrides: JSON.parse('{"__proto__":{"hidden":true}}') }))
  assert.equal(mm.normalizeSectionConfig({ links: [{ label: 'Saved', href: '/blog', enabled: false }] }).links[0].enabled, false)
  assert.throws(() => mm.normalizeSectionConfig({ links: [{ label: 'Bad', href: '/blog', enabled: 'false' }] }))
})

test('a category dropdown lists the sub-tree of one top-level category', () => {
  const nodes = [
    { id: 1, parentId: null, label: 'ویندوز', href: '/w' },
    { id: 2, parentId: 1, label: 'امنیت', href: '/w/s' },
    { id: 3, parentId: 2, label: 'آنتی‌ویروس', href: '/w/s/a' },
    { id: 4, parentId: 1, label: 'اداری', href: '/w/o' },
    { id: 5, parentId: null, label: 'اندروید', href: '/a' },
    { id: 6, parentId: 5, label: 'بازی', href: '/a/g' },
  ]
  const columns = mm.subtreeColumns(nodes, 1, { columns: 4, perColumn: 8, looseTitle: 'دسته‌های ویندوز' })
  assert.deepEqual(columns.map((c) => c.title), ['دسته‌های ویندوز', 'امنیت'])
  assert.deepEqual(columns[0].links.map((l) => l.label), ['اداری'])
  assert.deepEqual(columns[1].links.map((l) => l.label), ['آنتی‌ویروس'])
  assert.ok(!JSON.stringify(columns).includes('اندروید'), 'other top-level categories stay out')
  assert.deepEqual(mm.subtreeColumns(nodes, 6, { columns: 4, perColumn: 8, looseTitle: 'x' }), [])
})

test('hrefs and images accept only site paths and https', () => {
  assert.equal(mm.safeHref('/products?category=x'), '/products?category=x')
  assert.equal(mm.safeHref('https://example.com/a'), 'https://example.com/a')
  for (const bad of ['javascript:alert(1)', '//evil.com', 'http://x.com', 'data:text/html,1', '/a"onmouseover=1', ' /\\evil']) assert.equal(mm.safeHref(bad), '', bad)
  assert.equal(mm.safeImage('/uploads/a.jpg'), '/uploads/a.jpg')
  assert.equal(mm.safeImage('javascript:1'), '')
})

test('section settings clamp numbers and validate links and the promo', () => {
  const s = mm.normalizeSectionConfig({ columns: 40, linksPerColumn: 1, features: -2, links: [{ label: 'حراج', href: '/products?sale=1' }, { label: '', href: '' }] })
  assert.equal(s.columns, 6)
  assert.equal(s.linksPerColumn, 3)
  assert.equal(s.features, 0)
  assert.deepEqual(s.links, [{ label: 'حراج', href: '/products?sale=1' }])
  assert.throws(() => mm.normalizeSectionConfig({ links: [{ label: 'بد', href: 'javascript:1' }] }), /لینک/)
  assert.throws(() => mm.normalizeSectionConfig({ promo: { enabled: true, title: 'x', href: '' } }), /بنر/)
  const kept = mm.normalizeMegaConfig({ sections: { games: { enabled: false } } }, mm.defaultMegaConfig())
  assert.equal(kept.sections.games.enabled, false)
  assert.equal(kept.sections.software.enabled, true, 'untouched sections keep their settings')
})

test('category trees become columns: branches as columns, loose roots together', () => {
  const nodes = [
    { id: 1, parentId: null, label: 'لپ‌تاپ', href: '/c/1' },
    { id: 2, parentId: 1, label: 'گیمینگ', href: '/c/2' },
    { id: 3, parentId: 1, label: 'اداری', href: '/c/3' },
    { id: 4, parentId: null, label: 'کارت هدیه', href: '/c/4' },
    { id: 5, parentId: 99, label: 'یتیم', href: '/c/5' },
    { id: 6, parentId: null, label: 'موبایل', href: '/c/6' },
    { id: 7, parentId: 6, label: 'اندروید', href: '/c/7' },
  ]
  const columns = mm.treeColumns(nodes, { columns: 4, perColumn: 1, looseTitle: 'دسته‌ها' })
  assert.deepEqual(columns.map((c) => c.title), ['دسته‌ها', 'لپ‌تاپ', 'موبایل'])
  assert.deepEqual(columns[0].links.map((l) => l.label), ['کارت هدیه'], 'per-column limit applies')
  assert.equal(columns[1].href, '/c/1')
  assert.equal(mm.treeColumns(nodes, { columns: 1, perColumn: 5, looseTitle: 'x' }).length, 1)
})

test('facets split comma lists and rank by frequency', () => {
  assert.deepEqual(mm.facetCounts(['Action, RPG', 'RPG', 'Action', 'اکشن، RPG', ''], 2), [{ name: 'RPG', count: 3 }, { name: 'Action', count: 2 }])
})

test('built-in sections accept a placed landing page; other reserved slugs do not', () => {
  const place = (slug) => tt.validateTemplateMeta({ id: 'tpl-page-a1b2c3', name: 'x', status: 'draft', conditions: [], placement: { kind: 'section', slug } })
  assert.equal(place('software').placement.slug, 'software')
  assert.equal(place('games').placement.slug, 'games')
  assert.throws(() => place('admin'), /رزرو/)
  assert.throws(() => place('compare'), /رزرو/)
})

test('section bar entries follow the editor order and hide list', () => {
  const items = ['a', 'b', 'c', 'd'].map((key) => ({ key }))
  assert.deepEqual(mm.arrangeItems(items, { itemOrder: ['c', 'a'], hiddenItems: ['b'] }).map((i) => i.key), ['c', 'a', 'd'])
  assert.deepEqual(mm.arrangeItems(items, { itemOrder: [], hiddenItems: [] }).map((i) => i.key), ['a', 'b', 'c', 'd'])
  const cfg = mm.normalizeSectionConfig({ hiddenItems: ['x', 'x', '', 5], itemOrder: 'bad', maxItems: 99, showSearch: false })
  assert.deepEqual(cfg.hiddenItems, ['x', '5'])
  assert.deepEqual(cfg.itemOrder, [])
  assert.equal(cfg.maxItems, 20)
  assert.equal(cfg.showSearch, false)
  assert.equal(cfg.showQuick, true)
  // Settings saved before these options existed keep working.
  const old = mm.normalizeSectionConfig({}, { enabled: true, columns: 4, linksPerColumn: 8, features: 2, links: [], hideAutoLinks: false, promo: { enabled: false, title: '', text: '', href: '', image: '', cta: '' } })
  assert.deepEqual([old.hiddenItems, old.itemOrder, old.maxItems, old.showSearch], [[], [], 0, true])
})

test('the site header: it can stay at the top, its links carry icons, and the account menu and the phone drawer close properly', () => {
  const fs = require('node:fs'), path = require('node:path')
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const client = read('src/themes/code/mobocom/client.tsx'), css = read('src/themes/code/mobocom/theme.css'), icons = read('src/themes/code/mobocom/icons.tsx')
  // A sticky header inside a wrapper as tall as itself never sticks: the wrapper that names the theme is not a box.
  assert.match(client, /<div data-code-theme="mobocom" className="mb-shell"><MobocomHeader/)
  assert.match(css, /\n\.mb-shell \{ display: contents; \}/)
  const headerStyle = css.match(/\n\.mb-header \{([^}]+)\}/)?.[1] || ''
  assert.match(headerStyle, /\bposition:\s*sticky;/)
  assert.match(headerStyle, /(?:^|;)\s*top:\s*0;/)
  assert.match(headerStyle, /--mb-chrome:\s*98%;/)
  // Other pages pin their side columns 76px from the top: the bar is never taller than that.
  assert.match(headerStyle, /\bpadding-block:\s*10px 2px;/)
  assert.match(css, /\n\.mb-header-bar \{[^}]*min-height: 62px;/)
  // Two tiers: the links hang under the header without adding to its height (flush with the top row, over the header's
  // 2px of padding, so the two read as one card), and a spacer keeps the page clear of them at the top.
  assert.match(css, /\n\.mb-navbar \{ position: absolute; inset-inline: 0; top: calc\(100% - 2px\);/)
  assert.match(client, /<div className="mb-navbar-space" aria-hidden="true"\/>/)
  // Away, the links are hidden from the keyboard too, and focus inside them always brings them back.
  assert.match(css, /\.mb-header\[data-nav-away\] \.mb-navbar \{[^}]*visibility: hidden;/)
  assert.match(client, /<div className="mb-navbar" onFocus=\{\(\) => setNavAway\(false\)\}>/)
  // Inside a section its own bar rides under the header (74px) and the site links wait for the top of the page.
  assert.match(css, /html\[data-design="mobocom"\] \.mm-bar-wrap \{ position: sticky; top: 74px;/)
  assert.match(client, /const sectionBar = document\.querySelector\('\.mm-bar-wrap'\)/)
  // The member's picture rides in the session (refreshed by the check that runs on every request), so the header, the
  // dashboard and the admin shell can draw it without another request; the forum reads the same canonical picture.
  const auth = read('src/modules/identity/auth.ts')
  assert.match(auth, /select: \{ status: true, passwordChangedAt: true, sessionsRevokedAt: true, loginPolicy: true, name: true, telegramPhoto: true, userProfile: \{ select: \{ avatar: true \} \} \}/)
  assert.match(auth, /token\.picture = pictureOf\(current\) \|\| null/)
  assert.match(auth, /session\.user\.image = typeof token\.picture === 'string' && token\.picture \? token\.picture : null/)
  assert.match(read('src/app/dashboard/layout.tsx'), /<AccountShell>/)
  assert.match(read('src/app/admin/layout.tsx'), /<AdminLayout\b[^>]*>\{children\}<\/AdminLayout>/)
  for (const shell of ['src/app/dashboard/AccountShell.tsx', 'src/app/admin/AdminLayout.tsx']) assert.match(read(shell), /session\?\.user\?\.image \? <img src=\{session\.user\.image\} alt="" \/> : initial/, shell)
  assert.match(read('src/modules/forum/server/forum.ts'), /avatar: pictureOf\(user\)/)
  assert.match(read('src/modules/forum/server/forum.ts'), /await ensureUserProfiles\(ids\)/)
  // An article tells its whole path once: home, the magazine, the categories above it, its category, the title — on the page and to search engines.
  const article = read('src/modules/site/server/pages/blog/[slug]/page.tsx')
  assert.match(article, /const tagList = postCategories\(post\)/)
  assert.match(article, /const filedUnder = post\.category \?\? tagList\[0\] \?\? null/)
  assert.match(article, /depth < 4/, 'a loop in the category tree cannot hang the page')
  assert.match(article, /breadcrumbJsonLd\(base, \[\.\.\.trail\.map/)
  assert.doesNotMatch(article, /breadcrumbs=\{\[/, 'the header no longer repeats the path above the navigation')
  // A wrapper around the header must not be a box, or the header cannot stay at the top (the journal had one).
  assert.match(read('src/app/journal-design.css'), /\.journal-header-shell \{\n  display: contents;\n\}/)
  // Every icon the navigation or the menus name exists in the theme's own set (an unknown one would show the shield).
  const named = [...client.matchAll(/(?:name="|: ')([a-z]+)(?="|')/g)].map((m) => m[1]).filter((name) => /^[a-z]+$/.test(name))
  const used = new Set([...Object.values(Object.fromEntries([...client.matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1] + m[2], m[2]]))), ...[...client.matchAll(/Icon name="(\w+)"/g)].map((m) => m[1]), 'home', 'sparkles', 'logout', 'grid'])
  assert.ok(named.length > 5)
  for (const name of used) assert.ok(new RegExp('\\n  ' + name + ': ').test(icons), 'icon ' + name)
  // The ruler that decides how many links fit measures the same content as the links themselves.
  assert.match(client, /mb-nav-measure" aria-hidden="true">\{links\.map\(link => <span key=\{link\.id \|\| link\.href\}><EntryIcon link=\{link\}\/>/)
  // Popovers close on Escape, a press outside and a change of address; the drawer also holds the page still.
  assert.match(client, /function useDismiss\(/)
  assert.equal((client.match(/useDismiss\(/g) || []).length, 3)
  assert.match(client, /document\.body\.style\.overflow = 'hidden'/)
  assert.match(client, /return \(\) => \{ document\.body\.style\.overflow = before;/)
  assert.match(client, /role="dialog" aria-modal="true"/)
  // Motion is dropped for readers who ask for less.
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.mb-pop, \.mb-drawer, \.mb-drawer-shade \{ animation: none; \}/)
  // A crafted header, not a generated one (owner, 2026-11-10): no glass, glow, hue gradient or looping motion. The
  // wordmark carries the colour; the current section is a short accent rule; the main action is the accent with its
  // own readable ink.
  for (const gone of ['mb-aurora', 'mb-nav-beat', 'mb-nav-glider', 'mb-progress', 'mb-nav-in .5s', 'saturate(1.9)']) assert.ok(!css.includes(gone), gone)
  assert.doesNotMatch(client, /mb-nav-glider|mb-progress|data-nav-item/)
  const headerCss = css.slice(css.indexOf('/* header (2026-11-10)'), css.indexOf('\n.mb-breadcrumbs { margin-top'))
  assert.ok(headerCss.length > 2000, 'the header block is where the rules expect it')
  assert.doesNotMatch(headerCss, /#ec4899|backdrop-filter: (?:blur|saturate)|animation: [^;]*infinite|background-clip: text/)
  assert.match(headerCss, /\.mb-nav-entry\[aria-current=page\]::after[^{]*\{[^}]*height: 2px;[^}]*background: var\(--primary\);/)
  assert.match(headerCss, /\n\.mb-account \{[^}]*background: var\(--primary\); color: var\(--on-primary\) !important;/)
  // The menus' link panel and the section bars follow the same rules (2026-11-12): a solid surface, one accent, no
  // glass, second hue, gradient or entrance and sliding motion; the current item carries the 2px accent rule.
  const branchCss = read('src/components/site/NavigationBranch.module.css')
  assert.doesNotMatch(branchCss, /backdrop-filter|gradient\(|#22d3ee|animation|@keyframes|translateX\(/)
  assert.match(branchCss, /\.floating \{[^}]*background: var\(--card\);/)
  const sectionBar = read('src/app/media-design.css').match(/\.md-subnav[^\n]*/g).join('\n')
  assert.doesNotMatch(sectionBar, /backdrop-filter|rgba\(/)
  assert.match(sectionBar, /\.md-subnav-links a\.is-active \{[^}]*box-shadow: inset 0 -2px 0 var\(--md-accent\);/)
  const megaBar = read('src/app/megamenu.css')
  assert.doesNotMatch(megaBar, /#ec4899|backdrop-filter|@keyframes|translateY\(-|scale\(1\.0/)
  assert.match(megaBar, /\.mm-bar-home\.is-active, \.mm-bar-link\.is-active \{[^}]*box-shadow: inset 0 -2px 0 var\(--mm-accent\);/)
  for (const theme of ['src/themes/code/mobocom/theme.css', 'src/themes/generated.css']) assert.match(read(theme), /\.mm-bar-wrap::before \{[^}]*background: var\(--bg\); \}/, theme)
  // The stylesheet the site loads is the generated one; it must carry the same header.
  assert.ok(read('src/themes/generated.css').includes('.mb-shell { display: contents; }'), 'run scripts/generate-extensions.mjs')
})

test('cinema, games, software and the forum take the width of the header and are told how to use it', () => {
  const fs = require('node:fs'), path = require('node:path')
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const css = read('src/app/sections-wide.css'), layout = read('src/app/layout.tsx')
  // Section widths follow section styles; the owner's shared native-select fix loads last.
  const imports = [...layout.matchAll(/^import '\.\/([\w\/-]+\.css)'/gm)].map((m) => m[1])
  assert.deepEqual(imports.slice(-2), ['sections-wide.css', 'selects.css'])
  // Music, film & series and games in the light theme (owner, 2026-10-27): after the sections' own styles.
  assert.ok(imports.indexOf('media-light.css') > Math.max(imports.indexOf('media-design.css'), imports.indexOf('games-portal.css'), imports.indexOf('games-posts.css')), 'the light theme loads after the sections')
  const light = read('src/app/media-light.css')
  for (const rule of ['html[data-theme="light"] .md-cinema {', 'html[data-theme="light"] .md-games {', 'html[data-theme="light"] .md-music :is(.mu-hero, .mu-detail-hero) {', '.md-page a.mu-playlist { color: #fff; }']) assert.ok(light.includes(rule), rule)
  assert.doesNotMatch(light, /html\[data-theme="dark"\]/, 'the dark theme is left as it was')
  for (const section of ['cinema', 'games', 'software', 'forum']) assert.ok(css.includes(`.md-${section} .container:not(.mm-bar)`), section)
  assert.match(css, /width: var\(--mb-chrome, min\(1680px, 100% - 48px\)\); max-width: none; padding-inline: 0; \}/)
  // Every page (owner, 2026-10-27): 95–98% of the window. A page's column takes the theme's width, a column inside
  // another fills it, and the panels fill the space beside their menu.
  assert.match(css, /html\[data-design="mobocom"\] \.container:not\(\.mm-bar\) \{ width: var\(--mb-chrome\); max-width: none; padding-inline: 0; \}/)
  assert.match(css, /html\[data-design="mobocom"\] :is\(\.container, \.app-main\) \.container:not\(\.mm-bar\) \{ width: 100%; \}/)
  assert.match(css, /html\[data-design\] \.app-shell \.app-main, \.app-main > \.container, \.app-main > main \{ max-width: none; \}/)
  for (const file of ['src/themes/code/mobocom/theme.css', 'src/themes/generated.css']) {
    assert.ok(read(file).includes('html[data-design="mobocom"] { --mb-chrome: min(97%, 100% - 32px); }'), file)
    assert.ok(read(file).includes('@media (max-width: 620px) { html[data-design="mobocom"] { --mb-chrome: calc(100% - 20px); } }'), file)
  }
  // A short shelf takes half a row with its cards capped (a poster never grows into a billboard); full shelves share the width.
  assert.match(css, /\.md-cinema \.md-body > :has\(\.md-rail\):not\(:has\(\.md-rail > :nth-child\(6\)\)\) \{ grid-column: auto;/)
  assert.match(css, /\.md-rail \{ grid-auto-columns: calc\(\(100% - 3 \* 20px\) \/ 4\); \}/)
  assert.match(css, /\.md-games:has\(> \.gv-rail-slot\) \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); grid-auto-flow: dense; \}/, 'only the games home becomes a grid, not every games page')
  // Rules written after the sections' own media queries bring the phone sizes with them.
  assert.match(css, /@media \(max-width: 640px\) \{ \.md-games \.gx-rail-track \{ grid-auto-columns: 42%; \} \}/)
  // The forum's one-column layout is left alone: a second column there squeezed a topic to a sliver.
  assert.doesNotMatch(css, /\.fx-layout-wide/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
})

test('every menu has one admin page: header, section bars, footer and automatic pages (owner, 2026-10-28)', () => {
  const fs = require('node:fs'), path = require('node:path')
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const page = read('src/app/admin/menus/page.tsx')
  for (const tab of ["id: 'header'", "id: 'sections'", "id: 'footer'", "id: 'pages'"]) assert.ok(page.includes(tab), tab)
  // Each menu keeps its owner: site settings with the revision claim, the section bars' own save, a page's own flag.
  assert.match(page, /fetch\('\/api\/admin\/site', \{ method: 'PUT', headers: \{ 'Content-Type': 'application\/json', 'If-Match': revision \}/)
  assert.match(page, /<MegaMenuManager embedded \/>/)
  assert.match(page, /fetch\('\/api\/admin\/cms\?type=pages', \{ method: 'PATCH'[^\n]+JSON\.stringify\(\{ id: page\.id, showInNav \}\)/)
  for (const list of ["key: 'footer'", "key: 'footerExplore'", "key: 'footerAccount'"]) assert.ok(page.includes(list), list)
  // Old addresses and links land on it; the sidebar lists it once; Studio points to it instead of editing menus.
  assert.match(read('src/app/admin/mega-menu/page.tsx'), /redirect\('\/admin\/menus\?tab=sections'\)/)
  const layout = read('src/app/admin/AdminLayout.tsx')
  assert.match(layout, /href: '\/admin\/menus', label: L\('مدیریت منوها[^\n]+perm: 'settings\.manage'/)
  assert.doesNotMatch(layout, /href: '\/admin\/mega-menu'/)
  const studio = read('src/app/admin/studio/DesignTab.tsx')
  assert.match(studio, /href="\/admin\/menus"/)
  assert.doesNotMatch(studio, /MenuTreeEditor|MenuSectionPicker/)
})

test('page design templates: about, contact with its form, legal documents, chosen per page (owner, 2026-10-28)', async () => {
  const fs = require('node:fs'), path = require('node:path')
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const layout = load('src/modules/site/server/page-layout')
  for (const choice of ['none', 'about', 'contact', 'legal']) assert.equal(layout.validatePageLayout({ companyPanel: choice }).companyPanel, choice)
  assert.throws(() => layout.validatePageLayout({ companyPanel: 'landing' }))
  // The page route hands the page's own text and form to the chosen template; the plain layout stays for the rest.
  const route = read('src/modules/site/server/pages/p/[slug]/page.tsx')
  assert.match(route, /template === 'about' && <AboutTemplate title=\{title\} body=\{templateBody\} \/>/)
  assert.match(route, /template === 'contact' && <ContactTemplate title=\{title\} body=\{templateBody\} form=\{attachedForm\} \/>/)
  assert.match(route, /attachedPageForm\(layout\)/)
  let published = null
  let liveCopy = null
  const source = require('./connected-source-loader.cjs')({
    '@/modules/forms/server/service': { publicFormBySlug: async slug => slug === 'contact' ? published : null },
    '@/platform/database/prisma': { db: { setting: { findMany: async () => liveCopy ? [liveCopy] : [] } } },
    '@/modules/content/server/translations/editions': { siteEditions: async () => ({ codes: ['en'] }) },
    '@/extensions/server/modules': { isModuleEnabled: async () => true },
  })
  const { DEFAULT_SETTINGS } = source('src/modules/forms/domain/forms.ts')
  const { attachedPageForm } = source('src/modules/site/server/page-form.ts')
  const contactLayout = { companyPanel: 'contact', formSlug: 'contact' }
  assert.equal(await attachedPageForm(contactLayout), null)
  published = { state: 'open', form: { id: 1, title: 'Contact', slug: 'contact', published: true, description: '', successText: '',
    fields: [{ id: 'hidden', label: 'Hidden', type: 'hidden', required: false, options: [], value: 'server-only' }],
    settings: { ...DEFAULT_SETTINGS, notifyEmails: ['private@example.invalid'] } } }
  const attached = await attachedPageForm(contactLayout)
  assert.equal(attached.state, 'open')
  assert.equal(attached.form.title, 'Contact')
  assert.deepEqual(attached.form.settings.notifyEmails, [])
  assert.equal(attached.form.fields[0].value, undefined)
  assert.equal(await attachedPageForm({ ...contactLayout, companyPanel: 'legal' }), null)
  const { formCopyHash } = source('src/modules/forms/server/localization.ts')
  liveCopy = { key: 'forms.translation.1.en', value: JSON.stringify({ version: 1, draft: null, live: {
    source: formCopyHash(published.form), values: { title: 'English contact' },
  } }) }
  const translated = await attachedPageForm(contactLayout, 'en')
  assert.equal(translated.form.title, 'English contact')
  assert.equal(translated.translationLocale, 'en')
  assert.deepEqual(translated.form.settings.notifyEmails, [])
  assert.equal(translated.form.fields[0].value, undefined)
  assert.match(route, /template === 'legal' && <LegalTemplate title=\{title\} body=\{templateBody\} updatedAt=\{page\.updatedAt\} related=\{related\} \/>/)
  assert.match(route, /const hasLegacy = template === 'none' &&/)
  // Pages admin names the template and opens a new page with it; the seed gives starter pages theirs and a contact form.
  const admin = read('src/app/admin/pages/page.tsx')
  assert.match(admin, /key: 'companyPanel', label: 'قالب طراحی صفحه[^\n]+value: 'legal'/)
  for (const link of ['new=1&companyPanel=about', 'new=1&companyPanel=contact&formSlug=contact', 'new=1&companyPanel=legal']) assert.ok(admin.includes(link), link)
  const seed = read('prisma/seed.cjs')
  assert.match(seed, /contact: \{ companyPanel: 'contact', formSlug: 'contact' \}, terms: \{ companyPanel: 'legal' \}, refund: \{ companyPanel: 'legal' \}/)
  assert.match(seed, /if \(seedDemoData && !await prisma\.siteForm\.findUnique\(\{ where: \{ slug: 'contact' \}/, 'the starter form is created only for explicit demo seeding when absent')
  assert.doesNotMatch(seed, /showInNav: true/, 'starter pages do not join the header by themselves')
  // The breadcrumb is one capsule, in the theme and its bundle alike.
  for (const file of ['src/themes/code/mobocom/theme.css', 'src/themes/generated.css']) assert.match(read(file), /\.mb-crumbs \{ display: inline-flex;/, file)
  assert.match(read('src/themes/code/mobocom/client.tsx'), /<span className="mb-crumbs">/)
})

test('whole-page templates in the page builder and the starter terms (owner, 2026-10-28)', () => {
  const fs = require('node:fs'), path = require('node:path')
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const { PAGE_TEMPLATES } = load('src/modules/site/domain/builder-templates')
  assert.deepEqual(PAGE_TEMPLATES.map((template) => template.id), ['page-foreign-payment', 'page-service', 'page-campaign', 'page-saas', 'page-launch', 'page-course', 'page-agency', 'page-event', 'page-coming-soon'])
  for (const template of PAGE_TEMPLATES) assert.ok(template.doc.sections.length >= 4, template.id)
  // The payment page's order form is the form builder's own «پرداخت سایت خارجی» template, found by its address.
  const pay = PAGE_TEMPLATES[0].doc.sections.flatMap((section) => section.columns.flatMap((column) => column.widgets))
  assert.equal(pay.find((widget) => widget.type === 'form').props.slug, 'foreign-payment')
  assert.match(read('src/modules/forms/domain/forms.ts'), /build: \(\) => \(\{ slug: 'foreign-payment'/)
  assert.deepEqual(PAGE_TEMPLATES[0].doc.sections.map((section) => section.anchor).filter(Boolean), ['order', 'faq'])
  // Offered by the template API, the panel and «＋ صفحهٔ جدید»; a missing form is made as a draft, never published.
  assert.match(read('src/modules/site/server/http/builder/templates.ts'), /pageBundled: PAGE_TEMPLATES\.map\(summary\)/)
  assert.match(read('src/app/admin/builder/editor.tsx'), /get\('template'\)[\s\S]+if \(asked && !next\.sections\.length\)/)
  assert.match(read('src/app/admin/builder/template-forms.ts'), /JSON\.stringify\(\{ \.\.\.template\.form, published: false \}\)/)
  assert.match(read('src/app/admin/pages/page.tsx'), /router\.push\(`\/admin\/builder\/\$\{data\.id\}\$\{template \? `\?template=\$\{template\.id\}` : ''\}`\)/)
  // The starter terms cover the services offered and promise only what a product page states.
  const terms = read('prisma/starter-content/terms.fa.html')
  for (const part of ['خدمات ارزی و پرداخت در سایت‌های خارجی', 'محصولات دیجیتال، اکانت‌ها و گیفت کارت‌ها', 'محدودیت مسئولیت', 'حل اختلاف و قانون حاکم']) assert.ok(terms.includes(part), part)
  assert.ok((terms.match(/<h2>/g) || []).length >= 15)
  assert.match(read('prisma/seed.cjs'), /readFileSync\(require\('node:path'\)\.join\(__dirname, 'starter-content', 'terms\.fa\.html'\)/)
})

test('the member dashboard: one quiet system, and a menu entry is current only at its own address', () => {
  const fs = require('node:fs'), path = require('node:path')
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const shell = read('src/app/dashboard/AccountShell.tsx'), home = read('src/app/dashboard/OverviewHome.tsx'), css = read('src/app/account-design.css')
  // /dashboard/order (new order) is not current on /dashboard/orders: a page is current at its address and below it only.
  assert.match(shell, /const isOn = \(href: string, exact\?: boolean\) => pathname === href \|\| \(!exact && pathname\.startsWith\(`\$\{href\}\/`\)\)/)
  const isOn = (pathname) => (href, exact) => pathname === href || (!exact && pathname.startsWith(`${href}/`))
  assert.equal(isOn('/dashboard/orders')('/dashboard/order'), false)
  assert.equal(isOn('/dashboard/orders/12')('/dashboard/orders'), true)
  assert.equal(isOn('/dashboard/cloud/servers')('/dashboard/cloud', true), false)
  // Owner, 2026-11-10: not "designed by AI". No light under the pointer, counting figures or greeting headline; the
  // member's name is the title. The stylesheet carries no glass, glow, hue gradient, looping or entrance motion.
  assert.ok(!fs.existsSync(path.resolve(__dirname, '..', 'src/app/dashboard/Spotlight.tsx')))
  assert.doesNotMatch(shell, /Spotlight/)
  assert.doesNotMatch(home, /function Count\(|requestAnimationFrame|function Greeting\(|ud-wallet-chip/)
  assert.match(home, /<h1>\{data\.user\.name\}<\/h1>/)
  assert.doesNotMatch(css, /backdrop-filter: (?:saturate|blur)|animation:|@keyframes|#8b5cf6|#4c1d95|translateY\(-|spot-[xyo]|0 0 18px|scale\(1\.\d+\)/)
  // The current page is the header's mark: a 2px accent rule; the wallet's action is the accent ink, not a coloured slab.
  assert.match(css, /\.member-shell \.ws-item\.side-link-active::before \{ width: 2px; box-shadow: none; background: var\(--primary\); \}/)
  assert.match(css, /\.member-shell \.app-main \.ud-kpi\.is-wallet \{[^}]*background: var\(--card\);/)
  assert.match(css, /\.member-shell \.app-main \.dt-balance \{[^}]*background: var\(--card\); color: var\(--text\);/)
})

test('public cart continuation preserves the requested language without changing payment and product routes', () => {
  const { storeCartLocale, storeCheckoutLocale, storeCheckoutLanguagePath } = load('src/modules/checkout/domain/language')
  const { guestCartCopy } = load('src/modules/store/domain/guest-cart-copy')
  const { guestCartDictionaryCoverage, sharedCartDictionaryCoverage } = load('src/i18n/dictionary-coverage')
  const { sharedCartPageCopy } = load('src/modules/store/domain/shared-cart-page-copy')
  const { translatedLocales } = load('src/i18n/publication-languages')
  const coverage = guestCartDictionaryCoverage(translatedLocales)
  const sharedCoverage = sharedCartDictionaryCoverage(translatedLocales)
  const values = copy => {
    const { share, ...cart } = copy
    return { ...cart, ...Object.fromEntries(Object.entries(share).map(([field, value]) => ['share.' + field, value])) }
  }
  const source = values(guestCartCopy('fa'))
  const sharedSource = sharedCartPageCopy('fa')
  const sharePath = '/shared-cart/' + 'a'.repeat(48)
  const placeholders = value => (value.match(/\{[a-z]+\}/g) || []).sort()
  assert.equal(coverage.total, 54)
  assert.equal(sharedCoverage.total, 14)
  for (const locale of translatedLocales) {
    const copy = guestCartCopy(locale)
    assert.equal(coverage.live[locale], coverage.total)
    assert.equal(sharedCoverage.live[locale], sharedCoverage.total)
    const translated = values(copy)
    assert.deepEqual(Object.keys(translated).sort(), Object.keys(source).sort(), locale)
    for (const [field, value] of Object.entries(source)) {
      assert.ok(translated[field].trim(), locale + ' ' + field)
      assert.deepEqual(placeholders(translated[field]), placeholders(value), locale + ' ' + field)
    }
    assert.equal(storeCartLocale(locale), locale)
    assert.equal(storeCheckoutLocale(locale), locale === 'en' ? 'en' : 'fa', 'checkout payment language')
    assert.equal(storeCheckoutLanguagePath('/checkout/cart', locale), '/checkout/cart?locale=' + locale)
    assert.equal(storeCheckoutLanguagePath('/dashboard/orders/42/gift', locale), '/dashboard/orders/42/gift?locale=' + locale)
    assert.equal(storeCheckoutLanguagePath('/dashboard/orders/42/gift/private', locale), '/dashboard/orders/42/gift/private')
    assert.equal(storeCheckoutLanguagePath('/cart?campaign=sample#cart', locale), '/cart?campaign=sample&locale=' + locale + '#cart')
    assert.equal(storeCheckoutLanguagePath('/cart?locale=en', locale), '/cart?locale=en')
    assert.equal(storeCheckoutLanguagePath('/checkout/product/sample?variant=42', locale), '/checkout/product/sample?variant=42&locale=' + locale)
    assert.equal(storeCheckoutLanguagePath('/products/sample?variant=42', locale), '/products/sample?variant=42&locale=' + locale)
    assert.equal(storeCheckoutLanguagePath('/products/%2Foutside', locale), '/products/%2Foutside')
    assert.equal(storeCheckoutLanguagePath('/api/cart', locale), '/api/cart')
    assert.equal(storeCheckoutLanguagePath(sharePath, locale), sharePath + '?locale=' + locale)
    assert.equal(storeCheckoutLanguagePath('/shared-cart/not-a-token', locale), '/shared-cart/not-a-token')
    const shared = sharedCartPageCopy(locale)
    assert.deepEqual(Object.keys(shared).sort(), Object.keys(sharedSource).sort(), locale)
    for (const [field, value] of Object.entries(sharedSource)) {
      assert.ok(shared[field].trim(), locale + ' ' + field)
      assert.deepEqual(placeholders(shared[field]), placeholders(value), locale + ' ' + field)
    }
  }
  assert.equal(storeCartLocale(['ar', 'fa']), 'fa')
  assert.equal(storeCheckoutLanguagePath('/checkout/product/sample', 'en'), '/checkout/product/sample?locale=en')
})

test('checkout catalogs cover the same UI phrases and preserve interpolation in each publication language', async () => {
  const { translatedLocales } = load('src/i18n/publication-languages')
  const { checkoutCopy, checkoutDictionaryCoverage } = require('./connected-source-loader.cjs')()('src/modules/checkout/server/checkout-copy.ts')
  const { labels: reference } = await checkoutCopy('ar')
  const keys = Object.keys(reference).sort()
  const placeholders = value => (value.match(/\{[a-z]+\}/g) || []).sort()
  assert.equal(keys.length, 226)
  for (const locale of translatedLocales.filter(locale => locale !== 'en')) {
    const copy = await checkoutCopy(locale)
    assert.equal(copy.language, locale)
    assert.deepEqual(Object.keys(copy.labels).sort(), keys, locale)
    for (const [field, value] of Object.entries(reference)) {
      assert.ok(copy.labels[field].trim(), locale + ' ' + field)
      assert.deepEqual(placeholders(copy.labels[field]), placeholders(value), locale + ' ' + field)
    }
  }
  const coverage = await checkoutDictionaryCoverage(translatedLocales)
  assert.equal(Object.keys(coverage.live).length, translatedLocales.length)
  assert.ok(Object.values(coverage.live).every(covered => covered === keys.length))
})

test('menu coverage compares all publication languages against the same saved text fields', async () => {
  const { menuCoveragePage, menuTranslationScopes, menuTranslationCandidates, applyMenuTranslations } = load('src/modules/navigation/domain/menu-translation')
  const { translatedLocales } = load('src/i18n/publication-languages')
  let links = [{ id: 'root', href: '/test', label: { fa: 'عنوان' }, description: { fa: 'توضیح' }, children: [
    { id: 'child', href: '/child', label: { fa: 'فرزند', ar: 'ابن' } },
    { id: 'hidden', href: '/hidden', label: { fa: 'پنهان' }, enabled: false },
  ] }]
  const target = { scope: 'navigation', locale: 'en' }
  const candidates = await menuTranslationCandidates(links, target)
  links = await applyMenuTranslations(links, 'en', candidates, ['Title', 'Description', 'Child'])
  links = [{ ...links[0], label: { ...links[0].label, fa: 'عنوان تازه' } }]
  const report = await menuCoveragePage(links, 'navigation', translatedLocales)
  assert.equal(report.total, 3)
  assert.equal(report.nextAfter, null)
  assert.equal(report.counts.length, 25)
  assert.deepEqual(report.counts.find(row => row.code === 'en'), { code: 'en', live: 2, stale: 1, missing: 0, unpublished: 0, incomplete: 0 })
  assert.deepEqual(report.counts.find(row => row.code === 'ar'), { code: 'ar', live: 1, stale: 0, missing: 2, unpublished: 0, incomplete: 0 })
  for (const row of report.counts) assert.equal(row.live + row.stale + row.missing, report.total)
  assert.equal(new Set(menuTranslationScopes).size, 26)
  assert.deepEqual(await menuCoveragePage([], 'footer', translatedLocales), {
    total: 0, nextAfter: null, counts: translatedLocales.map(code => ({ code, live: 0, missing: 0, stale: 0, unpublished: 0, incomplete: 0 })),
  })
})
