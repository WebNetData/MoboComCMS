// Actual Identity/controller/storage/audit SQL; JWT decoding/catalog/unused code-apply doubled.
const fs=require('fs'),path=require('path'),ts=require('typescript-api'),assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server');
if(process.argv.includes('--single-connection')){const url=new URL(process.env.DATABASE_URL);url.searchParams.set('connection_limit','1');process.env.DATABASE_URL=url.toString()}
const prisma=new PrismaClient(),id='owned-crud-'+Date.now(),key='package.'+id+'.v1',themeId=id+'-theme',themeKey='package.'+themeId+'.v1',indexKey='packages.index.v1',policyKey='security.policy.v1',siteKey='site.config.v1',cache=new Map(),authAt=Date.now()-5000;let actor,indexBefore,policyBefore,siteBefore,auditFault=false;
function wrap(target){return new Proxy(target,{get(target,name){if(name==='$transaction')return(work,options)=>target.$transaction(tx=>work(wrap(tx)),options);if(name==='auditLog')return new Proxy(target[name],{get(model,method){if(method==='create')return args=>{if(auditFault)throw Error('owned CRUD audit failure');return model.create(args)};return typeof model[method]==='function'?model[method].bind(model):model[method]}});return typeof target[name]==='function'?target[name].bind(target):target[name]}})}const db=wrap(prisma);
function load(relative){const file=path.resolve(relative);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(name=>{
 if(name==='@/platform/database/prisma')return{db};if(name==='next-auth/jwt')return{getToken:async()=>({uid:actor.id,authAt})};if(name==='@/platform/config/env')return{authSecret:()=> 'owned-jwt-decoder-fixture'};if(name==='@/extensions/generated/catalog')return{extensionCatalog:[],extensionPermissionIds:[]};if(name==='@/themes/generated/catalog')return{codeThemeCatalog:[]};if(name==='@/themes/registry')return{bundledThemes: [], bundledThemeCatalog: [], sectionThemes: [], isSectionThemeId: id => id === 'businesses-editorial'};if(name==='react')return{cache:fn=>fn};if(name==='@/modules/catalog/server/storefront')return{isStoreEnabled:async()=>false};if(name==='@/modules/public-api/server/availability')return{isPublicApiEnabled:async()=>false};if(name==='@/modules/packages/server/code-apply')return{};if(name==='@/platform/observability/logger')return{logEvent:()=>{},requestIdFrom:()=>id};
 if(name.endsWith('.json'))return require(name.startsWith('@/')?path.resolve('src',name.slice(2)):path.resolve(path.dirname(file),name));if(name.startsWith('@/')){const p='src/'+name.slice(2);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'/index.ts')}if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');return require(name)
 },mod,mod.exports);return mod.exports}
async function main(){try{
 indexBefore=await prisma.setting.findUnique({where:{key:indexKey}});policyBefore=await prisma.setting.findUnique({where:{key:policyKey}});siteBefore=await prisma.setting.findUnique({where:{key:siteKey}});await prisma.setting.upsert({where:{key:policyKey},create:{key:policyKey,value:'{"requireAdmin2fa":false}'},update:{value:'{"requireAdmin2fa":false}'}});actor=await prisma.user.create({data:{email:id+'@example.invalid',passwordHash:'owned fixture',role:'ADMIN'}});
 const owner=load('src/modules/packages/server/store.ts'),http=load('src/modules/packages/server/http/admin.ts'),identity=load('src/modules/identity/server/access.ts'),{writeZip}=load('src/modules/packages/domain/zip.ts');
 const manifest={id,name:id,kind:'plugin',runtime:'declarative',version:'1.0.0'};await owner.installEntries(new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))],['a.txt',Buffer.from('original')],['icon.png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABo4KM3gAAAABJRU5ErkJggg==','base64')]]),actor.email);await owner.writePackageFile(id,'a.txt','current',actor.email);
 const base=await prisma.setting.findUniqueOrThrow({where:{key}}),index=await prisma.setting.findUniqueOrThrow({where:{key:indexKey}});
 const req=(method,data,path='',target=id)=>new NextRequest('http://owned.invalid/api/admin/packages/'+target+path,{method,headers:{origin:'http://owned.invalid','content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
 async function upload(change){const form=new FormData();form.append('file',new Blob([writeZip(new Map([['manifest.json',Buffer.from(JSON.stringify({...manifest,version:'1.1.0'}))],['a.txt',Buffer.from('uploaded')]]))],{type:'application/zip'}),'owned.zip');const encoded=new Request('http://owned.invalid',{method:'POST',body:form}),bytes=await encoded.arrayBuffer(),request=new NextRequest('http://owned.invalid/api/admin/packages',{method:'POST',headers:{origin:'http://owned.invalid','content-type':encoded.headers.get('content-type')},body:bytes});if(change){const body=request.body;Object.defineProperty(request,'body',{get:()=>({getReader(){const reader=body.getReader();let first=true;return{read:async()=>{if(first){first=false;await change()}return reader.read()},cancel:reason=>reader.cancel(reason)}}})})}return http.uploadRoute(request)}
 const context=(change,target=id)=>({params:{then(resolve,reject){(async()=>{if(change)await change();resolve({id:target})})().catch(reject)}}});
 const actions=[
 ['write','package.file.write',change=>http.putFileRoute(req('PUT',{path:'a.txt',content:'new-content'}),context(change))],
 ['file-delete','package.file.delete',change=>http.deleteFileRoute(req('DELETE',null,'/files?path=a.txt'),context(change))],
 ['restore','package.file.restore',change=>http.restoreRoute(req('POST',{index:0}),context(change))],
 ['delete','package.uninstall',change=>http.deleteRoute(req('DELETE'),context(change))],
 ['upload','package.upgrade',change=>upload(change)],
 ];
 const selected=process.argv.find(arg=>arg.startsWith('--case='))?.slice(7);if(selected&&!actions.some(item=>item[0]===selected))throw Error('Unknown CRUD case');
 async function reset(){auditFault=false;await prisma.user.update({where:{id:actor.id},data:{status:'ACTIVE'}});await prisma.setting.upsert({where:{key},create:{key,value:base.value},update:{value:base.value}});await prisma.setting.update({where:{key:indexKey},data:{value:index.value}});await prisma.auditLog.deleteMany({where:{targetType:'package',targetId:id}});identity.clearAdminPolicyCache()}
 async function unchanged(name){assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key}}),base,name+' bytes/history retained');assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),index,name+' index retained');assert.equal(await prisma.auditLog.count({where:{targetType:'package',targetId:id}}),0,name+' no success audit')}
 for(const[name,action,invoke]of actions.filter(item=>!selected||item[0]===selected)){
  if(!process.argv.includes('--authority-only')){await reset();auditFault=true;const failed=await invoke();auditFault=false;assert.equal(failed.status,500,name+' audit failure rejects command');await unchanged(name+' audit failure')}
  await reset();let changed=false;const denied=await invoke(()=>{changed=true;return prisma.user.update({where:{id:actor.id},data:{status:'SUSPENDED'}})});assert.equal(changed,true,name+' delayed boundary actually reached after admission');assert.equal(denied.status,403,name+' revocation after initial guard denied');await unchanged(name+' authority');
  await reset();const success=await invoke();assert.equal(success.status,200,name+' authorized command');const rows=await prisma.auditLog.findMany({where:{targetType:'package',targetId:id}});assert.equal(rows.length,1,name+' one canonical audit');assert.equal(rows[0].action,action);assert.equal(rows[0].actorUserId,actor.id);console.log('ok current/atomic package CRUD '+name)
 }
 if(!selected&&!process.argv.includes('--authority-only')){
  await reset();
  const open = async () => (await http.getRoute(req('GET',null,'?file=a.txt&revisions=1'),context())).json()
  const opened = await open()
  const initialRevision = opened.revisions[0]
  assert.match(opened.file.token,/^[a-f0-9]{64}$/)
  assert.match(initialRevision.token,/^[a-f0-9]{64}$/)
  const compare = token => http.getRoute(req('GET',null,'?compare='+token),context())
  assert.deepEqual((await (await compare(initialRevision.token)).json()).comparison,{path:'a.txt',previous:'original',current:'current'})
  const edit = expected => http.putFileRoute(req('PUT',{path:'a.txt',content:'from current tab',expected}),context())
  assert.equal((await edit(opened.file.token)).status,200)
  const current = await open()
  const audited = await prisma.auditLog.count({where:{targetType:'package',targetId:id}})
  assert.equal((await edit(opened.file.token)).status,409,'same old file value cannot overwrite the current version')
  assert.equal((await http.deleteFileRoute(req('DELETE',null,'/files?path=a.txt&expected='+opened.file.token),context())).status,409)
  assert.equal((await http.restoreRoute(req('POST',{index:0,expected:initialRevision.token}),context())).status,409)
  assert.equal(await prisma.auditLog.count({where:{targetType:'package',targetId:id}}),audited,'no success audit on stale commands')
  assert.equal((await open()).file.content,'from current tab')
  assert.equal((await http.deleteFileRoute(req('DELETE',null,'/files?path=a.txt&expected='+current.file.token),context())).status,200)
  const deleted = await open()
  assert.deepEqual((await (await compare(deleted.revisions[0].token)).json()).comparison,{path:'a.txt',previous:'from current tab',current:null})
  assert.equal((await http.restoreRoute(req('POST',{index:0,expected:deleted.revisions[0].token}),context())).status,200)
  assert.equal((await open()).file.content,'from current tab')
  assert.equal((await compare('0'.repeat(64))).status,409)
  assert.equal((await compare('invalid')).status,400)
  assert.equal((await http.deleteFileRoute(req('DELETE',null,'/files?path=icon.png'),context())).status,200)
  const mediaRevision = (await open()).revisions[0]
  assert.equal(mediaRevision.path,'icon.png')
  assert.equal(mediaRevision.restorable,false)
  assert.equal((await http.restoreRoute(req('POST',{index:0,expected:mediaRevision.token}),context())).status,400)
  console.log('ok editor file and history fingerprints prevent stale changes; guarded comparison restores deleted source.')

  auditFault=false;await prisma.user.update({where:{id:actor.id},data:{status:'ACTIVE'}});const defaults=load('src/modules/site/config/defaults.ts').defaultSite;await prisma.setting.upsert({where:{key:siteKey},create:{key:siteKey,value:JSON.stringify(defaults)},update:{value:JSON.stringify(defaults)}});
  const theme={...JSON.parse(fs.readFileSync('docs/packages/examples/ocean-theme/manifest.json','utf8')),id:themeId};await owner.installEntries(new Map([['manifest.json',Buffer.from(JSON.stringify(theme))],['theme.css',Buffer.from('p{}')]]),actor.email);await owner.activateTheme(themeId);
  const storedTheme=await prisma.setting.findUniqueOrThrow({where:{key:themeKey}}),storedSite=await prisma.setting.findUniqueOrThrow({where:{key:siteKey}}),storedIndex=await prisma.setting.findUniqueOrThrow({where:{key:indexKey}});identity.clearAdminPolicyCache();
  const themeCalls=[()=>http.putFileRoute(req('PUT',{path:'manifest.json',content:JSON.stringify({...theme,design:{...theme.design,radius:12}})},'',themeId),context(null,themeId))];
  for(const invoke of themeCalls){auditFault=true;assert.equal((await invoke()).status,500);auditFault=false;assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:themeKey}}),storedTheme);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:siteKey}}),storedSite);assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:indexKey}}),storedIndex);assert.equal(await prisma.auditLog.count({where:{targetType:'package',targetId:themeId}}),0)}
  assert.equal((await http.deleteRoute(req('DELETE',null,'',themeId),context(null,themeId))).status,400,'active theme uninstall refused');assert.deepEqual(await prisma.setting.findUniqueOrThrow({where:{key:siteKey}}),storedSite);console.log('ok direct theme manifest audit rollback and active-uninstall refusal preserve Site Config selection');
 }
 console.log('Actual package CRUD '+(selected||'all direct commands')+': '+(process.argv.includes('--authority-only')?'authority-only case':'authority/audit rollback and allowed execution'));
 }finally{auditFault=false;await prisma.auditLog.deleteMany({where:{targetType:'package',targetId:{in:[id,themeId]}}});await prisma.setting.deleteMany({where:{key:{in:[key,themeKey]}}});for(const[key,row]of[[indexKey,indexBefore],[policyKey,policyBefore],[siteKey,siteBefore]]){if(row)await prisma.setting.upsert({where:{key},create:{key,value:row.value},update:{value:row.value}});else await prisma.setting.deleteMany({where:{key}})}if(actor)await prisma.user.deleteMany({where:{id:actor.id,email:actor.email}});await prisma.$disconnect()}}
main().catch(error=>{console.error(error);process.exitCode=1});
