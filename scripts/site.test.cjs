const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')
// Compile only our pure domain modules; tests execute the same production validators.
const cache = new Map()
function load(relative) {
  const file = path.resolve(__dirname, '..', relative)
  if (cache.has(file)) return cache.get(file)
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const mod = { exports: {} }
  const localRequire = name => {
    if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`)
    if (name.startsWith('.')) return load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(file), `${name}.ts`)))
    return require(name)
  }
  new Function('require','module','exports',source)(localRequire,mod,mod.exports)
  cache.set(file,mod.exports)
  return mod.exports
}
const { validateSite, validateTheme, safeHref } = load('src/modules/site/config/validation.ts')
const { defaultSite } = load('src/modules/site/config/defaults.ts')
const { validForm, validateSubmission } = load('src/modules/forms/domain/forms.ts')
const monitorPlugin = load('src/plugins/operations-monitor/server.ts').plugin
const remnaPlugin = load('src/plugins/remnawave-control/server.ts').plugin
const { reconcileSubscription, safeRepairable } = load('src/modules/providers/domain/remnawave-reconciliation.ts')
const sampleTheme = JSON.parse(fs.readFileSync(path.join(__dirname,'../public/themes/example.json'),'utf8'))
const definition = { slug:'contact-us',title:'تماس',description:'',published:true,successText:'ثبت شد',fields:[{id:'email',label:'ایمیل',type:'email',required:true,options:[]},{id:'topic',label:'موضوع',type:'select',required:true,options:['support','sales']},{id:'consent',label:'رضایت',type:'checkbox',required:true,options:[]}] }

test('named footer copy preserves the canonical defaults and earlier overrides', () => {
  const { getFooterCopy, footerCopyKey } = load('src/modules/site/config/footer-copy.ts')
  const legacy = { fa: 'پشتیبانی قدیمی', en: 'Previous support', de: 'Frühere Hilfe' }
  const key = footerCopyKey('supportAction')
  const copy = { 'Contact support': legacy, [key]: { fa: 'پشتیبانی در پایین صفحه', en: '' } }
  assert.equal(getFooterCopy(undefined, 'supportAction').fa, 'ارتباط با پشتیبانی')
  assert.equal(getFooterCopy(copy, 'supportAction').fa, 'پشتیبانی در پایین صفحه')
  assert.equal(getFooterCopy(copy, 'supportAction').en, legacy.en)
  assert.equal(getFooterCopy(copy, 'supportAction').de, legacy.de)
  assert.equal(validateSite({ ...defaultSite, copy }), true)
  const reset = { ...copy }
  delete reset[key]
  assert.deepEqual(getFooterCopy(reset, 'supportAction'), legacy)
  assert.equal(copy[key].fa, 'پشتیبانی در پایین صفحه')
})

test('Mini App discovery excludes only exact closed path segments and their children',()=>{
  const {miniAppPathOpen,miniAppSections}=load('src/modules/site/domain/miniapp-feed.ts')
  for(const url of ['/music','/music/album/one','/music?q=x','/music#recent'])assert.equal(miniAppPathOpen(url,['/music/']),false,url)
  for(const url of ['/musical','/blog','/products'])assert.equal(miniAppPathOpen(url,['','/music']),true,url)
  assert.equal(miniAppPathOpen('/blog',['/']),false)
  const sections=miniAppSections(['/music','/products'],[{key:'cinema',value:12}],true)
  assert.ok(!sections.some(s=>s.key==='music'||s.key==='store'));assert.equal(sections.find(s=>s.key==='cinema').count,12)
  assert.equal(new Set(sections.map(s=>s.key)).size,sections.length)
})

test('Mini App native links preserve identifiers, queries and fragments without partial prefix matches',()=>{
  const {miniAppHref}=load('src/modules/site/domain/miniapp-navigation.ts')
  assert.equal(miniAppHref('/dashboard/orders/42?tab=paid#files'),'/miniapp/orders/42?tab=paid#files')
  assert.equal(miniAppHref('/dashboard/tickets/12'),'/miniapp/support/12')
  assert.equal(miniAppHref('/dashboard?from=x'),'/miniapp/account?from=x')
  for(const href of ['/plans-old','/dashboard/wallets','/login?next=/music','https://example.invalid/dashboard/orders'])assert.equal(miniAppHref(href),href)
})

test('Mini App tabs have one selected owner and Back has a safe direct-launch fallback',()=>{
  const {miniAppTab,miniAppParent}=load('src/modules/site/domain/miniapp-navigation.ts')
  for(const [path,key]of [['/miniapp','home'],['/miniapp/','home'],['/miniapp/explore','explore'],['/miniapp/plans','explore'],['/miniapp/library','library'],['/miniapp/purchases','library'],['/miniapp/payments','wallet'],['/miniapp/orders/42','account']])assert.equal(miniAppTab(path),key)
  assert.equal(miniAppParent('/miniapp/orders/42'),'/miniapp/orders');assert.equal(miniAppParent('/miniapp/account'),'/miniapp')
  assert.equal(miniAppTab('/miniapp/library-old'),'account')
})

test('Mini App home discovery balances media owners without duplicating or changing their order',()=>{
  const {miniAppHighlights}=load('src/modules/site/domain/miniapp-feed.ts')
  const items=[...Array.from({length:8},(_,i)=>({kind:'music',href:'/music/'+i})),{kind:'cinema',href:'/cinema/one'},{kind:'games',href:'/games/one'}]
  const shelf=miniAppHighlights(items,5)
  assert.deepEqual(shelf.map(i=>i.href),['/music/0','/cinema/one','/games/one','/music/1','/music/2'])
  assert.equal(miniAppHighlights([],10).length,0);assert.equal(miniAppHighlights(items,0).length,0)
  assert.equal(miniAppHighlights(items,100).length,items.length)
})
test('default bilingual configuration and portable theme are valid',()=>{assert.equal(validateSite(defaultSite),true);assert.equal(validateTheme(sampleTheme),true)})
test('stored section theme assignments accept retired ids but reject malformed maps',()=>{
  for (const sectionThemes of [{}, { businesses: 'businesses-editorial' }, { businesses: 'retired-theme' }, { account: 'account-indigo' }, { account: 'retired-account', businesses: 'businesses-editorial' }]) assert.equal(validateSite({ ...defaultSite, sectionThemes }), true)
  for (const sectionThemes of [null, [], { businesses: '../bad' }, { businesses: 7 }, { account: '../bad' }, { other: 'businesses-editorial' }]) assert.equal(validateSite({ ...defaultSite, sectionThemes }), false)
})
test('only trusted targeted section themes resolve and global collisions fall back',()=>{
  const compile = (file, requireModule) => {
    const js = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
    const mod = { exports: {} }; new Function('require', 'module', 'exports', js)(requireModule, mod, mod.exports); return mod.exports
  }
  const registry = compile('src/themes/registry.ts', name => {
    if (name === '@/platform/extensions/contracts') return { EXTENSION_API_VERSION: 1, assertUniqueExtensionIds: entries => assert.equal(new Set(entries.map(entry => entry.id)).size, entries.length) }
    if (name === '@/themes/generated/catalog') return { codeThemeDesigns: [] }
    if (name === '@/modules/site/config/types') return load('src/modules/site/config/types.ts')
    if (name === './section/account-command') return load('src/themes/section/account-command.ts')
    throw new Error(name)
  })
  const runtime = compile('src/themes/runtime.ts', name => { if (name === './registry') return registry; throw new Error(name) })
  const section = runtime.resolveSectionTheme({ sectionThemes: { businesses: 'businesses-editorial' } }, 'businesses')
  assert.equal(section.id, 'businesses-editorial')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { businesses: 'retired-theme' } }, 'businesses'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'account-indigo' } }, 'account').id, 'account-indigo')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'account-command' } }, 'account').id, 'account-command')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { businesses: 'account-command' } }, 'businesses'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { businesses: 'account-indigo' } }, 'businesses'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'businesses-editorial' } }, 'account'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { cloud: 'cloud-harbor' } }, 'cloud').id, 'cloud-harbor')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { cloud: 'account-indigo' } }, 'cloud'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'cloud-harbor' } }, 'account'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { businesses: 'cloud-harbor' } }, 'businesses'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.cloud.map(theme => theme.id), ['cloud-harbor'])
  assert.equal(registry.isSectionThemeId('cloud-harbor'), true)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { 'pay-merchant': 'pay-merchant-lapis' } }, 'pay-merchant').id, 'pay-merchant-lapis')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { 'pay-merchant': 'cloud-harbor' } }, 'pay-merchant'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { cloud: 'pay-merchant-lapis' } }, 'cloud'), undefined)
  assert.deepEqual(registry.sectionThemeTargets['pay-merchant'].map(theme => theme.id), ['pay-merchant-lapis'])
  assert.equal(registry.isSectionThemeId('pay-merchant-lapis'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'pay-merchant-lapis', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { admin: 'admin-graphite' } }, 'admin').id, 'admin-graphite')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { admin: 'account-indigo' } }, 'admin'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'admin-graphite' } }, 'account'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.admin.map(theme => theme.id), ['admin-graphite'])
  assert.equal(registry.isSectionThemeId('admin-graphite'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'admin-graphite', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { music: 'music-jade' } }, 'music').id, 'music-jade')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { music: 'account-indigo' } }, 'music'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'music-jade' } }, 'account'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.music.map(theme => theme.id), ['music-jade'])
  assert.equal(registry.isSectionThemeId('music-jade'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'music-jade', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { cinema: 'cinema-ember' } }, 'cinema').id, 'cinema-ember')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { cinema: 'music-jade' } }, 'cinema'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { music: 'cinema-ember' } }, 'music'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.cinema.map(theme => theme.id), ['cinema-ember'])
  assert.equal(registry.isSectionThemeId('cinema-ember'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'cinema-ember', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { games: 'games-cobalt' } }, 'games').id, 'games-cobalt')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { games: 'cinema-ember' } }, 'games'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { cinema: 'games-cobalt' } }, 'cinema'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.games.map(theme => theme.id), ['games-cobalt'])
  assert.equal(registry.isSectionThemeId('games-cobalt'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'games-cobalt', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { software: 'software-amethyst' } }, 'software').id, 'software-amethyst')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { software: 'games-cobalt' } }, 'software'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { games: 'software-amethyst' } }, 'games'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.software.map(theme => theme.id), ['software-amethyst'])
  assert.equal(registry.isSectionThemeId('software-amethyst'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'software-amethyst', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { forum: 'forum-teal' } }, 'forum').id, 'forum-teal')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { forum: 'software-amethyst' } }, 'forum'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { software: 'forum-teal' } }, 'software'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.forum.map(theme => theme.id), ['forum-teal'])
  assert.equal(registry.isSectionThemeId('forum-teal'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'forum-teal', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { store: 'store-copper' } }, 'store').id, 'store-copper')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { store: 'forum-teal' } }, 'store'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { forum: 'store-copper' } }, 'forum'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.store.map(theme => theme.id), ['store-copper'])
  assert.equal(registry.isSectionThemeId('store-copper'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'store-copper', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { community: 'community-rose' } }, 'community').id, 'community-rose')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { community: 'forum-teal' } }, 'community'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { forum: 'community-rose' } }, 'forum'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.community.map(theme => theme.id), ['community-rose'])
  assert.equal(registry.isSectionThemeId('community-rose'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'community-rose', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { support: 'support-sky' } }, 'support').id, 'support-sky')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { support: 'account-indigo' } }, 'support'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'support-sky' } }, 'account'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.support.map(theme => theme.id), ['support-sky'])
  assert.equal(registry.isSectionThemeId('support-sky'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'support-sky', themes: [] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { crm: 'crm-petrol' } }, 'crm').id, 'crm-petrol')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { crm: 'admin-graphite' } }, 'crm'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { admin: 'crm-petrol' } }, 'admin'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.crm.map(theme => theme.id), ['crm-petrol'])
  assert.equal(registry.isSectionThemeId('crm-petrol'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'crm-petrol', themes: [] }), registry.bundledThemes[0].id)
  for (const [target, id, other] of [['retail', 'retail-amber', 'repair-slate'], ['repair', 'repair-slate', 'retail-amber']]) {
    assert.equal(runtime.resolveSectionTheme({ sectionThemes: { [target]: id } }, target).id, id)
    assert.equal(runtime.resolveSectionTheme({ sectionThemes: { [target]: other } }, target), undefined)
    assert.deepEqual(registry.sectionThemeTargets[target].map(theme => theme.id), [id])
    assert.equal(registry.isSectionThemeId(id), true)
    assert.equal(runtime.resolveCodeThemeId({ themeId: id, themes: [] }), registry.bundledThemes[0].id)
  }
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { journal: 'journal-amber' } }, 'journal').id, 'journal-amber')
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { journal: 'account-indigo' } }, 'journal'), undefined)
  assert.equal(runtime.resolveSectionTheme({ sectionThemes: { account: 'journal-amber' } }, 'account'), undefined)
  assert.deepEqual(registry.sectionThemeTargets.journal.map(theme => theme.id), ['journal-amber'])
  assert.equal(registry.isSectionThemeId('journal-amber'), true)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'journal-amber', themes: [] }), registry.bundledThemes[0].id)
  assert.deepEqual(registry.sectionThemeTargets.account.map(theme => theme.id), ['account-indigo', 'account-command'])
  assert.equal(registry.isSectionThemeId('account-indigo'), true)
  assert.equal(registry.bundledThemes.some(theme => theme.id === section.id), false)
  assert.equal(runtime.resolveUnifiedTheme({ themeId: section.id, themes: [section] }).id, registry.bundledThemes[0].id)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'legacy', themes: [{ id: 'legacy', extends: section.id }] }), registry.bundledThemes[0].id)
  assert.equal(runtime.resolveCodeThemeId({ themeId: 'legacy', themes: [{ id: 'legacy', extends: 'unknown-base' }] }), 'unknown-base')
})
test('stored navigation rejects executable URLs, protocol-relative links and backslashes',()=>{for(const href of ['javascript:alert(1)','//evil.example','/\\evil.example','data:text/html,bad','https://a\n.example'])assert.equal(safeHref(href),false,href);for(const href of ['/plans','/#faq','#network','https://example.org/guide','mailto:help@example.org'])assert.equal(safeHref(href),true,href)})
test('invalid section structure and duplicate identifiers cannot be persisted',()=>{const v=structuredClone(defaultSite);v.sections.push(structuredClone(v.sections[0]));assert.equal(validateSite(v),false);v.sections.pop();v.sections[0].enabled='yes';assert.equal(validateSite(v),false)})
test('invalid themes cannot inject CSS',()=>{assert.equal(validateTheme({...sampleTheme,colors:{...sampleTheme.colors,accent:'red;display:none'}}),false);assert.equal(validateTheme({...sampleTheme,radius:999}),false)})
test('form definitions require unique safe field IDs and usable select options',()=>{assert.equal(validForm(definition),true);const v=structuredClone(definition);v.fields.push(v.fields[0]);assert.equal(validForm(v),false);v.fields.pop();v.fields[0].id='__proto__';assert.equal(validForm(v),false);v.fields[0].id='email';v.fields[1].options=[];assert.equal(validForm(v),false)})
test('submissions enforce required fields, email and declared option values',()=>{assert.throws(()=>validateSubmission(definition.fields,{}),/الزامی/);assert.throws(()=>validateSubmission(definition.fields,{email:'bad',topic:'sales',consent:true}),/ایمیل/);assert.throws(()=>validateSubmission(definition.fields,{email:'a@b.org',topic:'injected',consent:true}),/گزینه/);assert.throws(()=>validateSubmission(definition.fields,{email:'a@b.org',topic:'sales',consent:false}),/الزامی/)})
test('only declared fields are kept and text is trimmed',()=>{const result=validateSubmission(definition.fields,{email:' a@b.org ',topic:'sales',consent:true,admin:true});assert.deepEqual({...result},{email:'a@b.org',topic:'sales',consent:true});assert.equal(Object.hasOwn(result,'admin'),false)})
test('oversized strings and wrong input types are rejected',()=>{assert.throws(()=>validateSubmission(definition.fields,{email:'x'.repeat(600),topic:'sales',consent:true}),/طولانی/);assert.throws(()=>validateSubmission(definition.fields,{email:[],topic:'sales',consent:true}),/معتبر/);assert.throws(()=>validateSubmission(definition.fields,[]),/معتبر/)})
test('operations monitor rejects invalid Telegram and disk thresholds',()=>{
  const settings={alerts:false,'chat-id':'','disk-warning':75,'disk-critical':85,'backup-max-age-hours':4,'order-wait-minutes':15}
  assert.doesNotThrow(()=>monitorPlugin.validateSettings(settings))
  assert.throws(()=>monitorPlugin.validateSettings({...settings,alerts:true}),/Telegram user ID/)
  assert.throws(()=>monitorPlugin.validateSettings({...settings,'chat-id':'-123'}),/Telegram user ID/)
  assert.throws(()=>monitorPlugin.validateSettings({...settings,'disk-critical':75}),/Critical disk threshold/)
  assert.throws(()=>monitorPlugin.validateSettings({...settings,'backup-max-age-hours':0}),/backup-max-age-hours/)
})
test('RemnaWave reconciliation only offers safe automatic fixes',()=>{
  const local={status:'DISABLED',expiresAt:new Date('2026-10-10T00:00:00Z'),trafficLimit:50,panelSubUrl:'https://panel.example/sub/a'}
  const remote={found:true,status:'active',expiresAt:new Date('2026-10-08T00:00:00Z'),trafficLimit:40*1024**3,squads:[],subUrl:'https://panel.example/sub/a'}
  const issues=reconcileSubscription(local,remote)
  assert.deepEqual(issues,['SQUADS_MISSING','DISABLED_LEAK','EXPIRY_DRIFT','TRAFFIC_DRIFT'])
  assert.deepEqual(safeRepairable(issues),['SQUADS_MISSING','DISABLED_LEAK'])
  assert.deepEqual(reconcileSubscription(local,{found:false,error:true}),['PANEL_ERROR'])
  assert.deepEqual(reconcileSubscription(local,{found:false}),['REMOTE_MISSING'])
  assert.deepEqual(reconcileSubscription({...local,status:'ACTIVE'},{found:true,status:'limit_reached',expiresAt:local.expiresAt,trafficLimit:50*1024**3,squads:['s'],subUrl:local.panelSubUrl}),['REMOTE_EXHAUSTED'])
  assert.throws(()=>remnaPlugin.validateSettings({'auto-repair':true,'batch-size':21}),/Batch size/)
})

test('sign-up: the password strength meter grows with length and kinds of characters', () => {
  const { passwordStrength } = load('src/app/login/password-strength.ts')
  assert.equal(passwordStrength(''), 0)
  assert.equal(passwordStrength('abc'), 1)
  assert.equal(passwordStrength('abcdefgh'), 1)
  assert.equal(passwordStrength('abcdefg1'), 1)
  assert.equal(passwordStrength('Abcdefg1'), 2)
  assert.equal(passwordStrength('Abcdefgh1234'), 3)
  assert.equal(passwordStrength('Moboc0m!Strong-Pass'), 4)
  const frame = fs.readFileSync(path.resolve(__dirname, '..', 'src/app/login/AuthFrame.tsx'), 'utf8')
  assert.match(frame, /className="auth-showcase" aria-hidden="true"/, 'the account glimpse is decorative')
  assert.match(fs.readFileSync(path.resolve(__dirname, '..', 'src/app/login/AuthFields.tsx'), 'utf8'), /aria-pressed=\{shown\}/)
})

// ---- a page translated into a left-to-right language reads left to right (owner, 2026-10-28)
test('the translation cookie decides the page direction', () => {
  const { translationTarget, translatedDirection, isRtlLanguage } = load('src/i18n/translation.ts')
  assert.equal(translationTarget('/fa/en'), 'en')
  assert.equal(translationTarget(encodeURIComponent('/fa/zh-CN')), 'zh-CN')
  assert.equal(translationTarget(''), '')
  assert.equal(translationTarget('/fa/fa'), '')
  assert.equal(translationTarget('/fa/en"><script>'), '')
  assert.equal(translationTarget('%E0%A4%A'), '')
  assert.equal(translatedDirection('/fa/en'), 'ltr')
  assert.equal(translatedDirection('/fa/tr'), 'ltr')
  assert.equal(translatedDirection('/fa/ar'), 'rtl')
  assert.equal(translatedDirection('/fa/ur'), 'rtl')
  assert.equal(translatedDirection(undefined), null)
  assert.equal(isRtlLanguage('ps'), true)
  const layout = fs.readFileSync(path.resolve(__dirname, '../src/app/layout.tsx'), 'utf8')
  assert.match(layout, /scope === 'public' \|\| scope === 'guest' \? \(await cookies\(\)\)\.get\('googtrans'\)\?\.value : undefined/)
  assert.match(layout, /scope === 'public' && target \? translatedDirection\(translationCookie\) : null/)
  assert.match(layout, /translate=\{scope === 'public' \? undefined : 'no'\}/)
  assert.match(layout, /const documentLanguage = languageTag\(storedLanguage \|\| \(translated && target\) \|\| locale\)/)
  assert.match(layout, /const direction = dirOf\(documentLanguage\)/)
  assert.match(layout, /<html lang=\{documentLanguage\}[^\n]*dir=\{direction\}[^\n]*data-translated=\{translated \|\| undefined\}/)
  const css = fs.readFileSync(path.resolve(__dirname, '../src/app/studio.css'), 'utf8')
  assert.match(css, /html\[data-translated=ltr\].*\[dir=rtl\].*\[translate=no\].*\{direction:ltr\}/)
  assert.match(css, /\.mc-translate\{position:fixed;bottom:24px;inset-inline-end:24px/)
  // the floating support shortcut is gone (owner, 2026-10-28)
  assert.equal(fs.existsSync(path.resolve(__dirname, '../src/plugins/support-dock')), false)
  assert.equal(defaultSite.plugins['support-dock'], undefined)
})

test('translation scope excludes private pages and signed-in documents', () => {
  const { offeredTranslationLanguages, translationRequestScope } = load('src/i18n/translation.ts')
  for (const route of ['/', '/p/guide', '/blog/published', '/cinema/browse', '/music/album/album', '/forum/t/42', '/products']) {
    assert.equal(translationRequestScope(route, 'theme=dark; googtrans=/fa/en'), 'public', route)
    assert.equal(translationRequestScope(route, 'theme=dark; __Secure-next-auth.session-token.0=session'), 'private', route)
  }
  for (const route of ['/dashboard', '/admin', '/cloud/dashboard', '/pay/merchant', '/forum/messages/1',
    '/cinema/history', '/music/my-playlists', '/checkout', '/invoice/123', '/login', '/receipt/store/token', '/dashboard/order/forms/example']) {
    assert.equal(translationRequestScope(route, 'googtrans=/fa/en'), 'guest', route)
  }
  assert.equal(translationRequestScope('/blog', 'mc_preview=1'), 'private')
  assert.equal(translationRequestScope('/blog', '', true), 'private')
  assert.deepEqual(offeredTranslationLanguages('fa,en, en,zh-CN,not valid'), ['en', 'zh-CN'])
  assert.deepEqual(offeredTranslationLanguages('FA، EN, en,ar,zh-cn, zh-CN'), ['en', 'ar', 'zh-CN'])
})

test('active translation uses a new document for internal navigation only', () => {
  const { translationDocumentNavigation } = load('src/i18n/translation.ts')
  const current = 'https://mobocom.example/blog?q=x'
  assert.equal(translationDocumentNavigation('en', current, '/dashboard'), true)
  assert.equal(translationDocumentNavigation('en', current, '?q=y'), true)
  assert.equal(translationDocumentNavigation('en', current, '#article'), false)
  assert.equal(translationDocumentNavigation('en', current, 'https://other.example/'), false)
  assert.equal(translationDocumentNavigation('', current, '/dashboard'), false)
})

// ---- the language choice in the site header, with flags (owner, 2026-10-28)
test('the language choice sits in the header with a flag for every offered language', () => {
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')
  assert.match(read('src/platform/extensions/contracts.ts'), /\| 'site\.header-actions'/)
  assert.match(read('src/themes/code/mobocom/client.tsx'), /<div className="mb-header-actions">\s*<ThemePluginOutlet slot="site\.header-actions"/)
  assert.match(read('src/components/site/default-theme/DefaultSiteHeader.tsx'), /<PluginOutlet slot="site\.header-actions"/)
  const client = read('src/plugins/google-translate/client.tsx')
  assert.match(client, /\{ slot: 'site\.header-actions', Component: HeaderLanguage/)
  assert.match(client, /\{ slot: 'site\.after-footer', Component: GoogleTranslate/)
  assert.match(read('src/app/language-menu.css'), /body:has\(\.mc-lang\) \.mc-translate \{ display: none; \}/)
  // every language offered by default has a drawn flag (Persian too), and Persian and English names
  const flags = read('src/plugins/google-translate/flags.tsx')
  const offered = JSON.parse(read('src/plugins/google-translate/manifest.json')).settings.find((s) => s.key === 'languages').default.split(',')
  for (const code of ['fa', ...offered]) {
    const key = code.includes('-') ? `'${code}'` : code
    assert.ok(flags.includes(`\n  ${key}: (`), `flag ${code}`)
    assert.ok(flags.includes(`${key}: '`), `names ${code}`)
  }
})

test('member orders and invoices: one quiet document system, scoped so the mini app and other shells keep theirs', () => {
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const css = read('src/app/account-orders.css'), ui = read('src/app/ui.css'), globals = read('src/app/globals.css')
  // Every rule of the page stylesheet starts at the member shell, so /miniapp/orders (same views) is untouched.
  for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, '').match(/^[^@\s}{][^{]*\{/gm)) assert.match(rule, /^(html\[[^\]]+\] )?\.member-shell \.app-main /, rule)
  for (const route of ['orders/page.tsx', 'orders/[id]/page.tsx', 'invoices/page.tsx', 'invoices/[number]/page.tsx']) assert.match(read(`src/app/dashboard/${route}`), /import '(\.\.\/)+account-orders\.css'/, route)
  // Where an order stands is shown in words by its pill; the meter beside it is decoration only.
  const orders = read('src/modules/store/server/pages/my-orders.tsx')
  assert.match(orders, /<span className="sx-my-meter" aria-hidden="true">/)
  assert.match(orders, /\{progress\(order\.state\.key\)\}/)
  // The invoice ledger names its columns once for sight and in every cell for screen readers; filters say when they are on.
  const invoices = read('src/app/dashboard/invoices/page.tsx')
  assert.match(invoices, /<div className="iv-ledger-head" aria-hidden="true">/)
  for (const label of ['شمارهٔ فاکتور: ', 'تاریخ صدور: ', 'مبلغ: ']) assert.ok(invoices.includes(`<span className="sr-only">${label}</span>`), label)
  assert.equal((invoices.match(/aria-pressed=\{status === /g) || []).length, 4)
  // The invoice document and its card payment carry no coloured band, gradient total or glow; the bank card is graphite.
  const sheet = ui.slice(ui.indexOf('/* ---------- invoice sheet'), ui.indexOf('.manual-instructions {'))
  assert.doesNotMatch(sheet, /#4f46e5|#7c3aed|#312e81|::before \{ inline-size|drop-shadow/)
  assert.match(sheet, /\.invoice-grand \{[^}]*background: none;/)
  assert.match(sheet, /\.invoice-page \.card::before \{ content: none; \}/)
  const transfer = globals.slice(globals.indexOf('.ct-box{'), globals.indexOf('.ct-picked{'))
  assert.doesNotMatch(transfer, /#4338ca|#7c3aed|#1e1b4b|236,72,153|backdrop-filter/)
  assert.match(transfer, /\.ct-card\{[^}]*background:linear-gradient\(140deg,#2a2e36/)
})

test('Nova frame accepts optional bounded integer pixel widths and rejects malformed settings', () => {
  for (const novaWidth of [undefined, 1024, 1216, 1483, 1920]) {
    assert.equal(validateSite({ ...defaultSite, novaWidth }), true)
  }
  for (const novaWidth of [null, 1023, 1921, 1200.5, '1360', '1200px', false, Infinity, NaN]) {
    assert.equal(validateSite({ ...defaultSite, novaWidth }), false)
  }
})
test('homepage section spacing accepts only the documented values and preserves legacy defaults', () => {
  for (const sectionSpacing of [undefined, 'compact', 'standard', 'spacious']) {
    assert.equal(validateSite({ ...defaultSite, sectionSpacing }), true)
  }
  for (const sectionSpacing of [null, '', '.1', 1, 'wide', '__proto__', { scale: 10 }]) {
    assert.equal(validateSite({ ...defaultSite, sectionSpacing }), false)
  }
})
test('mini app searches the permitted feed across Persian letters, numbers, product categories and posts', () => {
  const { searchMiniApp } = require('./connected-source-loader.cjs')()('src/modules/site/domain/miniapp-search.ts')
  const feed = { sections: [{ label: 'بازی' }], products: [{ name: 'اشتراک ۱۲ ماهه', category: 'موسیقی' }],
    posts: [{ title: 'راهنما', excerpt: 'نرم‌افزار' }], showcase: [{ title: 'فیلم', meta: 'کمدی' }] }
  assert.equal(searchMiniApp(feed, '  '), feed)
  assert.equal(searchMiniApp(feed, 'موسيقي 12').products.length, 1)
  assert.equal(searchMiniApp(feed, 'نرم افزار').posts.length, 1)
  assert.equal(searchMiniApp(feed, 'كمدي').showcase.length, 1)
  assert.equal(searchMiniApp(feed, 'بازي').sections.length, 1)
  assert.deepEqual(searchMiniApp(feed, 'غایب'), { sections: [], products: [], posts: [], showcase: [] })
})
