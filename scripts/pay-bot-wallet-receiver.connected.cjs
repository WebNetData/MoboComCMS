// Isolated synthetic PHP/MySQL acceptance. Existing-app mode uses private processes in mobocom-app.
const cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto')
const root=path.resolve(__dirname,'..'),stamp='mobocom-wallet-test-'+Date.now(),network=stamp+'-net',database=stamp+'-db',php=stamp+'-php',image='mobocom-wallet-php-test:local'
const existingApp = process.argv.includes('--existing-app')
const container = existingApp ? 'mobocom-app' : php
let fixtureRoot = '/tmp', httpPort = '8080'
const botRoot = () => fixtureRoot + '/bot'
const bundle = () => fixtureRoot + '/bundle'
const socket = () => fixtureRoot + '/maria.sock'
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

function run(args,input){
 const result=cp.spawnSync('docker',args,{cwd:root,input,encoding:'utf8',windowsHide:true,maxBuffer:16000000})
 if(result.status!==0)throw Error((result.stderr||result.stdout||String(result.error)).slice(-6000))
 return result.stdout
}
function containerArgs(args,detach=false){
 const mode = existingApp
  ? ['--user','1000:1000','--env','MW_BOT_ROOT='+botRoot(),'--env','MW_TMP_ROOT='+fixtureRoot,
     '--env','MW_DB_SOCKET='+socket(),'--env','MW_HTTP_PORT='+httpPort,'--env','TMPDIR='+fixtureRoot]
  : []
 return ['exec', ...(detach ? ['--detach','--env','PHP_CLI_SERVER_WORKERS=4'] : []), ...mode, container, ...args]
}
const inside = args => run(containerArgs(args))
const phpFixture = (kind,body) => ['php',fixtureRoot+'/fixture.php',kind,typeof body==='string'?body:JSON.stringify(body)]
function client(kind,body){return JSON.parse(inside(phpFixture(kind,body)))}
function sql(query){return client('sql',query)}
function request(body){const r=client('request',body);return{...r,json:JSON.parse(r.body)}}
async function parallel(kind,body){return new Promise((resolve,reject)=>cp.execFile('docker',containerArgs(phpFixture(kind,body)),{encoding:'utf8',windowsHide:true},(error,stdout)=>error?reject(error):resolve(JSON.parse(stdout))))}

async function waitReady(check,label){
 let cause
 for(let i=0;i<60;i++){
  try { if(check()) return } catch(error) { cause=error }
  await delay(500)
 }
 throw Error(label+' did not become ready',{cause})
}
const tempPattern = /^\/tmp\/mobocom-wallet-test-[A-Za-z0-9]+$/
const runInGroup = [
 'setsid','sh','-c','printf "%s\\n" "$$" > "$MW_TMP_ROOT/$1"; shift; exec "$@"','sh',
]
function stageBundle(){
 const source=path.join(root,'examples/integrations/bot-wallet')
 const fixture=path.join(root,'scripts/pay-bot-wallet-receiver.fixture.php')
 if(!existingApp){
  run(['cp',source,container+':'+bundle()])
  run(['cp',fixture,container+':'+fixtureRoot+'/fixture.php'])
  return
 }
 inside(['mkdir','-m','0700',bundle()])
 const files=['install.php','mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php','schema.sql']
 for(const [from,to] of [...files.map(file=>[path.join(source,file),bundle()+'/'+file]),[fixture,fixtureRoot+'/fixture.php']]){
  const command=containerArgs(['node','-e','const fs=require("node:fs");fs.writeFileSync(process.argv[1],fs.readFileSync(0),{flag:"wx",mode:0o600});',to])
  run(['exec','--interactive',...command.slice(1)],fs.readFileSync(from))
 }
}
async function startRuntime(){
 if(existingApp){
  fixtureRoot = run(['exec','--user','1000:1000',container,'mktemp','-d','/tmp/mobocom-wallet-test-XXXXXXXX']).trim()
  assert.match(fixtureRoot,tempPattern)
  assert.equal(inside(['realpath',fixtureRoot]).trim(),fixtureRoot)
  inside(['mariadb-install-db','--no-defaults','--auth-root-authentication-method=normal','--skip-test-db','--datadir='+fixtureRoot+'/db'])
  const daemon = ['mariadbd','--no-defaults','--datadir='+fixtureRoot+'/db','--skip-networking',
   '--socket='+socket(),'--pid-file='+fixtureRoot+'/maria.pid','--log-error='+fixtureRoot+'/maria.log']
  run(containerArgs([...runInGroup,'maria-process.pid',...daemon],true))
  const mysql = ['mariadb','--no-defaults','--protocol=socket','--socket='+socket(),'-u','root','-e']
  await waitReady(()=>inside([...mysql,'SELECT 1']).trim().endsWith('1'),'private MariaDB')
  inside([...mysql,"CREATE DATABASE wallet; CREATE USER 'wallet'@'localhost' IDENTIFIED BY 'synthetic-wallet-only'; GRANT ALL PRIVILEGES ON wallet.* TO 'wallet'@'localhost'"])
  httpPort = inside(['php','-r','echo substr(stream_socket_get_name(stream_socket_server("tcp://127.0.0.1:0"), false), 10);']).trim()
  assert(/^[0-9]{4,5}$/.test(httpPort) && Number(httpPort)>1024 && Number(httpPort)<=65535 && httpPort!=='3000')
 } else {
  run(['build','-f','examples/integrations/bot-wallet/Dockerfile.test','-t',image,'examples/integrations/bot-wallet'])
  run(['network','create',network]);run(['run','-d','--name',database,'--network',network,'-e','MARIADB_RANDOM_ROOT_PASSWORD=yes','-e','MARIADB_DATABASE=wallet','-e','MARIADB_USER=wallet','-e','MARIADB_PASSWORD=synthetic-wallet-only','mariadb:11.4'])
  run(['run','-d','--name',php,'--network',network,'-e','DBHOST='+database,image,'sleep','7200'])
  await waitReady(()=>{run(['exec',database,'healthcheck.sh','--connect','--innodb_initialized']);return true},'isolated MariaDB')
 }
 stageBundle()
 for(const file of ['install.php','mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php'])inside(['php','-l',bundle()+'/'+file])
 inside(['mkdir','-m','0700',botRoot()])
 const probe = 'probe-'+randomUUID()
 inside(['php','-r','file_put_contents($argv[1], $argv[2]);',botRoot()+'/'+probe,probe])
 const server = ['php','-d','opcache.enable=0','-S','127.0.0.1:'+httpPort,'-t',botRoot()]
 run(containerArgs(existingApp ? [...runInGroup,'php-process.pid',...server] : server,true))
 await waitReady(()=>inside(['php','-r','echo @file_get_contents($argv[1]);','http://127.0.0.1:'+httpPort+'/'+probe]).trim()===probe,'private PHP server')
}

const cleanupExisting = String.raw`
const fs = require('node:fs')
const dir = process.argv[1]
if (!/^\/tmp\/mobocom-wallet-test-[A-Za-z0-9]+$/.test(dir) || fs.realpathSync(dir)!==dir) throw Error('Unsafe fixture directory')
function groupPids(group, expected) {
 return fs.readdirSync('/proc').filter(p=>/^\d+$/.test(p)).filter(p=>{
  try {
   const stat=fs.readFileSync('/proc/'+p+'/stat','utf8')
   const fields=stat.slice(stat.lastIndexOf(')')+2).split(' ')
   return fields[2]===String(group)&&fs.readFileSync('/proc/'+p+'/cmdline','utf8').includes(expected)
  } catch { return false }
 })
}
async function stop() {
 for(const [name,marker] of [['php-process.pid',dir+'/bot'],['maria-process.pid','--datadir='+dir+'/db']]){
  let group
  try { group=Number(fs.readFileSync(dir+'/'+name,'utf8').trim()) } catch(e) { if(e.code==='ENOENT')continue;throw e }
  if(!Number.isSafeInteger(group)||group<=1)throw Error('Invalid fixture process group')
  if(!groupPids(group,marker).length)continue
  process.kill(-group,'SIGTERM')
  for(let i=0;i<100&&groupPids(group,marker).length;i++)await new Promise(resolve=>setTimeout(resolve,100))
  if(groupPids(group,marker).length)throw Error('Fixture did not exit: '+name)
 }
 fs.rmSync(dir,{recursive:true})
}
stop().catch(e=>{console.error(e.message);process.exitCode=1})
`
function stopRuntime(){
 if(existingApp){
  if(tempPattern.test(fixtureRoot)) inside(['node','-e',cleanupExisting,fixtureRoot])
  return
 }
 for(const name of [php,database]){
  if(!name.startsWith('mobocom-wallet-test-'))throw Error('Unsafe container target')
  cp.spawnSync('docker',['rm','-f',name],{encoding:'utf8'})
 }
 cp.spawnSync('docker',['network','rm',network],{encoding:'utf8'})
}
async function main(){
 try{
  await startRuntime()
  for(const profile of ['MIRZA_WALLET_V1','CIRO_WALLET_V1']){
   // Remove only this fixture's previous disposable profile.
   inside(['php','-r','foreach (glob($argv[1]."/api/*")?:[] as $p) if(is_file($p)) unlink($p);',botRoot()])
   inside(phpFixture('setup',profile))
   const sourceHash=()=>inside(['php','-r','echo hash_file("sha256",$argv[1]);',botRoot()+'/function.php'])
   const endpoint=botRoot()+'/api/mobocom-pay-wallet.php'
   const before=sourceHash()
   inside(['php','-r','file_put_contents($argv[1],"<?php // existing deployment");',endpoint])
   const install=['php',bundle()+'/install.php','--root='+botRoot(),'--profile='+profile]
   assert.throws(()=>inside([...install,'--apply']))
   assert.equal(sourceHash(),before,'destination conflict is detected before service source changes')
   assert.equal(sql("SELECT count(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mobocom_wallet_credits'")[0].n,0,'failed preflight creates no financial schema')
   inside(['php','-r','unlink($argv[1]);',endpoint])
   inside([...install,'--apply'])
   const table=profile==='CIRO_WALLET_V1'?'Payment_report':'payment_report'
   const cap=request({version:1,actions:'wallet_credit_capabilities_v1'});assert.equal(cap.status,200,JSON.stringify({profile,cap,tables:sql('SHOW TABLE STATUS'),triggers:sql('SHOW TRIGGERS')}));assert.equal(cap.json.service_guard,true);assert.equal(cap.json.profile,profile)
   function order(id){sql(`INSERT INTO ${table}(id_order,id_user,price) VALUES('${id}','123456789','75000')`)}
   function body(id){return{version:1,actions:'wallet_credit_v1',delivery_id:randomUUID(),order_id:id,user_id:'123456789',requested_amount_rial:'750000',received_amount_rial:'740000',credit_amount_rial:'725200',currency:'IRR'}}
   order('underpaid');const b=body('underpaid'),first=request(b);assert.equal(first.status,200);assert.equal(first.json.service_delivered,false)
   assert.equal(sql('SELECT Balance FROM user')[0].Balance,1072520)
   assert.deepEqual(request(b),first);assert.equal(sql('SELECT Balance FROM user')[0].Balance,1072520)
   assert.equal(request({...b,actions:'wallet_credit_status_v1'}).json.status,'credited')
   assert.equal(request({...b,credit_amount_rial:'725210'}).status,409)
   assert.equal(client('service','underpaid').status,409);assert.equal(sql('SELECT count(*) AS n FROM panel_calls')[0].n,0,'old wallet balance must never fund the requested service')
   assert.throws(()=>sql(`UPDATE ${table} SET payment_Status='paid' WHERE id_order='underpaid'`),'SQL blocks old callback claim after wallet disposition')
   order('parallel');const p=body('parallel'),results=await Promise.all([parallel('request',p),parallel('request',p)]);assert(results.every(r=>r.status===200));assert.equal(sql('SELECT Balance FROM user')[0].Balance,1145040)
   order('wrong-user');assert.equal(request({...body('wrong-user'),user_id:'987654321'}).status,409)
   order('service-first');assert.equal(client('service','service-first').status,200);assert.equal(request(body('service-first')).status,409)
   order('native-race');const race=await Promise.all([parallel('request',body('native-race')),parallel('service','native-race')]);assert.equal(race.filter(r=>r.status===200).length,1,'service attempt and wallet credit cannot both win')
   if(profile==='CIRO_WALLET_V1'){
    order('usd-active');sql("UPDATE user SET currency='USD'");const before=sql('SELECT Balance FROM user')[0].Balance;assert.equal(request(body('usd-active')).status,409);assert.equal(sql('SELECT Balance FROM user')[0].Balance,before)
    sql("UPDATE user SET currency='IRT'")
   }
   order('overflow');sql('UPDATE user SET Balance=2147483640');const overflow=body('overflow');assert.equal(request(overflow).status,409);assert.equal(request({...overflow,actions:'wallet_credit_status_v1'}).json.status,'not_found');assert.equal(sql('SELECT Balance FROM user')[0].Balance,2147483640)
   console.log(profile+': exact credit/replay, conflict, status, large prior balance/no service, SQL guard, concurrent race, currency/capacity refusal passed')

   const nextProfile = profile.replace(/_V1$/, '_V2')
   const upgrade = ['php',bundle()+'/install.php','--root='+botRoot(),'--profile='+nextProfile,'--upgrade']
   const snapshot = sql('SELECT delivery_id, order_id, fingerprint, received_rial, credit_rial FROM mobocom_wallet_credits ORDER BY delivery_id')
   const guardedHash = sourceHash()
   // Exercise the populated, additive change from the original ledger shape.
   inside(['php',fixtureRoot+'/fixture.php','legacy-schema'])
   assert.match(inside(upgrade), /Read-only preview/)
   inside([...upgrade,'--apply'])
   assert.equal(sourceHash(),guardedHash,'upgrade preserves source guards')
   assert.deepEqual(sql('SELECT delivery_id, order_id, fingerprint, received_rial, credit_rial FROM mobocom_wallet_credits ORDER BY delivery_id'),snapshot)
   assert.equal(sql("SELECT count(*) AS n FROM mobocom_wallet_credits WHERE disposition <> 'ALL_WALLET'")[0].n,0)
   assert.deepEqual(request(b),first,'old event replay remains byte-compatible')
   assert.deepEqual(request({version:1,actions:'wallet_credit_capabilities_v1'}),cap)
   assert.deepEqual(request({version:2,actions:'wallet_credit_capabilities_v2'}).json,{
    version:2,profile:nextProfile,wallet_only:true,idempotency:true,status_query:true,currency:'IRR',service_guard:true,surplus_after_paid:true,
   })

   sql('UPDATE user SET Balance=1000000')
   const balance = () => sql('SELECT Balance FROM user')[0].Balance
   const orderState = id => sql(`SELECT payment_Status FROM ${table} WHERE id_order='${id}'`)[0].payment_Status
   const overpayment = (id, disposition) => ({
    ...body(id),version:2,actions:'wallet_credit_v2',disposition,received_amount_rial:'760007',
    credit_amount_rial:disposition==='SURPLUS'?'9800':'744800',
   })
   const proof = (input,status='credited') => ({
    version:2,delivery_id:input.delivery_id,order_id:input.order_id,user_id:input.user_id,
    credit_amount_rial:input.credit_amount_rial,currency:'IRR',status,
    disposition:input.disposition,order_paid:input.disposition==='SURPLUS',
   })
   const lookup = input => request({...input,actions:'wallet_credit_status_v2'})
   const paid = id => sql(`UPDATE ${table} SET payment_Status='paid' WHERE id_order='${id}'`)
   order('over-all-wallet')
   const allWallet = overpayment('over-all-wallet','ALL_WALLET')
   const allWalletResult = request(allWallet)
   assert.deepEqual(allWalletResult.json,proof(allWallet))
   assert.equal(orderState('over-all-wallet'),'wallet_credited')
   assert.equal(balance(),1074480)
   assert.deepEqual(request(allWallet),allWalletResult)
   assert.deepEqual(lookup(allWallet).json,proof(allWallet))
   assert.equal(client('service','over-all-wallet').status,409)
   assert.throws(()=>paid('over-all-wallet'))

   order('over-surplus')
   const surplus = overpayment('over-surplus','SURPLUS')
   assert.equal(request(surplus).status,409,'pending order cannot accept surplus')
   assert.equal(lookup(surplus).status,409,'pending status cannot claim order paid')
   paid('over-surplus')
   assert.equal(request(surplus).status,409,'paid row alone does not prove a service claim')
   assert.equal(client('service','over-surplus').status,200)
   assert.deepEqual(lookup(surplus).json,proof(surplus,'not_found'))
   assert.equal(balance(),1074480,'lookup is read-only')
   assert.equal(request({...surplus,credit_amount_rial:'10010'}).status,422)
   const surplusRace = await Promise.all([parallel('request',surplus),parallel('request',surplus)])
   for (const result of surplusRace) {
    assert.equal(result.status,200)
    assert.deepEqual(JSON.parse(result.body),proof(surplus))
   }
   assert.equal(balance(),1075460,'surplus applies once')
   assert.equal(orderState('over-surplus'),'paid')
   assert.deepEqual(lookup(surplus).json,proof(surplus))
   assert.equal(request({...surplus,disposition:'ALL_WALLET'}).status,409)
   assert.equal(client('service','over-surplus').status,409,'later native service entry is blocked')
   assert.throws(()=>sql(`UPDATE ${table} SET payment_Status='wallet_credited' WHERE id_order='over-surplus'`))
   assert.throws(()=>sql(`DELETE FROM ${table} WHERE id_order='over-surplus'`))

   for (const [id, received, credit] of [
    ['fee-only-shortfall','750000','735000'],
    ['principal-shortfall','749997','734990'],
   ]) {
    order(id)
    const shortfall={...overpayment(id,'ALL_WALLET'),received_amount_rial:received,credit_amount_rial:credit}
    const beforeCredit=balance()
    assert.equal(request({...shortfall,disposition:'SURPLUS',credit_amount_rial:'10'}).status,422)
    assert.equal(balance(),beforeCredit,'invalid surplus leaves the wallet alone')
    assert.deepEqual(lookup(shortfall).json,proof(shortfall,'not_found'))
    const accepted=request(shortfall)
    assert.equal(accepted.status,200)
    assert.deepEqual(accepted.json,proof(shortfall))
    assert.deepEqual(request(shortfall),accepted)
    assert.deepEqual(lookup(shortfall).json,proof(shortfall))
    assert.equal(balance(),beforeCredit+Number(credit)/10,'shortfall applies once')
    assert.equal(orderState(id),'wallet_credited')
    assert.equal(client('service',id).status,409)
    assert.throws(()=>paid(id))
   }

   order('over-all-wallet-race')
   const overRace=await Promise.all([
    parallel('request',overpayment('over-all-wallet-race','ALL_WALLET')),
    parallel('service','over-all-wallet-race'),
   ])
   assert.equal(overRace.filter(r=>r.status===200).length,1)
   if(profile==='CIRO_WALLET_V1'){
    order('over-usd')
    sql(`UPDATE ${table} SET currency='USD' WHERE id_order='over-usd'`)
    const saved=balance()
    assert.equal(request(overpayment('over-usd','ALL_WALLET')).status,409)
    assert.equal(balance(),saved)
   }
   console.log(nextProfile+': preserved V1 history, shortfall and overpayment all-wallet, paid surplus bounds, replay, service guards and races passed')
  }
 }finally{
  stopRuntime()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
