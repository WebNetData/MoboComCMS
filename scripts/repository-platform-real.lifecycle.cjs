// This explicit local test temporarily replaces the ONE existing Next process, then restores it.
// It never changes Docker Config.Env/mounts or writes fixtures to the site's database.
const h=require('./repository-platform-real/host.cjs'),prep=require('./repository-platform-real/prepare.cjs')
const {fs,path,assert}=h,root=path.join(h.sharedRoot,'.mobocom/platform-real-e2e'),lock=path.join(root,'active.lock')
class RecoveryProbe extends Error{}
function save(s){
 fs.mkdirSync(s.output,{recursive:true});const file=path.join(s.output,'lifecycle.json'),temp=file+'.next'
 const fd=fs.openSync(temp,'w',0o600);try{fs.writeFileSync(fd,JSON.stringify(s,null,2));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 // Windows readers/antivirus may briefly hold the destination without delete sharing.
 // Retry only the atomic journal rename; never replay a lifecycle phase or money command.
 for(let attempt=0;;attempt++){
  try{fs.renameSync(temp,file);break}catch(error){
   if(process.platform!=='win32'||!['EPERM','EACCES','EBUSY'].includes(error.code)||attempt>=9)throw error
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25*(attempt+1))
  }
 }
}
function phase(s,name){s.phase=name;save(s);console.log(JSON.stringify({phase:name,nonce:s.nonce}))}
function verifyRestoredState(s){
 const {migrationCount:previous,...original}=s.before
 const {migrationCount:current,...restored}=s.after
 assert.deepEqual(restored,original,'original data or configuration changed; never automatically restore customer data')
 if(previous===current)return
 assert(s.backupVerified&&current>previous,'only backed-up startup migrations may advance the restored schema')
 const files=h.git('diff','--name-status',s.originalSourceHead,s.sourceCommit,'--','prisma/migrations/').split(/\r?\n/)
 const pattern=/^A\tprisma\/migrations\/([0-9]+_[a-z0-9_]+)\/migration\.sql$/
 assert(files.every(file=>pattern.test(file)),'startup migration changes may only add migration directories')
 const namesAt=ref=>h.git('ls-tree','-d','--name-only',ref,'prisma/migrations/').split(/\r?\n/).map(file=>path.posix.basename(file)).sort()
 const priorNames=namesAt(s.originalSourceHead), reviewedNames=namesAt(s.sourceCommit)
 assert.equal(priorNames.length,previous)
 assert.equal(reviewedNames.length,current)
 assert.deepEqual(h.appliedMigrations().sort(),reviewedNames,'applied schema differs from the reviewed checkout')
 s.addedMigrations=files.map(file=>file.match(pattern)[1])
 assert.equal(s.addedMigrations.length,current-previous)
}
async function restore(s){
 phase(s,'restoring-original-site');h.assertMeta(s.originalMeta,true)
 h.cleanRuntimeSource(s.originalMeta.runtimeSource)
 const actual=h.git('-C',s.originalMeta.runtimeSource,'rev-parse','HEAD')
 assert([s.originalSourceHead,s.overlayCommit,s.sourceCommit].filter(Boolean).includes(actual),'unexpected runtime source; preserve it')
 h.git('-C',s.originalMeta.runtimeSource,'switch','--detach',s.sourceCommit)
 h.docker('restart','mobocom-app');await h.waitReady('original-site-restored')
 s.restoredProcesses=h.proveProcesses(s.originalMeta.databaseUrlHash,'/app')
 h.assertMeta(s.originalMeta);s.after=h.audit()
 verifyRestoredState(s)
 assert.equal(s.after.salesEnabled,false)
 s.restored=true;phase(s,'original-site-verified')
}
function cleanupOwned(s){
 assert(s.restored||!s.switched,'never clean up an owned server before verified restoration')
 const names=h.ownedNames(s.nonce);assert.equal(names.database,s.database);assert.equal(names.role,s.role);assert.equal(names.workspace,s.workspace)
 if(s.databaseCreated){h.sql(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${s.role}' AND shobj_description(oid,'pg_authid') IS DISTINCT FROM 'mobocom-platform-real:${s.nonce}:${s.sourceCommit}') THEN RAISE EXCEPTION 'UNOWNED_ROLE'; END IF; IF EXISTS (SELECT 1 FROM pg_database WHERE datname='${s.database}' AND pg_get_userbyid(datdba)::text IS DISTINCT FROM '${s.role}') THEN RAISE EXCEPTION 'UNOWNED_DATABASE'; END IF; END $$;\nDROP DATABASE IF EXISTS "${s.database}" WITH (FORCE);\nDROP ROLE IF EXISTS "${s.role}";\n`);s.databaseCreated=false}
 if(s.workspaceCreated){
  const script="const fs=require('node:fs'),assert=require('node:assert/strict');const w=process.argv[1];assert.match(w,/^\\/tmp\\/mobocom-platform-e2e-[a-f0-9]{8}$/);if(!fs.existsSync(w))process.exit(0);assert.equal(fs.realpathSync(w),w);assert(!fs.lstatSync(w).isSymbolicLink());assert.equal(fs.readFileSync(w+'/.owned-platform-real','utf8'),w.slice(-8));fs.rmSync(w,{recursive:true});"
  h.docker('exec','--user','node','mobocom-app','node','-e',script,s.workspace);s.workspaceCreated=false
 }
 if(s.backupVolume){
  assert.equal(s.backupVolume,'mobocom-platform-real-backup-'+s.nonce)
  const existing=h.docker('volume','ls','--quiet','--filter','name=^'+s.backupVolume+'$')
  if(existing){assert.equal(existing,s.backupVolume);const v=JSON.parse(h.docker('volume','inspect',s.backupVolume))[0];assert.equal(v.Labels?.['mobocom.test-owner'],'platform-real-'+s.nonce);h.docker('volume','rm',s.backupVolume)}
  s.backupRemoved=true
 }
 s.cleaned=true;phase(s,'complete')
 if(fs.existsSync(lock)){const owner=JSON.parse(fs.readFileSync(lock,'utf8'));assert.equal(owner.nonce,s.nonce);fs.unlinkSync(lock)}
}
async function recover(nonce){
 assert.match(nonce,/^[a-f0-9]{8}$/)
 const file=path.join(root,nonce,'lifecycle.json'),s=JSON.parse(fs.readFileSync(file,'utf8'))
 assert.equal(s.nonce,nonce);assert.equal(path.resolve(s.output),path.join(root,nonce))
 assert.equal(s.sourceCommit,h.git('rev-parse','HEAD'),'recover from the same authoritative source commit')
 if(!s.restored&&s.switched)await restore(s)
 cleanupOwned(s);console.log(JSON.stringify({recovered:true,nonce,originalSiteRestored:!!s.restored}))
}
async function main(){
 if(process.argv[2]==='--help'){console.log('node scripts/repository-platform-real.lifecycle.cjs [--hosted-delivery | --refund | --recover <8-hex nonce>]\nRequires the unchanged local mobocom-local/mobocom-app and a clean task worktree. Creates private test startup commit and owned DB/cache, then restores the same container. No production/provider calls.');return}
 if(process.argv[2]==='--recover'){await recover(process.argv[3]);return}
 const hostedDeliveryOnly=process.argv.length===3&&process.argv[2]==='--hosted-delivery'
 const refundOnly=process.argv.length===3&&process.argv[2]==='--refund'
 assert(process.argv.length===2||hostedDeliveryOnly||refundOnly,'unknown lifecycle option');assert.equal(h.git('status','--porcelain'),'','commit the reviewed slice first')
 const original=h.info();h.cleanRuntimeSource(original.meta.runtimeSource)
 fs.mkdirSync(root,{recursive:true});assert(!fs.existsSync(lock),'another lifecycle/recovery is pending; do not steal it')
 const nonce=h.crypto.randomBytes(4).toString('hex'),names=h.ownedNames(nonce),output=path.join(root,nonce)
 const s={nonce,...names,output,startedAt:new Date().toISOString(),sourceCommit:h.git('rev-parse','HEAD'),originalSourceHead:h.git('-C',original.meta.runtimeSource,'rev-parse','HEAD'),originalMeta:original.meta,switched:false,restored:false,databaseCreated:false,workspaceCreated:false}
 save(s)
 const lockFd=fs.openSync(lock,'wx',0o600);try{fs.writeFileSync(lockFd,JSON.stringify({nonce,sourceCommit:s.sourceCommit}));fs.fsyncSync(lockFd)}finally{fs.closeSync(lockFd)}
 let error,success=false
 try{
  phase(s,'original-preflight');s.before=h.audit();assert.equal(s.before.salesEnabled,false,'do not disturb an active sale')
  s.originalProcesses=h.proveProcesses(s.originalMeta.databaseUrlHash,'/app')
  s.backupVolume='mobocom-platform-real-backup-'+nonce;phase(s,'backing-up-original');await h.backup(s.backupVolume,original.pg.Image);s.backupVerified=true;save(s)
  const password=h.crypto.randomBytes(32).toString('base64url'),authSecret=h.crypto.randomBytes(32).toString('base64url'),panelKey=h.crypto.randomBytes(32).toString('hex')
  const url=new URL(original.env.DATABASE_URL);url.pathname='/'+s.database;url.username=s.role;url.password=password
  const config={kind:prep.KIND,nonce,workspace:s.workspace,databaseUrl:url.toString(),authSecret,panelKey,sourceCommit:s.sourceCommit,sourceHashes:prep.productHashes()}
  h.secrets.push(password,authSecret,panelKey,url.toString())
  phase(s,'creating-owned-database');s.databaseCreated=true;save(s);h.sql(`BEGIN;\nCREATE ROLE "${s.role}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '${password}';\nCOMMENT ON ROLE "${s.role}" IS 'mobocom-platform-real:${s.nonce}:${s.sourceCommit}';\nCOMMIT;\nCREATE DATABASE "${s.database}" OWNER "${s.role}";\n`);s.databaseCreated=true;save(s)
  phase(s,'preparing-owned-workspace');s.workspaceCreated=true;save(s);prep.prepare(config)
  for(const action of ['extensions','generate','migrate','types','mellat-test']){
   phase(s,'owned-'+action);const log=prep.command(config,action);fs.writeFileSync(path.join(output,action+'.redacted.log'),h.redacted(log))
  }
  phase(s,'seeding-owned-fixtures');s.seed=JSON.parse(prep.command(config,'fixture','setup'));save(s)
  const auth=JSON.parse(prep.command(config,'fixture','auth'));for(const a of Object.values(auth))h.secrets.push(a.token)
  s.overlayCommit=h.overlay(s.originalMeta.runtimeSource,s.sourceCommit,s.workspace,output);save(s)
  phase(s,'switching-to-owned-server');h.assertMeta(s.originalMeta);h.cleanRuntimeSource(s.originalMeta.runtimeSource)
  s.switched=true;save(s);h.git('-C',s.originalMeta.runtimeSource,'switch','--detach',s.overlayCommit)
  h.docker('restart','mobocom-app');await h.waitReady('owned-server')
  s.ownedProcesses=h.proveProcesses(h.hash(config.databaseUrl),s.workspace,true);save(s)
  phase(s,'real-browser-execution')
  const fixture=action=>JSON.parse(action==='prepare-platform-refund-browser' ? prep.command(config,action) : prep.command(config,'fixture',action))
  s.browser=await require('./repository-platform-real.browser.cjs').run({auth,fixture,output,hostedDeliveryOnly,refundOnly})
  assert.equal(s.browser.status,'passed');save(s);success=true
  // Deliberately enter the failure cleanup path AFTER all browser assertions passed.
  throw new RecoveryProbe('controlled post-browser recovery probe')
 }catch(e){if(e instanceof RecoveryProbe&&success){s.recoveryFaultInjected=true;save(s)}else{error=e;phase(s,'failed');s.failure=h.redacted(e.message);save(s);console.error(h.redacted(e.message))}}
 finally{
  try{
   if(s.switched&&!s.restored)await restore(s)
   cleanupOwned(s)
   if(success){const staleCleanup={...s,workspaceCreated:true,databaseCreated:true};cleanupOwned(staleCleanup);s.cleanupReplayVerified=true;save(s)}
  }catch(e){s.recoveryFailure=h.redacted(e.message);save(s);error=error||e;console.error('RESTORATION_OR_CLEANUP_FAILED: '+h.redacted(e.message))}
 }
 if(error)throw error
 assert(success&&s.restored&&s.cleaned&&s.recoveryFaultInjected&&s.cleanupReplayVerified)
 s.finishedAt=new Date().toISOString();s.durationMs=Date.parse(s.finishedAt)-Date.parse(s.startedAt);save(s)
 console.log(JSON.stringify({status:'passed',nonce,originalSiteRestored:true,originalDataAndConfigurationPreserved:true,sourceIntentionallyUpdatedTo:s.sourceCommit,controlledFailureRecovery:true,businessAPI:s.browser.businessAPI,observations:s.browser.observations.length,receipt:path.join(output,'lifecycle.json')}))
}
main().catch(e=>{console.error(h.redacted(e.message));process.exitCode=1})
