const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname,/mobocom_pay_test_/);assert.notEqual(process.getuid?.(),0)
const db=new PrismaClient(),users=[],stamp='destinations-'+randomUUID()
let viewer,enabled=true
const load=require('./connected-source-loader.cjs')({
 '@/platform/database/prisma':{db},react:{...require('react'),cache:fn=>fn},
 '@/platform/cache/kv':{cached:async(_key,_ttl,work)=>work(),invalidate:async()=>{}},
 'next-auth/jwt':{getToken:async()=>viewer?{uid:String(viewer.id),authAt:Date.now()}:null},
 '@/extensions/server/modules':{isModuleEnabled:async()=>enabled,moduleGuard:async()=>enabled?null:Response.json({error:'off'},{status:404})},
})
const api=load('src/app/api/me/store-destinations/route.ts'),owner=load('src/modules/store/server/service-destinations.ts')
const valid={label:'حساب کاری',email:'buyer@example.invalid',account:'BuyerName',region:'US'}
const req=(method,body,origin=true)=>new NextRequest('http://localhost/api/me/store-destinations',{method,headers:{...(origin?{Origin:'http://localhost'}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})})
async function main(){
 for(const suffix of ['buyer','stranger','quota','erasure']){const user=await db.user.create({data:{email:`${stamp}-${suffix}@example.invalid`,passwordHash:'!',role:'CUSTOMER',smsAlerts:false,emailAlerts:false,pushAlerts:false}});users.push(user.id)}
 const [buyer,stranger,quota,erasure]=users.map(id=>({id}))
 viewer=buyer
 assert.equal((await api.POST(req('POST',{destination:valid},false))).status,403)
 assert.equal((await api.POST(req('POST',{destination:{...valid,password:'do-not-save'}}))).status,400)
 const created=await api.POST(req('POST',{destination:valid}));assert.equal(created.status,201,await created.clone().text());const destination=(await created.json()).destination
 assert.equal(destination.version,1);assert.equal('userId' in destination,false)
 const listing=await api.GET(req('GET'));assert.match(listing.headers.get('cache-control'),/no-store/);assert.equal((await listing.json()).destinations.length,1)
 viewer=stranger;assert.deepEqual((await (await api.GET(req('GET'))).json()).destinations,[])
 assert.equal((await api.PATCH(req('PATCH',{id:destination.id,version:1,destination:{...valid,label:'foreign'}}))).status,409)
 assert.equal((await api.DELETE(req('DELETE',{id:destination.id,version:1}))).status,409)
 const claims=await Promise.allSettled([owner.saveServiceDestination(buyer.id,{...valid,label:'one'},destination),owner.saveServiceDestination(buyer.id,{...valid,label:'two'},destination)])
 assert.equal(claims.filter(item=>item.status==='fulfilled').length,1);assert.equal(claims.find(item=>item.status==='rejected').reason.status,409)
 assert.equal((await owner.serviceDestinations(buyer.id))[0].version,2)
 await assert.rejects(owner.deleteServiceDestination(buyer.id,destination),error=>error.status===409)
 for(let i=0;i<24;i++)await owner.saveServiceDestination(quota.id,{...valid,label:`destination ${i}`})
 const last=await Promise.allSettled([owner.saveServiceDestination(quota.id,valid),owner.saveServiceDestination(quota.id,valid)])
 assert.equal(last.filter(item=>item.status==='fulfilled').length,1);assert.equal(last.find(item=>item.status==='rejected').reason.code,'DESTINATION_LIMIT')
 assert.equal(await db.storeServiceDestination.count({where:{userId:quota.id}}),25)
 await owner.saveServiceDestination(erasure.id,valid)
 let unlock,locked;const gate=new Promise(resolve=>unlock=resolve),signal=new Promise(resolve=>locked=resolve)
 const erase=db.$transaction(async tx=>{await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${erasure.id} FOR UPDATE`;locked();await gate;await tx.user.updateMany({where:{id:erasure.id,erasedAt:null},data:{erasedAt:new Date(),status:'BANNED'}});await load('src/modules/identity/server/erasure/personal.ts').erasePersonalRows(tx,erasure.id)},{timeout:10000})
 await signal;const late=owner.saveServiceDestination(erasure.id,valid);unlock();await erase;await assert.rejects(late,error=>error.status===401)
 assert.equal(await db.storeServiceDestination.count({where:{userId:erasure.id}}),0)
 viewer=erasure;assert.equal((await api.GET(req('GET'))).status,401)
 viewer=buyer;enabled=false;assert.equal((await api.GET(req('GET'))).status,404);enabled=true
 viewer=null;assert.equal((await api.GET(req('GET'))).status,401)
 console.log('PASS saved service destinations PostgreSQL: exact owner, Origin, secret-key refusal, bounded safe DTO, CAS race, quota race, module/visitor refusal, canonical erasure and late-write fencing')
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{await db.user.deleteMany({where:{id:{in:users}}});await db.$disconnect()})
