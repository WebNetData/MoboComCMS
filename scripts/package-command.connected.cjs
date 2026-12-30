// Actual controller/package/index/audit SQL; admission and unused code-apply boundaries are doubled.
const fs=require('fs'),path=require('path'),ts=require('typescript-api'),assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server');
if(process.argv.includes('--single-connection')){const url=new URL(process.env.DATABASE_URL);url.searchParams.set('connection_limit','1');process.env.DATABASE_URL=url.toString()}
const prisma=new PrismaClient(),id='owned-command-'+Date.now(),key='package.'+id+'.v1',themeId=id+'-theme',themeKey='package.'+themeId+'.v1',confirmedId=id+'-confirmed',confirmedKey='package.'+confirmedId+'.v1',indexKey='packages.index.v1',siteKey='site.config.v1',cache=new Map();let actor,indexBefore,siteBefore,auditFault=0,auditCalls=0,retryOnce=false;
function wrap(target){return new Proxy(target,{get(target,name){if(name==='$transaction')return (work,options)=>target.$transaction(async tx=>{const result=await work(wrap(tx));if(retryOnce){retryOnce=false;throw Object.assign(Error('owned serialization retry'),{code:'P2034'})}return result},options);if(name==='auditLog')return new Proxy(target[name],{get(model,method){if(method==='create')return args=>{if(auditFault&&++auditCalls===auditFault)throw Error('owned audit failure');return model.create(args)};return typeof model[method]==='function'?model[method].bind(model):model[method]}});return typeof target[name]==='function'?target[name].bind(target):target[name]}})}
const db=wrap(prisma);
let themeReviewer, navigationReviewer, componentReviewer, referenceReviewer;
const collisionFixtures = [];
const componentsKey = 'site.components.v1';
let componentsBefore;
const stagedId = id + '-staged', incomingId = id + '-incoming';
const builtInPlugin = {
 id: 'package-command-built-in', name: 'Built-in test plugin', kind: 'plugin', apiVersion: 1, version: '1.0.0',
 permissions: [{ id: 'fixture.live', label: 'Live' }],
};
function load(relative){const file=path.resolve(relative);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(name=>{
 if(name==='@/extensions/server/state')return{getPublicExtensionRuntime:async()=>({})};
 if(name==='@/platform/database/prisma')return{db};if(name==='@/extensions/generated/catalog')return{extensionCatalog:[builtInPlugin],extensionPermissionIds:builtInPlugin.permissions.map(permission=>permission.id)};if(name==='@/themes/generated/catalog')return{codeThemeCatalog:[]};if(name==='@/themes/registry')return{bundledThemes: [], bundledThemeCatalog: [], sectionThemes: [], isSectionThemeId: id => id === 'businesses-editorial'};if(name==='react')return{cache:fn=>fn};if(name==='@/modules/catalog/server/storefront')return{isStoreEnabled:async()=>false};if(name==='@/modules/public-api/server/availability')return{isPublicApiEnabled:async()=>false};if(name==='@/modules/identity/server/access')return{requirePerm:async()=>actor};if(name==='@/modules/packages/server/code-apply')return{};if(name==='@/platform/observability/logger')return{logEvent:()=>{},requestIdFrom:()=>id};
 if(name.endsWith('.json'))return require(name.startsWith('@/')?path.resolve('src',name.slice(2)):path.resolve(path.dirname(file),name));if(name.startsWith('@/')){const p='src/'+name.slice(2);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'/index.ts')}if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');return require(name)
 },mod,mod.exports);return mod.exports}
async function main(){try{
 indexBefore=await prisma.setting.findUnique({where:{key:indexKey}});siteBefore=await prisma.setting.findUnique({where:{key:siteKey}});actor=await prisma.user.create({data:{email:id+'@example.invalid',passwordHash:'owned fixture',role:'ADMIN'}});
 const owner=load('src/modules/packages/server/store.ts'),http=load('src/modules/packages/server/http/admin.ts');
 const manifest={id,name:id,kind:'plugin',runtime:'declarative',version:'1.0.0',settings:[{key:'title',label:'Title',type:'text',default:'original'}]};
 const { readZip, writeZip } = load('src/modules/packages/domain/zip.ts');
 const { PACKAGE_LIMITS } = load('src/modules/packages/domain/format.ts');
 const uploadArchive = async (archive, packageId, query, token, reviewer) => {
  const form = new FormData();
  form.set('file', new Blob([archive]), 'fixture.zip');
  const currentActor = actor;
  if (reviewer || packageId === themeId) actor = reviewer ?? themeReviewer;
  try { return await http.uploadRoute(new NextRequest(`http://owned.invalid/api/admin/packages${query}`, {
   method: 'POST', body: form, headers: { origin: 'http://owned.invalid', ...(token ? { 'x-package-preflight': token } : {}) },
  })); } finally { actor = currentActor; }
 };
 const upload = (data, query = '', token, files = [], reviewer) => uploadArchive(
  writeZip(new Map([['manifest.json', Buffer.from(JSON.stringify(data))], ...files])), data.id, query, token, reviewer,
 );
 const preview = await upload(manifest, '?preview=1');
 assert.equal(preview.status, 200);
 assert.equal(preview.headers.get('cache-control'), 'private, no-store');
 const review = await preview.json();
 assert.equal(review.installedVersion, null);
 assert.equal(review.files, 1);
 assert.equal(await prisma.setting.findUnique({ where: { key } }), null);
 assert.deepEqual(await prisma.setting.findUnique({ where: { key: indexKey } }), indexBefore);
 assert.deepEqual(await prisma.setting.findUnique({ where: { key: siteKey } }), siteBefore);
 assert.equal(await prisma.auditLog.count({ where: { targetId: id } }), 0);
 assert.equal((await upload({ ...manifest, name: 'Changed package' }, '', review.token)).status, 409);
 assert.equal(await prisma.setting.findUnique({ where: { key } }), null);
 assert.equal((await upload({ ...manifest, requiresCore: '>=9999.0.0' }, '?preview=1')).status, 400);
 await owner.installEntries(new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))]]),actor.email);
 assert.equal((await upload(manifest, '', review.token)).status, 409, 'a package created after review changes the target');
 const confirmedManifest = { ...manifest, id: confirmedId, slots: { 'site.before-footer': 'slot.html' } };
 const confirmedFiles = [['slot.html', Buffer.from('<p>{{settings.title}}</p><a href="/admin">Link</a>')]];
 const indexBeforeTrial = await prisma.setting.findUnique({ where: { key: indexKey } });
 const trialResult = await upload(confirmedManifest, '?preview=1&trialLocale=fa', undefined, confirmedFiles);
 assert.equal(trialResult.status, 200);
 assert.equal(trialResult.headers.get('cache-control'), 'private, no-store');
 const confirmReview = await trialResult.json();
 assert.equal(confirmReview.trial.locale, 'fa');
 assert.deepEqual(confirmReview.trial.html, { 'slot.html': '<p>original</p><a>Link</a>' });
 assert.equal(await prisma.setting.findUnique({ where: { key: confirmedKey } }), null);
 assert.deepEqual(await prisma.setting.findUnique({ where: { key: indexKey } }), indexBeforeTrial);
 assert.equal(await prisma.auditLog.count({ where: { targetId: confirmedId } }), 0);
 const installed = await upload(confirmedManifest, '', confirmReview.token, confirmedFiles);
 assert.equal(installed.status, 200);
 const installedResult = await installed.json();
 assert.equal(installedResult.package.id, confirmedId);
 assert.equal(installedResult.package.enabled, false);
 assert.equal((await upload(confirmedManifest, '', confirmReview.token, confirmedFiles)).status, 409);

 const archiveEntries = data => new Map([['manifest.json', Buffer.from(JSON.stringify(data))]]);
 const code = (packageId, ids) => ({
  id: packageId, name: packageId, kind: 'plugin', runtime: 'code', version: '1.0.0', apiVersion: 1,
  permissions: ids.map(id => ({ id, label: id })),
 });
 const setting = { key: 'fixture.caption', label: 'Caption', type: 'text' };
 const incoming = { ...code(incomingId, ['fixture.beta', 'fixture.alpha', 'fixture.unique']), settings: [setting] };
 const claimedRoute = `/admin/extensions/${stagedId}`;
 const staged = { ...code(stagedId, ['fixture.alpha', 'fixture.beta']),
  adminNavigation: [{ href: claimedRoute, label: 'Staged package settings' }], settings: [setting] };
 await owner.installEntries(archiveEntries(staged), actor.email);
 navigationReviewer = await prisma.user.create({
  data: { email: id + '-navigation@example.invalid', passwordHash:'owned navigation fixture', role:'ADMIN' },
 });
 const navigation = (href) => ({ ...incoming, adminNavigation: [{ href, label: 'Package settings' }] });
 const inspectNavigation = (href) => upload(navigation(href), '?preview=1', undefined, [], navigationReviewer);
 const otherDestination = await inspectNavigation(claimedRoute);
 assert.equal(otherDestination.status, 400, 'preflight refuses routes owned by another package');
 const samePrefix = await inspectNavigation(`/admin/extensions/${incomingId}-archive`);
 assert.equal(samePrefix.status, 400, 'preflight claims a full route segment');
 assert.equal((await inspectNavigation(`/admin/extensions/${incomingId}/settings?tab=overview`)).status, 200);
 const repeatedSetting = { ...incoming, settings: [setting, { ...setting, label: 'Second caption' }] };
 const repeatedSettingReview = await upload(repeatedSetting, '?preview=1', undefined, [], navigationReviewer);
 assert.equal(repeatedSettingReview.status, 400, 'preflight applies the build-time setting key rule');
 assert.match((await repeatedSettingReview.json()).error, /duplicate setting key "fixture\.caption"/);
 const declarativeSetting = { ...setting, key: 'caption' };
 const declarative = { id: incomingId, name: incomingId, kind: 'plugin', runtime: 'declarative',
  version: '1.0.0', settings: [declarativeSetting] };
 const declarativeConflict = { ...declarative, settings: [declarativeSetting, { ...declarativeSetting, label: 'Second caption' }] };
 const rejectedDeclarative = await upload(declarativeConflict, '?preview=1', undefined, [], navigationReviewer);
 assert.equal(rejectedDeclarative.status, 400, 'declarative fields must also have distinct keys');
 assert.match((await rejectedDeclarative.json()).error, /duplicate setting key "caption"/);
 assert.equal((await upload(declarative, '?preview=1', undefined, [], navigationReviewer)).status, 200);
 assert.equal(await owner.loadPackage(incomingId), null);
 // These two independent synthetic component names yield the same stable
 // component ID. Existing pages save that ID rather than the package name.
 const { packageComponentId } = load('src/modules/site/domain/components.ts');
 const component = name => ({ name, title: { fa: 'نمونه', en: 'Fixture' }, template: 'card.html' });
 const componentFiles = [['card.html', Buffer.from('<p>Fixture component</p>')]];
 const firstComponent = { ...declarative, id: 'owned-component-a', components: [{
   ...component('fixture-d4992ccfae9a'), fields: [{ key: 'art', type: 'image' }, { key: 'target', type: 'url' }],
 }] };
 const secondComponent = { ...declarative, id: 'owned-component-b', components: [component('fixture-e51375a8a234')] };
 const componentId = data => packageComponentId(data.id, data.components[0].name);
 assert.equal(componentId(firstComponent), componentId(secondComponent));
 for (const candidate of [firstComponent, secondComponent]) {
   assert.equal(await prisma.setting.findUnique({ where: { key: 'package.' + candidate.id + '.v1' } }), null);
   collisionFixtures.push(candidate.id);
 }
 const libraryOwner = load('src/modules/site/server/components.ts');
 const custom = { id: componentId(firstComponent), name: 'Legacy fixture', html: '<p>Legacy fixture</p>' };
 const originalComponents = (await libraryOwner.getComponentLibrary()).components;
 assert.ok(!originalComponents.some(item => item.id === custom.id));
 componentsBefore = await prisma.setting.findUnique({ where: { key: componentsKey } });
 const { emptyDoc, createSection, createWidget } = load('src/modules/site/domain/builder.ts');
 const { builderKey, draftKey, builderHistoryType, USER_TEMPLATES_KEY } = load('src/modules/site/server/builder.ts');
 const designId = 'owned-reference-' + Date.now();
 const makeDesign = (widget) => {
   const doc = emptyDoc();
   const section = createSection(1);
   section.columns[0].widgets.push(widget);
   doc.sections.push(section);
   return doc;
 };
 const orphan = createWidget('component');
 orphan.props.componentId = custom.id;
 const orphanDoc = makeDesign(orphan);
 const installFirst = () => owner.installEntries(new Map([['manifest.json', Buffer.from(JSON.stringify(firstComponent))], ...componentFiles]), actor.email);
 const revisionIds = [];
 const templateBefore = await prisma.setting.findUnique({ where: { key: USER_TEMPLATES_KEY } });
 referenceReviewer = await prisma.user.create({
   data: { email: id + '-reference@example.invalid', passwordHash: 'owned builder reference fixture', role: 'ADMIN' },
 });
 try {
   for (const key of [builderKey(designId), draftKey(designId), draftKey(designId, referenceReviewer.id)]) {
     const value = JSON.stringify(key === draftKey(designId, referenceReviewer.id) ? { ...orphanDoc, baseRevision: '0'.repeat(64) } : orphanDoc);
     await prisma.setting.create({ data: { key, value } });
     await assert.rejects(installFirst(), /unowned saved design reference/);
     await assert.rejects(libraryOwner.saveComponentLibrary({ components: [...originalComponents, custom] }), error => error.status === 409);
     assert.equal((await prisma.setting.findUniqueOrThrow({ where: { key } })).value, value);
     await prisma.setting.delete({ where: { key } });
   }
   const templates = JSON.stringify([...(templateBefore ? JSON.parse(templateBefore.value) : []),
     { id: designId, name: 'Existing fixture', kind: 'page', doc: orphanDoc }]);
   await prisma.setting.upsert({ where: { key: USER_TEMPLATES_KEY }, create: { key: USER_TEMPLATES_KEY, value: templates }, update: { value: templates } });
   const preflightReference = await upload(firstComponent, '?preview=1', undefined, componentFiles, referenceReviewer);
   assert.equal(preflightReference.status, 400);
   assert.match((await preflightReference.json()).error, /unowned saved design reference/);
   if (templateBefore) await prisma.setting.update({ where: { key: USER_TEMPLATES_KEY }, data: { value: templateBefore.value } });
   else await prisma.setting.delete({ where: { key: USER_TEMPLATES_KEY } });

   const archived = await prisma.contentRevision.create({ data: { entityType: builderHistoryType(designId), entityId: 1, version: 1,
     snapshot: JSON.stringify({ configurationDocument: JSON.stringify(orphanDoc) }) } });
   revisionIds.push(archived.id);
   await assert.rejects(installFirst(), /unowned saved design reference/);
   await assert.rejects(libraryOwner.restoreComponentLibrary(1, { components: JSON.stringify([...originalComponents, custom]) }, async () => {}), error => error.status === 409);
   const historyType = 'settings-site-components';
   const last = await prisma.contentRevision.findFirst({ where: { entityType: historyType, entityId: 1 }, orderBy: { version: 'desc' } });
   const proof = await prisma.contentRevision.create({ data: { entityType: historyType, entityId: 1, version: (last?.version || 0) + 1,
     snapshot: JSON.stringify({ components: JSON.stringify([custom]) }) } });
   revisionIds.push(proof.id);
   await libraryOwner.restoreComponentLibrary(1, { components: JSON.stringify([...originalComponents, custom]) }, async () => {});
   assert.ok((await libraryOwner.getComponentLibrary()).components.some(item => item.id === custom.id));
   await libraryOwner.saveComponentLibrary({ components: originalComponents });
   assert.equal(await owner.loadPackage(firstComponent.id), null);
   const unlinkedText = createWidget('heading');
   unlinkedText.props.text = custom.id;
   await prisma.setting.create({ data: { key: builderKey(designId), value: JSON.stringify(makeDesign(unlinkedText)) } });
   await prisma.contentRevision.delete({ where: { id: archived.id } });
   assert.equal((await upload(firstComponent, '?preview=1', undefined, componentFiles, referenceReviewer)).status, 200);
 } finally {
   await prisma.setting.deleteMany({ where: { key: { in: [builderKey(designId), draftKey(designId), draftKey(designId, referenceReviewer.id)] } } });
   await prisma.contentRevision.deleteMany({ where: { id: { in: revisionIds } } });
   if (templateBefore) await prisma.setting.upsert({ where: { key: USER_TEMPLATES_KEY },
     create: { key: USER_TEMPLATES_KEY, value: templateBefore.value }, update: { value: templateBefore.value } });
   else await prisma.setting.deleteMany({ where: { key: USER_TEMPLATES_KEY } });
 }
 await libraryOwner.saveComponentLibrary({ components: [...originalComponents, custom] });
 assert.ok((await libraryOwner.getComponentLibrary()).components.some(item => item.id === custom.id));
 await assert.rejects(owner.installEntries(new Map([['manifest.json', Buffer.from(JSON.stringify(firstComponent))], ...componentFiles]), actor.email), /Component identity conflict/);
 await libraryOwner.saveComponentLibrary({ components: originalComponents });
 const duplicateFields = { ...secondComponent, components: [{ ...secondComponent.components[0],
   fields: [{ key: 'caption', type: 'text' }, { key: 'caption', type: 'number' }] }] };
 componentReviewer = await prisma.user.create({
   data: { email: id + '-component@example.invalid', passwordHash: 'owned component fixture', role: 'ADMIN' },
 });
 const reviewComponent = data => upload(data, '?preview=1', undefined, componentFiles, componentReviewer);
 const fieldReview = await reviewComponent(duplicateFields);
 assert.equal(fieldReview.status, 400, 'duplicate component field keys must not be silently dropped');
 assert.match((await fieldReview.json()).error, /Duplicate field key "caption"/);
 const secondPreview = await reviewComponent(secondComponent);
 assert.equal(secondPreview.status, 200);
 const secondToken = (await secondPreview.json()).token;
 await owner.installEntries(new Map([['manifest.json', Buffer.from(JSON.stringify(firstComponent))], ...componentFiles]), actor.email);
 await assert.rejects(libraryOwner.saveComponentLibrary({ components: [...originalComponents, custom] }), error => error.status === 409);
 await assert.rejects(libraryOwner.restoreComponentLibrary(1, { components: JSON.stringify([...originalComponents, custom]) }, async () => {}), error => error.status === 409);
 assert.deepEqual((await libraryOwner.getComponentLibrary()).components, originalComponents);
 const blocked = await reviewComponent(secondComponent);
 assert.equal(blocked.status, 400);
 assert.match((await blocked.json()).error, /Component identity conflict/);
 assert.equal((await upload(secondComponent, '', secondToken, componentFiles, componentReviewer)).status, 400, 'the conflict is checked again after review');
 assert.equal(await owner.loadPackage(secondComponent.id), null);
 const firstKey = 'package.' + firstComponent.id + '.v1';
 const secondKey = 'package.' + secondComponent.id + '.v1';
 await prisma.setting.create({ data: { key: builderKey(designId), value: JSON.stringify(orphanDoc) } });
 try { await owner.setPackageEnabled(firstComponent.id, true); }
 finally { await prisma.setting.delete({ where: { key: builderKey(designId) } }); }
 const componentList = load('src/modules/packages/server/http/components.ts');
 const getPackageList = async () => {
   const response = await componentList.GET(new NextRequest('https://example.invalid/api/admin/packages/components?locale=en'));
   assert.equal(response.status, 200);
   return (await response.json()).components;
 };
 const packageCatalog = load('src/modules/packages/server/components.ts');
 const publishedFixture = await packageCatalog.getPackageComponentCatalog('en');
 assert.ok(publishedFixture.components.some(item => item.id === custom.id));
 assert.equal((await libraryOwner.componentRegistry('en')).components.get(custom.id)?.package, firstComponent.id);
 assert.ok((await getPackageList()).some(item => item.id === custom.id));
 const { exportDesign, inspectDesign } = load('src/modules/site/server/http/admin/page-builder/design-file.ts');
 const portable = await exportDesign(orphanDoc, 'design');
 assert.deepEqual(portable.components, [{ id: custom.id, package: firstComponent.id }]);
 const readPortable = (file = portable) => inspectDesign(JSON.stringify(file));
 assert.deepEqual((await readPortable()).fragment.sections, portable.sections);
 const { designImages } = load('src/modules/site/server/http/admin/page-builder/design-images.ts');
 const art = '/images/network-earth.webp', replacement = '/images/nova/forum.webp';
 const withImage = structuredClone(portable);
 withImage.sections[0].columns[0].widgets[0].props.values = JSON.stringify({ art, target: art });
 const reviewedImage = await designImages(await readPortable(withImage), undefined, () => assert.fail());
 assert.deepEqual(reviewedImage.imageSources, [{ url: art, count: 1, mask: false }]);
 const assetId = require('node:crypto').randomUUID(), picks = [{ source: 0, assetId, revision: 1 }];
 const changed = await designImages(await readPortable(withImage), picks, () => assert.fail(), 'obsolete');
 assert.equal(changed.changedImageFields, true);
 const appliedImage = await designImages(await readPortable(withImage), picks,
   async () => new Map([[assetId, { url: replacement, revision: 1 }]]), reviewedImage.imageSchema);
 assert.deepEqual(JSON.parse(appliedImage.fragment.sections[0].columns[0].widgets[0].props.values), { art: replacement, target: art });
 const wrongOwner = { id: custom.id, package: secondComponent.id };
 assert.deepEqual(await readPortable({ ...portable, components: [wrongOwner] }), { incompatible: [secondComponent.id] });
 assert.equal(await readPortable({ ...portable, components: [{ ...wrongOwner, script: 'ignored' }] }), null);
 const unknownField = structuredClone(portable);
 unknownField.sections[0].columns[0].widgets[0].props.values = '{"retired":"lost"}';
 assert.deepEqual(await readPortable(unknownField), { incompatible: [firstComponent.id] });
 const repairable = { id: 'cc-ufixture1', name: 'Independent fixture', html: '<p>Independent</p>' };
 const oldLibrary = JSON.stringify({ components: [...originalComponents, repairable, custom] });
 await prisma.setting.upsert({ where: { key: componentsKey }, create: { key: componentsKey, value: oldLibrary }, update: { value: oldLibrary } });
 let registry = await libraryOwner.componentRegistry('en');
 assert.equal(registry.conflicts.has(custom.id), true);
 assert.equal(registry.components.has(custom.id), false);
 assert.equal(registry.components.has(repairable.id), true);
 assert.deepEqual(await readPortable(), { incompatible: [firstComponent.id] });
 assert.equal(await exportDesign(orphanDoc, 'design'), null);
 assert.ok(!(await getPackageList()).some(item => item.id === custom.id));
 assert.equal((await prisma.setting.findUniqueOrThrow({ where: { key: componentsKey } })).value, oldLibrary);
 assert.ok((await libraryOwner.getComponentLibrary()).components.some(item => item.id === custom.id), 'the owner still sees the definition to repair');
 await libraryOwner.saveComponentLibrary({ components: originalComponents });
 assert.equal((await libraryOwner.componentRegistry('en')).components.get(custom.id)?.package, firstComponent.id);

 // Restore a historical package record to represent an existing conflict,
 // using the same two identities already exercised by archive admission.
 const record = JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: firstKey } })).value);
 const historical = { ...record, manifest: { ...secondComponent, components: [] }, componentNames: undefined, enabled: false,
   revisions: [{ at: record.updatedAt, path: 'manifest.json', content: JSON.stringify(secondComponent), actor: 'fixture', note: 'Retained manifest' }] };
 const componentIndex = JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: indexKey } })).value);
 await prisma.setting.create({ data: { key: secondKey, value: JSON.stringify(historical) } });
 await prisma.setting.update({ where: { key: indexKey }, data: { value: JSON.stringify({ ids: [...componentIndex.ids, secondComponent.id], rev: componentIndex.rev + 1 }) } });
 registry = await libraryOwner.componentRegistry('en');
 assert.equal(registry.conflicts.has(custom.id), true);
 assert.equal(registry.components.has(custom.id), false);
 assert.ok(!(await getPackageList()).some(item => item.id === custom.id));
 await prisma.setting.delete({ where: { key: secondKey } });
 await prisma.setting.update({ where: { key: indexKey }, data: { value: JSON.stringify({ ...componentIndex, rev: componentIndex.rev + 2 }) } });
 assert.equal((await libraryOwner.componentRegistry('en')).components.get(custom.id)?.package, firstComponent.id);
 await owner.setPackageEnabled(firstComponent.id, false);
 assert.deepEqual(await readPortable(), { incompatible: [firstComponent.id] });
 const firstStored = await prisma.setting.findUniqueOrThrow({ where: { key: firstKey } });
 const legacy = JSON.parse(firstStored.value);
 legacy.manifest.components[0].fields = duplicateFields.components[0].fields;
 legacy.files['manifest.json'] = { text: JSON.stringify(legacy.manifest) };
 await prisma.setting.update({ where: { key: firstKey }, data: { value: JSON.stringify(legacy) } });
 await assert.rejects(owner.setPackageEnabled(firstComponent.id, true), /Duplicate field key "caption"/);
 assert.equal((await owner.loadPackage(firstComponent.id)).enabled, false);
 await prisma.setting.update({ where: { key: firstKey }, data: { value: firstStored.value } });
 const retired = { ...firstComponent, version: '1.0.1', components: [] };
 await owner.installEntries(new Map([['manifest.json', Buffer.from(JSON.stringify(retired))], ...componentFiles]), actor.email);
 assert.deepEqual((await owner.loadPackage(firstComponent.id)).componentNames, [firstComponent.components[0].name]);
 await assert.rejects(libraryOwner.saveComponentLibrary({ components: [...originalComponents, custom] }), error => error.status === 409);
 await assert.rejects(owner.installEntries(new Map([['manifest.json', Buffer.from(JSON.stringify(secondComponent))], ...componentFiles]), actor.email), /Component identity conflict/);
 await owner.installEntries(new Map([['manifest.json', Buffer.from(JSON.stringify({ ...firstComponent, version: '1.0.2' }))], ...componentFiles]), actor.email);
 await owner.deletePackage(firstComponent.id);
 assert.equal((await reviewComponent(secondComponent)).status, 400, 'retained components keep their identity reservation');
 const independent = { ...secondComponent, components: [component('fixture-independent')] };
 assert.notEqual(componentId(firstComponent), componentId(independent));
 assert.equal((await reviewComponent(independent)).status, 200);
 const stagedReview = await upload(incoming, '?preview=1');
 assert.equal(stagedReview.status, 200);
 const stagedResult = await stagedReview.json();
 assert.deepEqual(stagedResult.permissionConflicts, [{ packageId: stagedId, permissionIds: ['fixture.alpha', 'fixture.beta'] }]);
 assert.equal(await owner.loadPackage(incomingId), null);
 assert.equal(await prisma.auditLog.count({ where: { targetId: incomingId } }), 0);
 await owner.installEntries(archiveEntries(code(stagedId, ['fixture.beta'])), actor.email);
 assert.equal((await upload(incoming, '', stagedResult.token)).status, 409, 'stale consent cannot confirm a changed conflict set');
 const currentReview = await upload(incoming, '?preview=1');
 assert.equal(currentReview.status, 200);
 const currentResult = await currentReview.json();
 assert.deepEqual(currentResult.permissionConflicts, [{ packageId: stagedId, permissionIds: ['fixture.beta'] }]);
 const admitted = await upload(incoming, '', currentResult.token);
 assert.equal(admitted.status, 200);
 assert.equal((await admitted.json()).package.codeStatus, 'staged');
 assert.equal((await owner.loadPackage(incomingId)).enabled, false);
 const catalogConflict = await upload(code(incomingId, ['fixture.live']), '?preview=1');
 assert.equal(catalogConflict.status, 400);
 assert.match((await catalogConflict.json()).error, /Duplicate extension permission: fixture\.live/);
 const before=await prisma.setting.findUniqueOrThrow({where:{key}}),index=await prisma.setting.findUniqueOrThrow({where:{key:indexKey}});
 const patch=(data,target=id)=>http.patchRoute(new NextRequest('http://owned.invalid/api/admin/packages/'+target,{method:'PATCH',headers:{origin:'http://owned.invalid','content-type':'application/json'},body:JSON.stringify(data)}),{params:Promise.resolve({id:target})});
 const audits=(target=id)=>prisma.auditLog.findMany({where:{targetType:'package',targetId:target},orderBy:{id:'asc'}});
 if(!process.argv.includes('--audit-only')){
  const invalid=await patch({enabled:true,settings:{unknown:'invalid'}});assert.equal(invalid.status,400);
  assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key}}),before,'invalid second action rolls back first action');assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),index);assert.equal((await audits()).length,0,'failed combined request has no success audit');
 }
 auditFault=2;auditCalls=0;const failed=await patch({enabled:true,settings:{title:'changed'}});auditFault=0;
 assert.equal(failed.status,500,'second audit failure rejects complete command');assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key}}),before,'audit failure rolls back complete package command');assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),index);assert.equal((await audits()).length,0,'first audit also rolls back');
 retryOnce=true;const success=await patch({enabled:true,settings:{title:'changed'}});assert.equal(success.status,200);const result=await success.json();assert.equal(result.package.enabled,true);assert.equal(result.package.settings.title,'changed');
 const recorded=await audits();assert.deepEqual(recorded.map(row=>row.action),['package.enable','package.settings']);assert.ok(recorded.every(row=>row.actorUserId===actor.id&&row.actorEmail===actor.email));assert.equal(JSON.parse(recorded[1].metadata).keys[0],'title');assert.ok(!recorded[1].metadata.includes('changed'),'setting values are not copied to audit');
 const current=await prisma.setting.findUniqueOrThrow({where:{key}}),currentIndex=await prisma.setting.findUniqueOrThrow({where:{key:indexKey}});
 assert.equal((await patch({})).status,200);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key}}),current);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),currentIndex);assert.equal((await audits()).length,2);
 assert.equal((await patch({},id+'-missing')).status,404);assert.equal((await patch({enabled:true},id+'-missing')).status,400);
 const wrongKind=await patch({enabled:false,settings:{title:'must-rollback'},activate:true});assert.equal(wrongKind.status,400);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key}}),current);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),currentIndex);assert.equal((await audits()).length,2);
 const defaults=load('src/modules/site/config/defaults.ts').defaultSite;await prisma.setting.upsert({where:{key:siteKey},create:{key:siteKey,value:JSON.stringify(defaults)},update:{value:JSON.stringify(defaults)}});
 const theme={...JSON.parse(fs.readFileSync('docs/packages/examples/ocean-theme/manifest.json','utf8')),id:themeId,settings:manifest.settings};
 themeReviewer = await prisma.user.create({ data: { email: themeId + '@example.invalid', passwordHash: 'owned theme fixture', role: 'ADMIN' } });
 const themeFiles = [
  ['theme.css', Buffer.from('/* قالب آزمایشی */\r\np {color:red}\r\n')],
  ['assets/sample.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNK0AAAAASUVORK5CYII=', 'base64')],
 ];
 const reviewedTheme = await upload(theme, '?preview=1', undefined, themeFiles);
 assert.equal(reviewedTheme.status, 200);
 const { token: themeToken } = await reviewedTheme.json();
 const studioDesign = { id: themeId, name: 'Imported Studio design', description: '', version: '1.0.0',
  radius: 3, colors: theme.design.colors, extends: 'clean' };
 const studioConfig = { ...defaults, themeId, themes: [...defaults.themes, studioDesign] };
 const studioBefore = await prisma.setting.update({ where: { key: siteKey }, data: { value: JSON.stringify(studioConfig) } });
 const blockedPreview = await upload(theme, '?preview=1', undefined, themeFiles);
 assert.equal(blockedPreview.status, 409);
 assert.match((await blockedPreview.json()).error, /طرح موجود در استودیو/);
 assert.equal((await upload(theme, '', themeToken, themeFiles)).status, 409, 'a design claimed after archive review is preserved');
 assert.equal((await upload(theme, '', undefined, themeFiles)).status, 409, 'direct installers keep the same collision rule');
 assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: siteKey } }), studioBefore);
 assert.equal(await prisma.setting.findUnique({ where: { key: themeKey } }), null);
 assert.equal((await audits(themeId)).length, 0);
 await prisma.setting.update({ where: { key: siteKey }, data: { value: JSON.stringify(defaults) } });
 await owner.installEntries(new Map([['manifest.json',Buffer.from(JSON.stringify(theme))],...themeFiles]),actor.email);
 const upgrade = { ...theme, version: '1.0.1' };
 const upgradePreview = await upload(upgrade, '?preview=1', undefined, themeFiles);
 assert.equal(upgradePreview.status, 200, 'a package can upgrade its own installed design');
 await owner.installEntries(new Map([['manifest.json',Buffer.from(JSON.stringify(upgrade))],...themeFiles]),actor.email);
 const themeBefore=await prisma.setting.findUniqueOrThrow({where:{key:themeKey}}),themeIndex=await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),themeSite=await prisma.setting.findUniqueOrThrow({where:{key:siteKey}});
 auditFault=3;auditCalls=0;assert.equal((await patch({enabled:true,settings:{title:'theme-title'},activate:true},themeId)).status,500);auditFault=0;
 assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:themeKey}}),themeBefore);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),themeIndex);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:siteKey}}),themeSite);assert.equal((await audits(themeId)).length,0,'third audit failure rolls back first two plus theme selection');
 const activated=await patch({enabled:true,settings:{title:'theme-title'},activate:true},themeId);assert.equal(activated.status,200);assert.equal((await activated.json()).package.active,true);assert.equal(JSON.parse((await prisma.setting.findUniqueOrThrow({where:{key:siteKey}})).value).themeId,themeId);assert.deepEqual((await audits(themeId)).map(row=>row.action),['package.enable','package.settings','package.activate-theme']);
 await owner.setPackageEnabled(themeId, false);
 const unselected = JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: siteKey } })).value);
 await prisma.setting.update({ where: { key: siteKey }, data: { value: JSON.stringify({ ...unselected, themeId: defaults.themeId }) } });
 const exportRequest = new NextRequest(`http://owned.invalid/api/admin/packages/${themeId}/export`);
 const exportParams = { params: Promise.resolve({ id: themeId }) };
 const exported = await http.exportRoute(exportRequest, exportParams);
 assert.equal(exported.status, 200);
 assert.equal(exported.headers.get('content-type'), 'application/zip');
 assert.equal(exported.headers.get('content-disposition'), `attachment; filename="${themeId}-${upgrade.version}.zip"`);
 assert.equal(exported.headers.get('cache-control'), 'no-store');
 const archive = Buffer.from(await exported.arrayBuffer());
 const manifestBytes = Buffer.from(JSON.stringify(upgrade));
 const expected = new Map([['manifest.json', manifestBytes], ...themeFiles]);
 assert.deepEqual(readZip(archive, PACKAGE_LIMITS), expected);
 await owner.deletePackage(themeId);
 await prisma.setting.update({ where: { key: siteKey }, data: { value: JSON.stringify(studioConfig) } });
 assert.equal((await upload(theme, '?preview=1', undefined, themeFiles)).status, 409, 'a retained uninstall does not own a later Studio import');
 assert.deepEqual(JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: siteKey } })).value), studioConfig);
 await prisma.setting.update({ where: { key: siteKey }, data: { value: JSON.stringify(defaults) } });
 const reinstallPreview = await uploadArchive(archive, themeId, '?preview=1');
 assert.equal(reinstallPreview.status, 200);
 const reinstall = await reinstallPreview.json();
 assert.equal(reinstall.uninstalled, true);
 const reinstalled = await uploadArchive(archive, themeId, '', reinstall.token);
 assert.equal(reinstalled.status, 200);
 assert.equal((await reinstalled.json()).package.enabled, false);
 assert.equal(JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: siteKey } })).value).themeId, defaults.themeId);
 const installedAgain = await owner.loadPackage(themeId);
 for (const [file, contents] of expected) assert.deepEqual(owner.fileBuffer(installedAgain, file), contents);
 console.log('Actual PG package admin commands: staged conflicts, stale confirmations, catalog rejection, audit rollback/retry and combined commands passed.');
 }finally{auditFault=0;retryOnce=false;await prisma.auditLog.deleteMany({where:{targetType:'package',targetId:{in:[id,themeId,confirmedId,stagedId,incomingId,...collisionFixtures]}}});await prisma.setting.deleteMany({where:{key:{in:[key,themeKey,confirmedKey,'package.'+stagedId+'.v1','package.'+incomingId+'.v1',...collisionFixtures.map(id=>'package.'+id+'.v1')]}}});for(const[key,row]of[[indexKey,indexBefore],[siteKey,siteBefore],...(componentsBefore !== undefined ? [[componentsKey,componentsBefore]] : [])]){if(row)await prisma.setting.upsert({where:{key},create:{key,value:row.value},update:{value:row.value}});else await prisma.setting.deleteMany({where:{key}})}for(const user of [actor,themeReviewer,navigationReviewer,componentReviewer,referenceReviewer].filter(Boolean))await prisma.user.deleteMany({where:{id:user.id,email:user.email}});await prisma.$disconnect()}}
main().catch(error=>{console.error(error);process.exitCode=1});
