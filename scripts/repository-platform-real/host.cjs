const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict'),http=require('node:http')
const project=path.resolve(__dirname,'../..'),secrets=[]
const hash=s=>crypto.createHash('sha256').update(typeof s==='string'||Buffer.isBuffer(s)?s:JSON.stringify(s)).digest('hex')
function redacted(text){for(const value of secrets)if(value)text=text.split(value).join('[REDACTED]');return text.replace(/(postgres(?:ql)?:\/\/)[^\s/@:]+:[^\s/@]+@/g,'$1[REDACTED]@')}
function run(args,{input,env,cwd=project,timeout=300000}={}){
 const r=cp.spawnSync(args[0],args.slice(1),{cwd,input,env,encoding:'utf8',timeout,maxBuffer:32*1024*1024,windowsHide:true})
 if(r.status!==0||r.error)throw Error(redacted('LOCAL_COMMAND_FAILED '+args[0]+': '+(r.stderr||r.stdout||r.error?.message||r.status)).slice(-2400))
 return r.stdout.trim()
}
const git=(...args)=>run(['git',...args]),docker=(...args)=>run(['docker',...args])
const common=path.resolve(project,git('rev-parse','--git-common-dir')),sharedRoot=path.dirname(common)
assert.equal(path.basename(common),'.git','normal shared repository required')
function info({allowStopped=false}={}){
 const app=JSON.parse(docker('inspect','mobocom-app'))[0],pg=JSON.parse(docker('inspect','mobocom-postgres'))[0]
 assert(JSON.stringify([app.Config.Cmd,app.Config.Entrypoint]).includes('/src/scripts/local-dev-start.sh'),'known source startup required')
 assert((app.State.Running||allowStopped)&&app.Config.Labels['com.docker.compose.project']==='mobocom-local')
 assert.equal(app.Config.Labels['com.docker.compose.service'],'app-current')
 assert.deepEqual(app.HostConfig.PortBindings['3000/tcp'],[{HostIp:'127.0.0.1',HostPort:'3000'}])
 const mounted=app.Mounts.find(m=>m.Destination==='/src');assert(mounted&&!mounted.RW)
 assert.equal(path.resolve(mounted.Source),path.join(sharedRoot,'.mobocom/platform-phase-0'))
 const env=Object.fromEntries(app.Config.Env.map(x=>{const i=x.indexOf('=');return[x.slice(0,i),x.slice(i+1)]})),url=new URL(env.DATABASE_URL)
 assert(['postgres','mobocom-postgres'].includes(url.hostname)&&url.pathname==='/mobocom')
 return {app,pg,env,url,meta:{id:app.Id,postgresId:pg.Id,runtimeSource:mounted.Source,configurationHash:hash({id:app.Id,env:app.Config.Env,mounts:app.Mounts,ports:app.HostConfig.PortBindings,labels:app.Config.Labels,cmd:app.Config.Cmd,entrypoint:app.Config.Entrypoint}),databaseUrlHash:hash(env.DATABASE_URL)}}
}
function assertMeta(expected,allowStopped=false){const now=info({allowStopped}).meta;assert.equal(now.id,expected.id);assert.equal(now.postgresId,expected.postgresId);assert.equal(now.configurationHash,expected.configurationHash);return now}
function sql(text){return run(['docker','exec','-i','mobocom-postgres','sh','-c','exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1'],{input:text})}
function appliedMigrations(){
 const input='SELECT COALESCE(json_agg(migration_name ORDER BY migration_name), \'[]\') FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;'
 return JSON.parse(run(['docker','exec','-i','mobocom-postgres','sh','-c','exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1'],{input}))
}
function audit(){
 docker('cp',path.join(__dirname,'host-audit.cjs'),'mobocom-app:/tmp/mobocom-platform-original-audit.cjs')
 return JSON.parse(docker('exec','--user','node','mobocom-app','node','/tmp/mobocom-platform-original-audit.cjs'))
}
function processProof(owned=false){
 docker('cp',path.join(__dirname,'process-proof.cjs'),'mobocom-app:/tmp/mobocom-platform-process-proof.cjs')
 return JSON.parse(docker('exec','--user',owned?'node':'root','mobocom-app','node','/tmp/mobocom-platform-process-proof.cjs'))
}
function proveProcesses(expectedHash,expectedCwd,owned=false){
 const rows=processProof(owned);assert(rows.length>0,'actual Next process required')
 for(const row of rows){assert.equal(row.databaseUrlHash,expectedHash,'actual Next datasource differs');assert.equal(row.cwd,expectedCwd);if(owned)assert.equal(row.uid,1000)}
 return rows
}
async function waitReady(label,seconds=240){
 const until=Date.now()+seconds*1000
 while(Date.now()<until){
  const ok=await new Promise(resolve=>{const r=http.get({host:'127.0.0.1',port:3000,path:'/api/health/ready',headers:{Host:'localhost:3000'}},response=>{response.resume();resolve(response.statusCode===200)});r.setTimeout(8000,()=>r.destroy());r.on('error',()=>resolve(false))})
  if(ok){console.log(JSON.stringify({phase:label,ready:true}));return}
  await new Promise(resolve=>setTimeout(resolve,1000))
 }
 throw Error('LOCAL_READINESS_DEADLINE_'+label)
}
async function backup(volume,image){
 assert.match(volume,/^mobocom-platform-real-backup-[a-f0-9]{8}$/)
 assert.equal(docker('volume','ls','--quiet','--filter','name=^'+volume+'$'),'','backup name already exists')
 docker('volume','create','--label','mobocom.test-owner=platform-real-'+volume.slice(-8),volume)
 const dump=cp.spawn('docker',['exec','mobocom-postgres','sh','-c','exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc'],{stdio:['ignore','pipe','pipe'],windowsHide:true})
 const sink=cp.spawn('docker',['run','--rm','--network','none','-i','-v',volume+':/backup',image,'sh','-c','umask 077; cat > /backup/database.dump'],{stdio:['pipe','ignore','pipe'],windowsHide:true})
 dump.stdout.pipe(sink.stdin);sink.stdin.on('error',()=>{});dump.stderr.resume();sink.stderr.resume()
 const timer=setTimeout(()=>{dump.kill();sink.kill()},180000)
 try{const codes=await Promise.all([new Promise((resolve,reject)=>{dump.on('error',reject);dump.on('close',resolve)}),new Promise((resolve,reject)=>{sink.on('error',reject);sink.on('close',resolve)})]);assert.deepEqual(codes,[0,0],'backup stream must finish')}finally{clearTimeout(timer)}
 docker('run','--rm','--network','none','--volumes-from','mobocom-app:ro','-v',volume+':/backup',image,'sh','-c','set -eu; umask 077; tar -C /app/storage -cf /backup/storage.tar .; pg_restore --list /backup/database.dump > /backup/database.toc; pg_restore --file=/dev/null /backup/database.dump; test -s /backup/database.dump; test -s /backup/storage.tar')
}
function ownedNames(nonce){assert.match(nonce,/^[a-f0-9]{8}$/);return{database:'mobocom_checkout_db_'+nonce,role:'mobocom_checkout_role_'+nonce,workspace:'/tmp/mobocom-platform-e2e-'+nonce}}
function cleanRuntimeSource(source){assert.equal(git('-C',source,'status','--porcelain'),'','mounted source must stay clean')}
function overlay(source,head,workspace,output){
 const index=path.join(output,'private-test.index'),env={...process.env,GIT_INDEX_FILE:index}
 const startup=`#!/bin/sh\nset -eu\nexec env -i PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin node ${workspace}/scripts/repository-platform-real.server.cjs ${workspace}/runtime.json\n`
 assert(startup.includes('\nexec env -i '),'startup must contain actual newlines')
 try{
  run(['git','read-tree',head],{env});const blob=run(['git','hash-object','-w','--stdin'],{input:startup})
  const mode=git('ls-tree',head,'scripts/local-dev-start.sh').split(' ')[0]
  run(['git','update-index','--cacheinfo',mode,blob,'scripts/local-dev-start.sh'],{env})
  const tree=run(['git','write-tree'],{env}),commit=run(['git','commit-tree',tree,'-p',head,'-m','test: private owned platform E2E startup overlay'])
  assert.deepEqual(git('diff','--name-only',head,commit).split(/\r?\n/),['scripts/local-dev-start.sh'])
  git('update-ref','refs/mobocom-tests/platform-real-'+path.basename(workspace).slice(-8),commit)
  return commit
 }finally{if(fs.existsSync(index))fs.unlinkSync(index)}
}
module.exports={fs,path,cp,crypto,assert,project,sharedRoot,secrets,hash,redacted,run,git,docker,sql,appliedMigrations,info,assertMeta,audit,processProof,proveProcesses,waitReady,backup,ownedNames,cleanRuntimeSource,overlay}
