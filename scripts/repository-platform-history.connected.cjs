// Real canonical owners on an explicitly owned disposable PostgreSQL database only.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{PrismaClient}=require('@prisma/client')
const {commerceFixture}=require('./repository-platform-commerce.fixture.cjs')
assert.match(new URL(process.env.DATABASE_URL).pathname,/^\/mobocom_checkout_db_[a-f0-9]+$/)
assert.equal(process.platform,'linux');assert.notEqual(process.getuid(),0);assert(!fs.existsSync('.env'))
const db=new PrismaClient(),fx=commerceFixture(db),stamp='hist-'+crypto.randomBytes(6).toString('hex')
const {getPlatformHistory}=fx.load('src/modules/repository/server/platform-commerce/history.ts')
const {purchasePlatformSubscription}=fx.load('src/modules/repository/server/platform-commerce/checkout.ts')
const {readPlatformPricing,PLATFORM_PRICING_KEY}=fx.load('src/modules/repository/server/platform-commerce/settings.ts')
const {moveWallet}=fx.load('src/modules/wallet/server/wallet.ts')
const {parsePlatformHistoryResponse}=fx.load('src/modules/repository/domain/platform-history.ts')
let cases=0;const pass=name=>{cases++;console.log('PASS '+name)}
const setting=(key,value)=>db.setting.upsert({where:{key},create:{key,value:JSON.stringify(value)},update:{value:JSON.stringify(value)}})
async function financial(){
 const data={};for(const name of ['repoPlatformPurchase','repoLicense','repoProduct','walletTx','walletAccount','auditLog'])data[name]=await db[name].findMany({orderBy:{id:'asc'}})
 data.settings=await db.setting.findMany({where:{key:{in:[PLATFORM_PRICING_KEY,'repository.vendor.v1','extension.repository.state.v1']}},orderBy:{key:'asc'}})
 return crypto.createHash('sha256').update(JSON.stringify(data,(_,v)=>typeof v==='bigint'?v.toString():v)).digest('hex')
}
async function unchanged(work){const before=await financial();await work();assert.equal(await financial(),before,'history reads must never change financial rows or settings')}
async function main(){
 assert.equal((await db.$queryRaw`SELECT rolsuper FROM pg_roles WHERE rolname=current_user`)[0].rolsuper,false)
 const role=await db.role.create({data:{name:stamp,permissions:'repository.manage'}}),users={}
 for(const name of ['buyer','foreign','staff','empty'])users[name]=await db.user.create({data:{email:stamp+'-'+name+'@example.invalid',passwordHash:'synthetic only',role:name==='staff'?'ADMIN':'USER',roleId:name==='staff'?role.id:null}})
 await setting('extension.repository.state.v1',{enabled:true,settings:{}});await setting('security.policy.v1',{requireAdmin2fa:false});await setting('repository.vendor.v1',{enabled:true})
 await setting(PLATFORM_PRICING_KEY,{enabled:true,currency:'IRT',monthlyMinor:'8000000',yearlyMinor:'80000000'})
 for(const name of ['buyer','foreign','staff'])assert((await moveWallet({userId:users[name].id,currency:'IRT',amount:'1000000000',type:'ADMIN_CREDIT',idempotencyKey:stamp+'-'+name})).ok)
 const req=await fx.request(users.buyer),quoteHash=(await readPlatformPricing()).version
 const first=await purchasePlatformSubscription({operation:'BUY',months:1,quoteHash,requestId:stamp+'-buy'},{req});let until=first.entitlementUntil
 for(let i=0;i<25;i++)until=(await purchasePlatformSubscription({operation:'RENEW',months:1,quoteHash,requestId:stamp+'-renew-'+i,licenseId:first.licenseId,expectedUntil:until},{req})).entitlementUntil
 for(const [name,months]of [['foreign',12],['staff',1]])await purchasePlatformSubscription({operation:'BUY',months,quoteHash,requestId:stamp+'-'+name},{req:await fx.request(users[name])})
 await unchanged(async()=>{
  for(const [name,total]of [['buyer',26],['foreign',1],['staff',1],['empty',0]]){
   const request=await fx.request(users[name])
   for(const page of [1,2,10000]){
    const value=await getPlatformHistory(request,{page:String(page)})
    assert.equal(value.total,total);assert.equal(value.page,page);assert.equal(value.pageSize,25)
    const expected=await db.repoPlatformPurchase.findMany({where:{userId:users[name].id},orderBy:{id:'desc'},skip:(page-1)*25,take:25,select:{id:true}})
    assert.deepEqual(value.rows.map(r=>r.id),expected.map(r=>r.id));assert.deepEqual(parsePlatformHistoryResponse(value,page),value)
    for(const row of value.rows)assert.deepEqual(Object.keys(row).sort(),['id','requestId','operation','licenseId','months','priceMinor','currency','entitlementUntil','createdAt','repeated'].sort())
   }
  }
 });pass('26 own plus foreign/staff receipts, exact bounded pages, privacy and no staff bypass')
 await unchanged(async()=>{
  const anonymous=await fx.request(null)
  await assert.rejects(()=>getPlatformHistory(undefined,{}),e=>e.status===401)
  await assert.rejects(()=>getPlatformHistory(anonymous,{userId:'1'}),e=>e.status===401)
  for(const query of [{page:''},{page:'01'},{page:'1\n'},{page:1},{page:['1','2']},{page:'10001'},{userId:String(users.foreign.id)},{licenseId:String(first.licenseId)},{nonce:first.requestId}])await assert.rejects(()=>getPlatformHistory(req,query),e=>e.status===422)
 });pass('anonymous before malformed input; foreign-owner and duplicate/noncanonical filters rejected')
 await setting('repository.vendor.v1',{enabled:false});await setting(PLATFORM_PRICING_KEY,{enabled:false,currency:'IRT',monthlyMinor:'8000000',yearlyMinor:'80000000'})
 await unchanged(async()=>{assert.equal((await getPlatformHistory(req,{})).total,26);assert.equal((await getPlatformHistory(req,{page:'2'})).rows[0].entitlementUntil,first.entitlementUntil)})
 pass('sale/vendor OFF retains successful history and original historical cutoff')
 const revoked=await db.repoLicense.updateMany({where:{id:first.licenseId,status:'ACTIVE'},data:{status:'REVOKED'}});assert.equal(revoked.count,1)
 await unchanged(async()=>{const old=(await getPlatformHistory(req,{page:'2'})).rows[0];assert.equal(old.id,first.id);assert.equal(old.entitlementUntil,first.entitlementUntil);assert.notEqual(old.entitlementUntil,until);assert.equal(old.priceMinor,'8000000')})
 pass('current license renewal/revocation cannot rewrite original receipt')
 assert.equal((await db.user.updateMany({where:{id:users.buyer.id,status:'ACTIVE'},data:{status:'BANNED'}})).count,1)
 await unchanged(async()=>await assert.rejects(()=>getPlatformHistory(req,{page:'bad'}),e=>e.status===401))
 assert.equal((await db.user.updateMany({where:{id:users.buyer.id,status:'BANNED'},data:{status:'ACTIVE'}})).count,1)
 await db.user.update({where:{id:users.buyer.id},data:{sessionsRevokedAt:new Date(Date.now()+60000)}})
 await unchanged(async()=>await assert.rejects(()=>getPlatformHistory(req,{page:'bad'}),e=>e.status===401))
 await db.user.update({where:{id:users.buyer.id},data:{sessionsRevokedAt:null}})
 pass('current suspension and session revocation checked before query validation')
 await db.role.update({where:{id:role.id},data:{permissions:''}})
 await unchanged(async()=>assert.equal((await getPlatformHistory(await fx.request(users.staff),{})).total,1))
 pass('customer history remains own-only independent of staff permissions')
 await setting('extension.repository.state.v1',{enabled:false,settings:{}})
 await unchanged(async()=>await assert.rejects(()=>getPlatformHistory(req,{page:'bad'}),e=>e.status===404))
 pass('module OFF refuses history before malformed input with financial data preserved')
 console.log(JSON.stringify({status:'passed',cases,linuxUID:process.getuid(),syntheticOnly:true,financialReadsUnchanged:true}))
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect())
