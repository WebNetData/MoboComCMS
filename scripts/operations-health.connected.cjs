// Native, read-only owner acceptance against an explicitly disposable PostgreSQL database.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {generateKeyPairSync,sign}=require('node:crypto')
const {PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server')
assert(/test|check/i.test(new URL(process.env.DATABASE_URL).pathname),'disposable database required')
const db=new PrismaClient(),stamp='health-'+Date.now(),keys=['operations.backup.config','operations.backup.state','site.config.v1']
const commercialKeys=['updates.check.v1','extension.repository.state.v1','repository.client.v1','repository.licenses.v1','siteUrl']
keys.push(...commercialKeys)
let viewer=null,dir,oldRows=[],users=[],roleId,jobs=[]
const oldEnv={BACKUP_DIR:process.env.BACKUP_DIR,BACKUP_ENCRYPTION_KEY:process.env.BACKUP_ENCRYPTION_KEY,BACKUP_SCHEDULER:process.env.BACKUP_SCHEDULER}
const sourceLoader=require('./connected-source-loader.cjs')
let providerCalls=0
const fixtureModules={
 '@/platform/database/prisma':{db},react:{...require('react'),cache:fn=>fn},
 './network':{updateJson:async()=>{providerCalls++;throw new Error('monitoring cannot refresh the update feed')}},
 'next-auth/jwt':{getToken:async()=>viewer?{uid:viewer.id,authAt:new Date().toISOString()}:null},
}
const load=sourceLoader(fixtureModules)
const {backupHealth}=load('src/modules/notifications/server/backup-status.ts')
const {healthActions}=load('src/modules/operations/domain/health.ts')
const {defaultSite}=load('src/modules/site/config/defaults.ts')
const {themeSectionTargets}=load('src/modules/site/config/types.ts')
const {resolveSectionThemeForRender,sectionThemeHealth}=load('src/modules/packages/server/section-themes.ts')
const api=load('src/modules/operations/server/http/monitoring.ts')
const request=()=>new NextRequest('http://localhost/api/admin/performance')
const dashboardRequest=()=>new NextRequest('http://localhost/api/admin/performance?view=dashboard')
async function put(key,value){await db.setting.upsert({where:{key},create:{key,value:JSON.stringify(value)},update:{value:JSON.stringify(value)}})}

async function checkVitals() {
  const page = '/' + stamp
  let writes = 0
  const observed = db.$extends({ query: { perfSample: {
    async createMany({ args, query }) { writes++; return query(args) },
  } } })
  const monitor = sourceLoader({ ...fixtureModules, '@/platform/database/prisma': { db: observed } })('src/modules/operations/server/http/monitoring.ts')
  const post = data => monitor.POST_vitals(new NextRequest('http://localhost/api/metrics/vitals', {
    method: 'POST', headers: { origin: 'http://localhost', 'content-type': 'application/json', 'user-agent': 'Mobile' },
    body: JSON.stringify(data),
  }))
  const row = { name: 'LCP', page: page + '/25?q=private', value: 825 }
  try {
    assert.equal((await post([null, { ...row, value: -1 }, { ...row, name: 'unknown' }, ...Array(9).fill(row)])).status, 204)
    assert.equal((await post([{ ...row, page: 'ب'.repeat(2500) }])).status, 204)
    assert.equal(writes, 1)
    const samples = await db.perfSample.findMany({ where: { page: { startsWith: page } } })
    assert.equal(samples.length, 7)
    assert.ok(samples.every(r => r.page === page + '/:id' && r.device === 'mobile' && r.value === 825))
  } finally { await db.perfSample.deleteMany({ where: { page: { startsWith: page } } }) }
}

async function checkBrowserAppearance() {
  const url = 'http://localhost/api/metrics/appearance'
  const headers = { origin: 'http://localhost', 'content-type': 'application/json' }
  const report = async () => {
    const response = await api.GET_admin(request())
    assert.equal(response.status, 200)
    return response.json()
  }
  const post = async (data, options = {}) => {
    const response = await api.POST_appearance(new NextRequest(url, {
      method: 'POST', headers, body: JSON.stringify(data), ...options,
    }))
    assert.equal(response.status, 204)
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }

  const before = await report()
  assert.deepEqual(before.appearanceBrowser, [])
  const marker = 'owned-browser-private-marker'
  await post({ scope: 'admin' }, { headers: { 'content-type': 'application/json' } })
  await post({ scope: 'admin' }, { headers: { ...headers, 'content-type': 'text/plain' } })
  await post({ scope: marker })
  await post({ scope: 'admin', message: marker })
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(JSON.stringify({ scope: 'admin' }).padEnd(1024, ' ')))
      controller.close()
    },
  })
  await post(null, { body: stream, duplex: 'half' })
  assert.deepEqual((await report()).appearanceBrowser, [])

  await post({ scope: 'music' })
  await post({ scope: 'music' })
  await post({ scope: 'package-layer' })
  const after = await report()
  assert.deepEqual(after.appearanceBrowser.map(item => item.scope), ['package-layer', 'music'])
  assert(after.appearanceBrowser.every(item => Number.isFinite(Date.parse(item.at))))
  assert.deepEqual(after.appearanceRuntime, before.appearanceRuntime)
  assert(!JSON.stringify(after).includes(marker))
  const clientRows = after.runtime.errors.filter(item => item.event.startsWith('appearance.browser_layer_report.'))
  assert.equal(clientRows.length, 2)
  assert(clientRows.every(item => item.path === ''))
}

async function checkStorage() {
  const previous = process.env.DOWNLOADS_ROOT
  const download = path.join(dir, 'owned-downloads-location')
  process.env.DOWNLOADS_ROOT = download
  const report = async () => {
    const response = await api.GET_admin(request())
    assert.equal(response.status, 200)
    return response.json()
  }
  try {
    const missing = await report()
    assert.deepEqual(Object.keys(missing.system.storage), ['site', 'downloads', 'backups'])
    assert.deepEqual(missing.system.storage.downloads, { state: 'missing' })
    assert.equal(missing.backup.status, 'available')
    const dashboardMissing = await (await api.GET_admin(dashboardRequest())).json()
    assert.deepEqual(dashboardMissing.storage.downloads, { state: 'missing' })
    assert.equal(missing.system.disk.total, await fs.statfs(process.cwd()).then(stat => stat.blocks * stat.bsize))
    await assert.rejects(fs.stat(download), { code: 'ENOENT' })

    await fs.writeFile(download, 'a file is not a storage directory')
    assert.deepEqual((await report()).system.storage.downloads, { state: 'unavailable' })
    await fs.unlink(download)
    await fs.mkdir(download)
    const usable = (await report()).system.storage
    for (const [area, directory] of [['downloads', download], ['backups', dir]]) {
      const { state, total, free, usedPercent } = usable[area]
      assert.equal(state, 'available')
      assert.equal(total, await fs.statfs(directory).then(stat => stat.blocks * stat.bsize))
      assert(free >= 0 && free <= total)
      assert.equal(usedPercent, Math.round(100 * (1 - free / total)))
    }
    assert(!JSON.stringify(usable).includes(path.basename(download)))
    assert(!JSON.stringify(usable).includes(path.basename(dir)))
    const dashboardCapacity = await (await api.GET_admin(dashboardRequest())).json()
    assert.deepEqual(dashboardCapacity.storage.downloads, { state: 'available', usedPercent: usable.downloads.usedPercent })

    let finishDownload
    let finishBackup
    let finishDatabase
    const downloadMount = new Promise(resolve => { finishDownload = resolve })
    const backupMount = new Promise(resolve => { finishBackup = resolve })
    const slowDatabase = new Promise(resolve => { finishDatabase = resolve })
    let downloadReads = 0
    let backupReads = 0
    let databaseReads = 0
    let databaseResult = slowDatabase
    const faultLoad = sourceLoader({
      ...fixtureModules,
      '@/platform/health/readiness': { databaseReady: () => {
        databaseReads++
        return databaseResult
      } },
      'node:fs/promises': {
        ...fs,
        statfs: directory => {
          if (directory !== download) return fs.statfs(directory)
          downloadReads++
          return downloadMount
        },
        readdir: directory => {
          if (directory !== dir) return fs.readdir(directory)
          backupReads++
          return backupMount
        },
      },
    })
    const faultApi = faultLoad('src/modules/operations/server/http/monitoring.ts')
    const faultReport = async (req = request()) => {
      const response = await faultApi.GET_admin(req)
      assert.equal(response.status, 200)
      return response.json()
    }
    const watchdog = setTimeout(() => { throw new Error('Storage capacity probe did not time out') }, 8000)
    try {
      const snapshots = await Promise.all([faultReport(), faultReport(), faultReport(dashboardRequest()), faultReport(dashboardRequest())])
      const dashboardViews = snapshots.slice(2)
      for (const view of snapshots.slice(0, 2)) {
        assert.deepEqual(view.system.storage.downloads, { state: 'unavailable' })
        assert.equal(view.system.storage.backups.state, 'available')
        assert.equal(view.backup.status, 'unavailable')
        assert(view.health.some(item => item.id === 'jobs'))
      }
      for (const view of dashboardViews) {
        assert.equal(view.memberId, viewer.id)
        assert.equal(view.database, 'unknown')
        assert.equal(view.backup.status, 'unavailable')
        assert.deepEqual(view.storage.downloads, { state: 'unavailable' })
        assert.equal(view.storage.backups.state, 'available')
        assert.ok(view.queue.failed >= 1)
      }
      assert.equal(databaseReads, 1, 'overlapping polls must share the readiness read through its deadline')
      assert.equal(downloadReads, 1, 'overlapping polls must share one read of download capacity')
      assert.equal(backupReads, 1, 'overlapping polls must share one read of backup archives')
    } finally {
      clearTimeout(watchdog)
      finishDownload(await fs.statfs(download))
      finishBackup(await fs.readdir(dir))
      finishDatabase(true)
    }
    const recovery = await faultReport()
    assert.equal(recovery.system.storage.downloads.state, 'available')
    assert.equal(recovery.backup.status, 'available')
    databaseResult = Promise.resolve(false)
    const unavailable = await faultReport(dashboardRequest())
    assert.equal(unavailable.database, 'unavailable')
    assert.equal(unavailable.backup.status, 'available')
    databaseResult = Promise.resolve(true)
    assert.equal((await faultReport(dashboardRequest())).database, 'ready')
  } finally {
    if (previous === undefined) delete process.env.DOWNLOADS_ROOT
    else process.env.DOWNLOADS_ROOT = previous
  }
}

async function checkCommercial(){
 const get=async()=>{
   const response=await api.GET_admin(request())
   assert.equal(response.status,200)
   assert.match(response.headers.get('cache-control'),/no-store/)
   return response.json()
 }
 const [updates,moduleState,config,licenseMap,siteUrl]=commercialKeys
 const now=Date.now(),iso=days=>new Date(now-days*86400000).toISOString()
 const unpublished='999999.0.0',marker='test-private-commercial-detail'
 const originalFetch=global.fetch
 try {
   global.fetch=async()=>{providerCalls++;throw new Error('monitoring cannot contact a vendor')}
   await db.setting.deleteMany({where:{key:{in:commercialKeys}}})
   const empty=await get()
   assert.equal(empty.softwareUpdate.state,'unchecked')
   await put(moduleState,{enabled:true,settings:{}})
   await put(config,{})
   assert.deepEqual((await get()).repositoryLicenses,{state:'disconnected'})

   const release={version:unpublished,body:marker,url:'https://fixture.invalid/'+marker}
   await put(updates,{checkedAt:iso(0),releases:[release],error:'',notified:''})
   const found=(await get()).softwareUpdate
   assert.equal(found.state,'available')
   assert.equal(found.latest,unpublished)
   assert(!JSON.stringify(found).includes(marker))
   await put(updates,{checkedAt:iso(0),releases:[],error:'',notified:''})
   assert.equal((await get()).softwareUpdate.state,'none-found')
   await put(updates,{checkedAt:iso(1),releases:[release],error:'',notified:''})
   assert.equal((await get()).softwareUpdate.state,'stale')
   await put(updates,{checkedAt:iso(0),releases:[release],error:marker,notified:''})
   const failed=(await get()).softwareUpdate
   assert.equal(failed.state,'failed')
   assert.equal(failed.latest,unpublished)
   assert(!JSON.stringify(failed).includes(marker))
   await put(updates,{checkedAt:iso(-1),releases:[release],error:'',notified:''})
   assert.equal((await get()).softwareUpdate.state,'unavailable')
   await put(updates,{checkedAt:'123',releases:[release],error:'',notified:''})
   assert.equal((await get()).softwareUpdate.state,'unavailable')
   await put(updates,{checkedAt:iso(0),releases:[{version:'broken'}],error:'',notified:''})
   assert.equal((await get()).softwareUpdate.state,'unavailable')
   await db.setting.update({where:{key:updates},data:{value:'broken-json'}})
   const badUpdate=await get()
   assert.equal(badUpdate.softwareUpdate.state,'unavailable')
   assert.deepEqual(badUpdate.repositoryLicenses,{state:'disconnected'})
   assert(badUpdate.health.some(item=>item.id==='jobs'))

   const {buildCertificate,canonicalJson}=load('src/modules/repository/domain/repository.ts')
   const {fingerprintOf}=load('src/modules/repository/server/crypto.ts')
   const {publicKey,privateKey}=generateKeyPairSync('ed25519')
   const pem=publicKey.export({type:'spki',format:'pem'})
   const site='control-center.example.invalid'
   const connected={url:'https://repo.example.invalid/'+marker,publicKey:pem,fingerprint:fingerprintOf(pem)}
   await put(config,connected)
   await db.setting.upsert({where:{key:siteUrl},create:{key:siteUrl,value:'https://'+site},update:{value:'https://'+site}})
   const noLicenses=(await get()).repositoryLicenses
   assert.equal(noLicenses.state,'connected')
   assert.equal(noLicenses.total,0)
   const license=(product,state='active',days=1,hostname=site,status='ACTIVE')=>{
     const certificate=buildCertificate({licenseId:17,product,site:hostname,status,now:new Date(iso(days)),updatesUntil:null})
     return {keyEnc:marker,certificate,signature:sign(null,Buffer.from(canonicalJson(certificate)),privateKey).toString('base64url'),checkedAt:iso(0),state}
   }
   const saved={
     valid:license('valid'),
     offline:license('offline','unreachable'),
     expired:license('expired','active',15),
     revoked:license('revoked','revoked'),
     'signed-revoked':license('signed-revoked','active',1,site,'REVOKED'),
     signature:{...license('signature'),signature:'bad'},
     other:license('other','active',1,'other.example.invalid'),
   }
   await put(licenseMap,saved)
   const recorded=(await get()).repositoryLicenses
   assert.deepEqual(recorded,{state:'connected',total:7,checked:7,valid:2,expired:1,revoked:2,invalid:2,unreachable:1,lastAttempt:iso(0)})
   assert(!JSON.stringify(recorded).includes(marker))
   assert(!JSON.stringify(recorded).includes('certificate'))
   assert(!JSON.stringify(recorded).includes('signed-revoked'))
   const before=await db.setting.findMany({where:{key:{in:commercialKeys}},orderBy:{key:'asc'}})
   await get()
   assert.deepEqual(await db.setting.findMany({where:{key:{in:commercialKeys}},orderBy:{key:'asc'}}),before)
   await put(config,{...connected,fingerprint:'changed'})
   assert.equal((await get()).repositoryLicenses.state,'unavailable')
   await put(config,connected)
   await put(licenseMap,Object.fromEntries(Array.from({length:102},(_,i)=>[String(i),null])))
   const bounded=(await get()).repositoryLicenses
   assert.equal(bounded.total,102)
   assert.equal(bounded.checked,100)
   assert.equal(bounded.invalid,100)
   await put(moduleState,{enabled:false,settings:{}})
   assert.deepEqual((await get()).repositoryLicenses,{state:'disabled'})
   assert.equal(await db.setting.count({where:{key:licenseMap}}),1)
   assert.equal(providerCalls,0)
 } finally {global.fetch=originalFetch}
}
async function main(){
 oldRows=await db.setting.findMany({where:{key:{in:keys}}})
 dir=await fs.mkdtemp(path.join(os.tmpdir(),'mobocom-health-'))
 process.env.BACKUP_DIR=dir;process.env.BACKUP_ENCRYPTION_KEY='33'.repeat(32);process.env.BACKUP_SCHEDULER='true'
 const role=await db.role.create({data:{name:stamp,permissions:'cms.posts'}});roleId=role.id
 const admin=await db.user.create({data:{email:stamp+'-admin@example.invalid',passwordHash:'!',role:'ADMIN',status:'ACTIVE'}});users.push(admin.id)
 const editor=await db.user.create({data:{email:stamp+'-editor@example.invalid',passwordHash:'!',role:'ADMIN',roleId,status:'ACTIVE'}});users.push(editor.id)
 assert.equal((await api.GET_admin(request())).status,403)
 viewer=editor;assert.equal((await api.GET_admin(request())).status,403,'journal permission is not system health authority')
 assert.equal((await api.GET_admin(dashboardRequest())).status,403,'the dashboard view uses the same permission')
 await put(keys[0],{enabled:false});assert.equal((await backupHealth()).status,'disabled')
 await put(keys[0],{enabled:true,chatId:'not-for-health-response'})
 assert.equal((await backupHealth()).status,'stale','absence of a recent archive is not healthy')
 const id='backup-'+Date.now()+'-aabbccddeeff',file=path.join(dir,id+'.json')
 const meta={id,createdAt:new Date().toISOString(),restore:{ok:true},privateMetadata:'not-for-health-response'}
 await fs.writeFile(file,JSON.stringify(meta))
 assert.equal((await backupHealth()).status,'unavailable','a manifest alone is not an archive')
 await fs.writeFile(path.join(dir,id+'.dump.enc'),'synthetic archive presence only')
 let health=await backupHealth();assert.equal(health.status,'available');assert.equal(health.restoreTest,'passed')
 await put(keys[1],{status:'FAILED',error:'not-for-health-response'});assert.equal((await backupHealth()).status,'failed')
 await put(keys[1],{status:'RUNNING',startedAt:new Date(Date.now()-31*60000).toISOString()});assert.equal((await backupHealth()).status,'stale')
 await put(keys[1],{status:'SUCCESS'});meta.createdAt=new Date(Date.now()-25*3600000).toISOString();await fs.writeFile(file,JSON.stringify(meta));assert.equal((await backupHealth()).status,'stale')
 await db.setting.update({where:{key:keys[0]},data:{value:'broken-json'}});assert.equal((await backupHealth()).status,'unavailable')
 await put(keys[0],{enabled:true});meta.createdAt=new Date().toISOString();await fs.writeFile(file,JSON.stringify(meta))
 const failed=await db.backgroundJob.create({data:{kind:'notification.deliver',status:'FAILED',dedupeKey:stamp+'-failed'}});jobs.push(failed.id)
 const stalled=await db.backgroundJob.create({data:{kind:'search.reindex',status:'RUNNING',lockedAt:new Date(Date.now()-11*60000),dedupeKey:stamp+'-stalled'}});jobs.push(stalled.id)
 const appearanceSettings={...defaultSite,customCss:'.not-for-health-response {}',sectionThemes:{admin:'admin-graphite',music:'missing-operations-palette'}}
 await put('site.config.v1',appearanceSettings)
 viewer=admin;const response=await api.GET_admin(request());assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/)
 const body=await response.json();assert(body.health.some(x=>x.id==='jobs'));assert(body.health.some(x=>x.id==='stalled'))
 const dashboard=async()=>{
   const response=await api.GET_admin(dashboardRequest())
   assert.equal(response.status,200)
   assert.equal(response.headers.get('cache-control'),'private, no-store')
   return response.json()
 }
 const baseline=await dashboard()
 const oldest=new Date('2000-01-01T00:00:00.000Z')
 const due=await db.backgroundJob.create({data:{kind:'notification.deliver',runAt:oldest,payload:'synthetic-private-payload',dedupeKey:stamp+'-ready'}})
 jobs.push(due.id)
 const future=await db.backgroundJob.create({data:{kind:'notification.deliver',runAt:new Date('2099-01-01T00:00:00.000Z'),dedupeKey:stamp+'-scheduled'}})
 jobs.push(future.id)
 const current=await dashboard()
 assert.deepEqual(Object.keys(current).sort(),['backup','cache','database','memberId','observedAt','queue','storage'])
 assert.equal(current.memberId,admin.id)
 assert.equal(current.database,'ready')
 assert.deepEqual(current.backup,{status:'available',restoreTest:'passed',latestAt:meta.createdAt})
 assert(!JSON.stringify(current).includes('not-for-health-response'))
 assert(!JSON.stringify(current).includes(path.basename(dir)))
 const oldestReadyAt=[baseline.queue.oldestReadyAt,oldest.toISOString()].filter(Boolean).sort()[0]
 assert.deepEqual(current.queue,{...baseline.queue,ready:baseline.queue.ready+1,scheduled:baseline.queue.scheduled+1,oldestReadyAt})
 assert.ok(current.queue.stalled>=1&&current.queue.failed>=1)
 assert(!JSON.stringify(current).includes('synthetic-private-payload'))
 assert.equal(body.backup.status,'available');assert(!JSON.stringify(body.backup).includes('not-for-health-response'))
 assert.deepEqual(body.appearance.map(row=>row.target),themeSectionTargets)
 assert.deepEqual(body.appearance.find(row=>row.target==='admin'),{target:'admin',state:'available',id:'admin-graphite',name:'گرافیت مدیریت',version:'1.0.0'})
 assert.deepEqual(body.appearance.find(row=>row.target==='music'),{target:'music',state:'fallback',id:'missing-operations-palette'})
 assert.deepEqual(body.appearance.find(row=>row.target==='support'),{target:'support',state:'inherited'})
 assert(!JSON.stringify(body.appearance).includes('not-for-health-response'))
 assert.deepEqual(body.appearanceRuntime,[])
 assert.equal(await resolveSectionThemeForRender(appearanceSettings,'music'),undefined)
 assert.equal(await resolveSectionThemeForRender(appearanceSettings,'support'),undefined)
 assert.equal((await resolveSectionThemeForRender(appearanceSettings,'admin')).id,'admin-graphite')
 assert.deepEqual((await (await api.GET_admin(request())).json()).appearanceRuntime,[])
 const failureMarker='synthetic-render-detail-must-not-leave-boundary'
 const persistence=load('src/modules/packages/server/store/persistence.ts')
 const faultedTheme=sourceLoader({...fixtureModules,'./store/persistence':{
   ...persistence,loadPackageFrom:async()=>{throw new Error(failureMarker)},
 }})('src/modules/packages/server/section-themes.ts')
 const faultedPackages=sourceLoader({...fixtureModules,'./store':{
   packageRevision:async()=>{throw new Error(failureMarker)},
 }})('src/modules/packages/server/runtime.ts')
 const logLines=[],originalConsoleError=console.error
 try {
   console.error=line=>logLines.push(line)
   const results=await Promise.all([
     faultedTheme.resolveSectionThemeForRender(appearanceSettings,'music'),
     faultedTheme.resolveSectionThemeForRender(appearanceSettings,'music'),
     faultedPackages.getRenderPackageRuntime('fa'),
   ])
   assert.deepEqual(results,[undefined,undefined,null])
 } finally {console.error=originalConsoleError}
 assert.equal(logLines.length,2,'repeat incidents by scope are sampled')
 assert(!JSON.stringify(logLines).includes(failureMarker))
 const withRuntime=await (await api.GET_admin(request())).json()
 assert.deepEqual(withRuntime.appearanceRuntime.map(row=>row.scope).sort(),['music','package-layer'])
 assert(withRuntime.appearanceRuntime.every(row=>!Number.isNaN(Date.parse(row.at))&&Object.keys(row).length===2))
 assert(!JSON.stringify(withRuntime).includes(failureMarker))
 assert.equal(withRuntime.appearance.find(row=>row.target==='admin').state,'available')
 const unreadable=await sectionThemeHealth({setting:{
   findUnique:args=>args.where.key==='package.missing-operations-palette.v1'
     ? Promise.reject(new Error('synthetic package read failure'))
     : db.setting.findUnique(args),
 }})
 assert.deepEqual(unreadable.find(row=>row.target==='music'),{target:'music',state:'unavailable',id:'missing-operations-palette'})
 assert.equal(unreadable.find(row=>row.target==='admin').state,'available')
 const before=await db.backgroundJob.findMany({where:{id:{in:jobs}},select:{id:true,status:true,attempts:true}})
 await api.GET_admin(request());assert.deepEqual(await db.backgroundJob.findMany({where:{id:{in:jobs}},select:{id:true,status:true,attempts:true}}),before,'monitoring cannot retry work')
 assert.deepEqual(JSON.parse((await db.setting.findUniqueOrThrow({where:{key:'site.config.v1'}})).value),appearanceSettings,'monitoring does not repair or clear assignments')
 await db.setting.update({where:{key:'site.config.v1'},data:{value:'broken-json'}})
 const partial=await api.GET_admin(request())
 assert.equal(partial.status,200)
 const partialBody=await partial.json()
 assert.equal(partialBody.appearance,null)
 assert.ok(partialBody.health.some(item=>item.id==='jobs'))
 await put('site.config.v1',{...appearanceSettings,sectionThemes:{}})
 const inherited=await (await api.GET_admin(request())).json()
 assert.equal(inherited.appearance.length,themeSectionTargets.length)
 assert.ok(inherited.appearance.every(row=>row.state==='inherited'))
 assert(healthActions({database:false,cacheDegraded:true,failedJobs:0,stalledJobs:0,backup:body.backup}).some(x=>x.id==='database'))
 await checkVitals()
 await checkBrowserAppearance()
 await checkStorage()
 await checkCommercial()
 console.log('Operations health native acceptance passed: permissions, queue and backup signals, appearance compatibility and contained render failures, read-only/no-store')
 console.log('Commercial health native acceptance passed: fresh, absent, stale and failed release evidence, signed local license states, bounded private counts and zero provider calls')
 console.log('Storage health native acceptance passed: filesystem capacity, missing and malformed paths, bounded shared reads and recovery')
 console.log('Browser appearance native acceptance passed: bounded fixed-scope input and separate runtime evidence')
}
main().finally(async()=>{
 await db.backgroundJob.deleteMany({where:{id:{in:jobs}}})
 await db.user.deleteMany({where:{id:{in:users}}});if(roleId)await db.role.delete({where:{id:roleId}})
 await db.setting.deleteMany({where:{key:{in:keys}}});for(const row of oldRows)await db.setting.create({data:{key:row.key,value:row.value}})
 for(const [key,value]of Object.entries(oldEnv))if(value===undefined)delete process.env[key];else process.env[key]=value
 if(dir&&path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('mobocom-health-'))await fs.rm(dir,{recursive:true,force:true})
 await db.$disconnect()
}).catch(error=>{console.error(error);process.exitCode=1})
