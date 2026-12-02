const assert=require('node:assert/strict')
async function main(){
 const f=await require('./pay-center.fixture.cjs')('fx-automation'),{db,load,pay,actors:[admin,,owner]}=f
 const fx=load('src/modules/fx/server/fx.ts'),{payFxReadiness}=load('src/modules/billing/server/pay/fx-readiness.ts'),{usdtEquivalent}=load('src/modules/billing/domain/pay-usdt-equivalent.ts')
 const keys=['fx.config.v1','fx.lastRun'],settings=new Map(),oldRate=await db.currencyRate.findUnique({where:{code:'USDT'}}),oldFetch=globalThis.fetch
 for(const key of keys)settings.set(key,await db.setting.findUnique({where:{key}}))
 let fetched=0,quote=100000
 const token=require('node:crypto').randomBytes(20).toString('hex')
 const oldPrivate=process.env.FX_ALLOW_PRIVATE;process.env.FX_ALLOW_PRIVATE='1'
 globalThis.fetch=async input=>{fetched++;assert(String(input).startsWith('https://rates.example.invalid/'));return new Response(JSON.stringify({data:{usdt:{sell:String(quote*10)}}}),{status:200,headers:{'content-type':'application/json'}})}
 try{
  const config=await fx.saveFxConfig({provider:'custom',apiKey:token,customUrl:'https://rates.example.invalid/?key={key}',customUnit:'IRR',customMap:{USDT:'data.usdt.sell'},currencies:['USDT'],intervalMinutes:5,maxJumpPercent:15,roundToman:1,crossRates:false,syncGatewayRate:false})
  assert(config.apiKey.startsWith('encv1:'));assert(!JSON.stringify(await db.setting.findUnique({where:{key:'fx.config.v1'}})).includes(token))
  const rawBefore=await db.currencyRate.findUnique({where:{code:'USDT'}})
  assert.equal((await fx.testFxSource({...config,apiKey:undefined})).rates.USDT,100000)
  assert.deepEqual(await db.currencyRate.findUnique({where:{code:'USDT'}}),rawBefore,'source test never changes the approved rate')
  await db.currencyRate.deleteMany({where:{code:'USDT'}})
  const applied=await fx.refreshRates();assert.equal(applied.applied.USDT,100000)
  const rate=await fx.currentCurrencyRate('USDT');assert.equal(rate.source,'custom');assert.equal(rate.rate,100000)
  assert.equal(usdtEquivalent(751640n,rate).amount,'0.7516');assert.equal(usdtEquivalent(1503280n,rate).amount,'1.5033')
  const status=await payFxReadiness(admin);assert.equal(status.canConfigure,true);assert.equal(status.automaticSource,'CONFIGURED');assert.equal(status.rate.status,'CURRENT')
  const text=JSON.stringify(status);for(const privateValue of[token,'rates.example.invalid','customMap','customUrl','apiKey'])assert(!text.includes(privateValue),'readiness does not disclose provider secrets/config')
  const before=fetched;await fx.runFxJob();assert.equal(fetched,before,'scheduler honors the saved interval')
  quote=101000;await db.setting.update({where:{key:'fx.lastRun'},data:{value:new Date(Date.now()-6*60000).toISOString()}})
  await fx.runFxJob();assert.equal(fetched,before+1);assert.equal((await fx.currentCurrencyRate('USDT')).rate,101000)
  assert.equal(usdtEquivalent(751640n,await fx.currentCurrencyRate('USDT')).amount,'0.7442')
  quote=200000;const held=await fx.refreshRates();assert.equal(held.held.USDT,200000);assert.equal((await fx.currentCurrencyRate('USDT')).rate,101000)
  assert.equal((await payFxReadiness(admin)).held.toman,200000,'held jump is explicitly separate from approved conversion')
  const beforeLocked=fetched;await db.currencyRate.update({where:{code:'USDT'},data:{locked:true,fetchedAt:new Date(Date.now()-2*3600000)}})
  assert.equal((await payFxReadiness(admin)).automaticSource,'LOCKED');assert.equal((await payFxReadiness(admin)).rate.status,'STALE')
  await assert.rejects(payFxReadiness(owner),e=>e.status===403);await assert.rejects(payFxReadiness({...admin,machine:true}),e=>e.status===403)
  assert.equal(fetched,beforeLocked,'readiness and public conversion never fetch a provider')
  quote=101000
  await db.currencyRate.update({where:{code:'USDT'},data:{rate:101000,source:'custom',locked:false,fetchedAt:new Date(),pendingRate:null,pendingAt:null}})
  let raced=false
  const manualAt=new Date()
  const raceDb=new Proxy(db,{get(target,key){if(key==='currencyRate')return new Proxy(target.currencyRate,{get(model,method){if(method==='findMany')return async(...args)=>{const rows=await model.findMany(...args);if(!raced){raced=true;await db.currencyRate.update({where:{code:'USDT'},data:{rate:102000,locked:true,source:'MANUAL',fetchedAt:manualAt}})}return rows};return typeof model[method]==='function'?model[method].bind(model):model[method]}});return typeof target[key]==='function'?target[key].bind(target):target[key]}})
  const raceFx=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db:raceDb}})('src/modules/fx/server/fx.ts')
  await raceFx.refreshRates();const racedRate=await db.currencyRate.findUniqueOrThrow({where:{code:'USDT'}})
  assert.equal(racedRate.rate,102000);assert.equal(racedRate.source,'MANUAL');assert.equal(racedRate.locked,true);assert.equal(racedRate.fetchedAt.getTime(),manualAt.getTime(),'an in-flight unchanged refresh cannot relabel a newer manual rate')
  const {payAdminHttp}=load('src/modules/billing/server/http/pay.ts')
  const response=await payAdminHttp(new (require('next/server').NextRequest)('https://mobocom.invalid/api/admin/mobocom-pay/fx-readiness',{headers:admin.req.headers}),{params:Promise.resolve({resource:'fx-readiness'})})
  assert.equal(response.status,200);assert(!JSON.stringify(await response.json()).includes(token))
  console.log('FX automation native: encrypted canonical custom API mapping IRR→Toman, test-without-write, scheduler interval/refresh, approved versus held/locked/stale, exact transaction-equivalent and sanitized authorization passed')
 }finally{
  globalThis.fetch=oldFetch;if(oldPrivate===undefined)delete process.env.FX_ALLOW_PRIVATE;else process.env.FX_ALLOW_PRIVATE=oldPrivate
  if(oldRate)await db.currencyRate.upsert({where:{code:'USDT'},create:oldRate,update:oldRate});else await db.currencyRate.deleteMany({where:{code:'USDT'}})
  await db.currencyRateLog.deleteMany({where:{code:'USDT',source:'custom'}})
  for(const [key,row]of settings)if(row)await db.setting.upsert({where:{key},create:row,update:{value:row.value}});else await db.setting.deleteMany({where:{key}})
  await f.cleanup()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
