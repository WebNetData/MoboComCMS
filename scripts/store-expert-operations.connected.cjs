const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname,/test|check/i);if(process.getuid)assert.notEqual(process.getuid(),0)
const db=new PrismaClient(),stamp=`expertops-${randomUUID()}`,ids={users:[],roles:[],orders:[],products:[]}
const load=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db},'next-auth/jwt':{getToken:async({req})=>({uid:req.headers.get('x-fixture-user'),authAt:Date.now()})}})
const api=load('src/app/api/admin/store/expert-operations/route.ts'),workApi=load('src/app/api/admin/store/orders/[id]/operations/route.ts'),buyerApi=load('src/app/api/store/orders/[id]/operations/route.ts')
const ops=load('src/modules/store/server/expert-operations.ts'),{assignOrder}=load('src/modules/store/server/order-work.ts'),{transitionOrder}=load('src/modules/store/server/orders.ts')
async function call(route,actor,body,id=1,origin='http://localhost'){const r=await route[body?'POST':'GET'](new NextRequest('http://localhost/api/admin/store/expert-operations',{method:body?'POST':'GET',headers:{'x-fixture-user':String(actor.id),'content-type':'application/json',...(origin&&{origin})},...(body?{body:JSON.stringify(body)}:{})}),{params:Promise.resolve({id:String(id)})});return{status:r.status,data:await r.json()}}
async function user(name,permissions){const role=permissions?await db.role.create({data:{name:`${stamp}-${name}`,permissions}}):null;if(role)ids.roles.push(role.id);const r=await db.user.create({data:{email:`${stamp}-${name}@example.invalid`,name,passwordHash:'fixture-only',role:role?'ADMIN':'CUSTOMER',roleId:role?.id,totpEnabledAt:role?new Date():null}});ids.users.push(r.id);return r}
async function order(buyer,expert){const r=await db.order.create({data:{userId:buyer.id,assigneeId:expert?.id,productId:ids.products[0],status:'PAID',totalMinor:1000n,totalAmount:1000,currency:'IRT',productDelivery:{create:{}}}});ids.orders.push(r.id);return r}
const settingKey='store.expert-operations.v1';let previous
async function main(){
 previous=await db.setting.findUnique({where:{key:settingKey}})
 const [manager,expert,next,buyer,stranger,support]=await Promise.all([user('manager','orders.manage'),user('expert','store.orders.handle'),user('next','store.orders.handle'),user('buyer'),user('stranger'),user('support','tickets.handle')])
 for(let i=0;i<2;i++){const p=await db.product.create({data:{slug:`${stamp}-${i}`,name:`خدمت آزمایشی ${i}`,kind:'VIRTUAL',price:1000,priceMinor:1000n}});ids.products.push(p.id)}
 let response=await call(api,manager);assert.equal(response.status,200);assert.equal(response.data.manager,true)
 assert.equal(await ops.serviceCapacity(ids.products[0]),null)
 const policy={autoAssign:true,autoAssignActorId:buyer.id,templates:[{productId:ids.products[0],steps:[{key:'review',label:'بررسی',skill:'review'},{key:'pay',label:'پرداخت',skill:'pay'}],warrantyDays:7,warrantyTerms:'جایگزینی کد نامعتبر',showCapacity:true}]}
 response=await call(api,manager,{action:'policy',policy,revision:response.data.revision});assert.equal(response.status,200);assert.equal(response.data.policy.autoAssignActorId,manager.id)
 assert.equal(response.data.policy.templates[0].showCapacity,true)
 assert.equal(await ops.serviceCapacity(ids.products[0]),'UNKNOWN')
 assert.equal(await ops.serviceCapacity(ids.products[1]),null)
 assert.equal((await call(api,expert,{action:'policy',policy,revision:response.data.revision})).status,403)
 assert.equal((await call(api,manager,{action:'profile',userId:expert.id,presence:'AVAILABLE',capacity:1,skills:['review'],productIds:[ids.products[0]],availableUntil:new Date(Date.now()+3600000).toISOString()},1,'')).status,403)
 for(const [person,skill]of[[expert,'review'],[next,'pay']]){response=await call(api,manager,{action:'profile',userId:person.id,presence:'AVAILABLE',capacity:1,skills:[skill],productIds:[ids.products[0]],availableUntil:new Date(Date.now()+3600000).toISOString()});assert.equal(response.status,200);assert.deepEqual(response.data.profile.productIds,[ids.products[0]])}
 response=await call(api,expert);assert.equal(response.data.manager,false);assert.equal(response.data.experts.length,1)
 assert.equal((await call(api,expert,{action:'profile',userId:expert.id,presence:'OFFLINE',capacity:50})).status,403)
 const a=await order(buyer),b=await order(buyer)
 assert.equal(await ops.serviceCapacity(ids.products[0]),'AVAILABLE')
 assert.equal(await ops.serviceCapacity(ids.products[0],db,new Date(Date.now()+7200000)),'UNKNOWN')
 const scope={actorId:manager.id,manager:true}
 const assignments=await Promise.allSettled([assignOrder(a.id,expert.id,scope),assignOrder(b.id,expert.id,scope)]);assert.equal(assignments.filter(r=>r.status==='fulfilled').length,1)
 const held=await db.order.findFirstOrThrow({where:{id:{in:[a.id,b.id]},assigneeId:expert.id}})
 assert.equal(await ops.serviceCapacity(ids.products[0]),'QUEUED','the second-stage specialist cannot count toward intake')
 const free=held.id===a.id?b:a
 await assert.rejects(assignOrder(free.id,next.id,scope),/مهارت/)
 const profile=await db.storeExpertProfile.findUniqueOrThrow({where:{userId:expert.id}})
 response=await call(api,expert,{action:'profile',userId:expert.id,presence:'OFFLINE',availableUntil:null,revision:profile.updatedAt.toISOString()});assert.equal(response.status,200)
 assert.equal(await ops.serviceCapacity(ids.products[0]),'UNKNOWN')
 // Current holder keeps working when presence expires or goes offline.
 response=await call(workApi,expert,{action:'initialize'},held.id);assert.equal(response.status,200);let version=response.data.work.version
 await assert.rejects(transitionOrder({orderId:held.id,to:'DELIVERED',actorId:expert.id,scope:{actorId:expert.id,manager:false}}),/مرحله|روند/)
 response=await call(workApi,expert,{action:'hold',version,reason:'انتظار پاسخ سرویس',holdUntil:new Date(Date.now()+60000).toISOString()},held.id);assert.equal(response.status,200);version=response.data.work.version
 const due=new Date(Date.now()+120000);assert.equal((await ops.runExpertOperationFollowups(due)).notified,1);assert.equal((await ops.runExpertOperationFollowups(due)).notified,0)
 const queue=await load('src/modules/support/server/expert-work-sla.ts').expertWorkQueue('store',null,due,'followup',{id:expert.id,manager:false,formIds:[]});assert.ok(queue.items.some(r=>r.id===held.id&&r.deadlines.some(d=>d.kind==='followup'&&d.overdue)))
 const notice=await db.userNotification.findFirstOrThrow({where:{dedupeKey:`store-expert-followup:${held.id}:${version}`}});assert.equal(await ops.expertOperationNoticeCurrent(notice,due),true)
 response=await call(buyerApi,buyer,undefined,held.id);assert.equal(response.data.status,'HELD');assert.equal(response.data.candidates,undefined)
 assert.equal((await call(buyerApi,stranger,undefined,held.id)).status,404)
 assert.equal((await call(workApi,support,undefined,held.id)).status,403)
 assert.equal((await call(workApi,expert,{action:'advance',version,targetExpertId:next.id},held.id)).status,409)
 response=await call(workApi,expert,{action:'resume',version},held.id);assert.equal(response.status,200);version=response.data.work.version
 assert.equal(await ops.expertOperationNoticeCurrent(notice,due),false)
 response=await call(workApi,expert,{action:'advance',version,targetExpertId:next.id,summary:'بررسی انجام شد؛ برای پرداخت ادامه دهید'},held.id);assert.equal(response.status,200);version=response.data.work.version
 assert.equal((await db.order.findUniqueOrThrow({where:{id:held.id}})).assigneeId,next.id)
 assert.equal((await call(workApi,expert,{action:'advance',version},held.id)).status,403)
 response=await call(workApi,next,{action:'advance',version},held.id);assert.equal(response.status,200);assert.equal(response.data.work.status,'READY_TO_DELIVER')
 await transitionOrder({orderId:held.id,to:'DELIVERED',actorId:next.id,scope:{actorId:next.id,manager:false},digitalDelivery:'خدمت با موفقیت انجام شد'})
 const frozen=await db.storeExpertWork.findUniqueOrThrow({where:{orderId:held.id}});assert.equal(frozen.status,'COMPLETED');assert.equal(frozen.warrantyDays,7)
 await assert.rejects(db.$executeRaw`UPDATE "StoreExpertWork" SET "warrantyDays"=0 WHERE "orderId"=${held.id}`,/immutable/)
 await db.storeExpertProfile.updateMany({where:{userId:expert.id},data:{presence:'AVAILABLE',availableUntil:new Date(Date.now()+3600000)}})
 response=await call(api,manager,{action:'auto-assign',orderId:free.id});assert.equal(response.status,201);assert.equal(response.data.assigneeId,expert.id)
 await db.role.update({where:{id:manager.roleId},data:{permissions:'tickets.handle'}})
 await assert.rejects(ops.runConfiguredExpertAutoAssignment(),/مدیر/)
 // Warranty-only configuration must preserve automatic digital delivery.
 const automatic=await db.order.create({data:{userId:buyer.id,productId:ids.products[1],status:'PAID',totalMinor:1000n,totalAmount:1000,currency:'IRT',productDelivery:{create:{}}}});ids.orders.push(automatic.id)
 await db.setting.update({where:{key:settingKey},data:{value:JSON.stringify({autoAssign:false,templates:[{productId:ids.products[1],steps:[],warrantyDays:5,warrantyTerms:'جایگزینی کد'}]})}})
 await transitionOrder({orderId:automatic.id,to:'DELIVERED',actorId:null,digitalDelivery:'نتیجه خودکار'})
 assert.equal((await db.storeExpertWork.findUniqueOrThrow({where:{orderId:automatic.id}})).warrantyDays,5)
 console.log('store-expert-operations: passed numeric product restrictions, canonical staff authority, capacity race, offline-holder continuation, stages/handoff, hold due dedupe/stale, warranty freeze and scheduler actor revocation')
}
async function cleanup(){
 if(previous)await db.setting.upsert({where:{key:settingKey},create:previous,update:{value:previous.value}});else await db.setting.deleteMany({where:{key:settingKey}})
 const notices=await db.userNotification.findMany({where:{userId:{in:ids.users}},select:{id:true}});await db.backgroundJob.deleteMany({where:{dedupeKey:{in:notices.flatMap(r=>['sms','email','push'].map(ch=>`notification:${r.id}:${ch}`))}}});await db.userNotification.deleteMany({where:{userId:{in:ids.users}}})
 await db.ticketMessage.deleteMany({where:{ticket:{orderId:{in:ids.orders}}}});await db.ticket.deleteMany({where:{orderId:{in:ids.orders}}});await db.orderEvent.deleteMany({where:{orderId:{in:ids.orders}}});await db.order.deleteMany({where:{id:{in:ids.orders}}});await db.product.deleteMany({where:{id:{in:ids.products}}});await db.auditLog.deleteMany({where:{actorUserId:{in:ids.users}}});await db.contentRevision.deleteMany({where:{actorId:{in:ids.users}}});await db.user.deleteMany({where:{id:{in:ids.users}}});await db.role.deleteMany({where:{id:{in:ids.roles}}})
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{try{await cleanup()}catch(e){console.error('fixture cleanup',e.message);process.exitCode=1}finally{await db.$disconnect()}})
