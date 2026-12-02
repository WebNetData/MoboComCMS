// Explicit isolated PHP/MySQL acceptance. No host ports, real bot, provider or shared app/database.
const cp=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto')
const root=path.resolve(__dirname,'..'),stamp='mobocom-wallet-test-'+Date.now(),network=stamp+'-net',database=stamp+'-db',php=stamp+'-php',image='mobocom-wallet-php-test:local'
function run(args){const r=cp.spawnSync('docker',args,{cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:16000000});if(r.status)throw Error((r.stderr||r.stdout).slice(-6000));return r.stdout}
function client(kind,body){return JSON.parse(run(['exec',php,'php','/tmp/fixture.php',kind,typeof body==='string'?body:JSON.stringify(body)]))}
function sql(query){return client('sql',query)}
function request(body){const r=client('request',body);return{...r,json:JSON.parse(r.body)}}
async function parallel(kind,body){return new Promise((resolve,reject)=>cp.execFile('docker',['exec',php,'php','/tmp/fixture.php',kind,typeof body==='string'?body:JSON.stringify(body)],{encoding:'utf8',windowsHide:true},(error,stdout)=>error?reject(error):resolve(JSON.parse(stdout))))}
async function main(){
 try{
  run(['build','-f','examples/integrations/bot-wallet/Dockerfile.test','-t',image,'examples/integrations/bot-wallet'])
  run(['network','create',network]);run(['run','-d','--name',database,'--network',network,'-e','MARIADB_RANDOM_ROOT_PASSWORD=yes','-e','MARIADB_DATABASE=wallet','-e','MARIADB_USER=wallet','-e','MARIADB_PASSWORD=synthetic-wallet-only','mariadb:11.4'])
  run(['run','-d','--name',php,'--network',network,'-e','DBHOST='+database,image,'sleep','7200'])
  run(['cp',path.join(root,'examples/integrations/bot-wallet'),php+':/tmp/bundle'])
  run(['cp',path.join(root,'scripts/pay-bot-wallet-receiver.fixture.php'),php+':/tmp/fixture.php'])
  let ready=false
  for(let i=0;i<60;i++){const r=cp.spawnSync('docker',['exec',database,'healthcheck.sh','--connect','--innodb_initialized'],{encoding:'utf8'});if(r.status===0){ready=true;break}await new Promise(r=>setTimeout(r,500))}
  assert(ready,'isolated MariaDB ready')
  for(const file of ['install.php','mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php'])run(['exec',php,'php','-l','/tmp/bundle/'+file])
  run(['exec',php,'php','-r','mkdir("/tmp/bot",0700,true);'])
  run(['exec','-d','-e','PHP_CLI_SERVER_WORKERS=4',php,'php','-d','opcache.enable=0','-S','0.0.0.0:8080','-t','/tmp/bot'])
  for(const profile of ['MIRZA_WALLET_V1','CIRO_WALLET_V1']){
   // Remove only this disposable container's previous profile tree.
   run(['exec',php,'php','-r','foreach (glob("/tmp/bot/api/*")?:[] as $p) if(is_file($p)) unlink($p);'])
   run(['exec',php,'php','/tmp/fixture.php','setup',profile])
   const before=run(['exec',php,'php','-r','echo hash_file("sha256","/tmp/bot/function.php");'])
   run(['exec',php,'php','-r','file_put_contents("/tmp/bot/api/mobocom-pay-wallet.php","<?php // existing deployment");'])
   assert.throws(()=>run(['exec',php,'php','/tmp/bundle/install.php','--root=/tmp/bot','--profile='+profile,'--apply']))
   assert.equal(run(['exec',php,'php','-r','echo hash_file("sha256","/tmp/bot/function.php");']),before,'destination conflict is detected before service source changes')
   assert.equal(sql("SELECT count(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mobocom_wallet_credits'")[0].n,0,'failed preflight creates no financial schema')
   run(['exec',php,'php','-r','unlink("/tmp/bot/api/mobocom-pay-wallet.php");'])
   run(['exec',php,'php','/tmp/bundle/install.php','--root=/tmp/bot','--profile='+profile,'--apply'])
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
  }
 }finally{
  for(const name of [php,database]){if(!name.startsWith('mobocom-wallet-test-'))throw Error('Unsafe container target');cp.spawnSync('docker',['rm','-f',name],{encoding:'utf8'})}
  cp.spawnSync('docker',['network','rm',network],{encoding:'utf8'})
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
