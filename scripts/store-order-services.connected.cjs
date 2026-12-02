const assert = require('node:assert/strict'), { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client'), { NextRequest } = require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname,/test|check/i)
if(process.getuid) assert.notEqual(process.getuid(),0)
const db = new PrismaClient(), stamp=`ops-services-${randomUUID()}`, ids={users:[],roles:[],orders:[],products:[]}
const load=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db},'next-auth/jwt':{getToken:async({req})=>({uid:req.headers.get('x-fixture-user'),authAt:Date.now()})}})
const admin=load('src/app/api/admin/store/orders/[id]/services/route.ts'),buyerRoute=load('src/app/api/store/orders/[id]/services/route.ts'),bulk=load('src/app/api/admin/store/expert-bulk/route.ts')
const {markInvoicePaid,createInvoiceForOrder}=load('src/modules/billing/server/billing.ts')
const {assertOrderChargesSettled}=load('src/modules/store/server/order-services.ts')
const {transitionOrder}=load('src/modules/store/server/orders.ts')
const {enqueueOrderFulfillment}=load('src/modules/fulfillment/server/jobs.ts')
const req=(actor,body,origin='http://localhost')=>new NextRequest('http://localhost/api/store/orders/1/services',{method:body?'POST':'GET',headers:{'x-fixture-user':String(actor.id),'content-type':'application/json',...(origin&&{origin})},...(body?{body:JSON.stringify(body)}:{})})
async function call(route,actor,id,body,origin){const r=await route[body?'POST':'GET'](req(actor,body,origin),{params:Promise.resolve({id:String(id)})});return {status:r.status,data:await r.json()}}
async function user(name,permissions){const role=permissions?await db.role.create({data:{name:`${stamp}-${name}`,permissions}}):null;if(role)ids.roles.push(role.id);const r=await db.user.create({data:{email:`${stamp}-${name}@example.invalid`,name,passwordHash:'fixture-only',role:role?'ADMIN':'CUSTOMER',roleId:role?.id,totpEnabledAt:role?new Date():null}});ids.users.push(r.id);return r}
async function order(buyer,expert,status='PENDING'){const r=await db.order.create({data:{userId:buyer.id,assigneeId:expert.id,productId:ids.products[0],status:'PAID',totalMinor:3000n,totalAmount:3000,currency:'IRT',productDelivery:{create:{status,...(status==='DELIVERED'?{deliveredAt:new Date()}: {})}}}});ids.orders.push(r.id);return r}
async function main(){
 const [buyer,outsider,expert,colleague,support]=await Promise.all([user('buyer'),user('outsider'),user('expert','store.orders.handle'),user('colleague','store.orders.handle'),user('support','tickets.handle')])
 const product=await db.product.create({data:{slug:stamp,name:'خدمت مجازی',kind:'VIRTUAL',price:3000,priceMinor:3000n}});ids.products.push(product.id)
 const row=await order(buyer,expert)
 const invoice=await createInvoiceForOrder({orderId:row.id,userId:buyer.id,subtotal:'3000',currency:'IRT',status:'PAID'})
 const original=await db.invoice.findUniqueOrThrow({where:{id:invoice.id}})
 const offer={action:'offer',title:'خدمت اضافه',description:'افزودن یک ماه به سفارش',amount:'700',expiresAt:new Date(Date.now()+3600000).toISOString()}
 assert.equal((await call(admin,colleague,row.id,offer)).status,403)
 assert.equal((await call(admin,support,row.id,offer)).status,403)
 assert.equal((await call(admin,expert,row.id,offer,'')).status,403)
 assert.equal((await call(admin,expert,row.id,{...offer,amount:'1.2'})).status,400)
 let result=await call(admin,expert,row.id,offer);assert.equal(result.status,200);const charge=result.data.charges[0]
 await assert.rejects(db.$transaction(tx=>assertOrderChargesSettled(tx,row.id)),/فاکتور/)
 assert.equal((await call(buyerRoute,outsider,row.id)).status,404)
 assert.equal((await call(buyerRoute,outsider,row.id,{action:'accept',chargeId:charge.id,version:charge.version})).status,404)
 const decisions=await Promise.all([call(buyerRoute,buyer,row.id,{action:'accept',chargeId:charge.id,version:charge.version}),call(buyerRoute,buyer,row.id,{action:'reject',chargeId:charge.id,version:charge.version})]);assert.deepEqual(decisions.map(r=>r.status).sort(),[200,409])
 let accepted=await db.orderServiceCharge.findUniqueOrThrow({where:{id:charge.id},include:{childOrder:{include:{invoice:true}}}})
 if(accepted.status!=='ACCEPTED'){
  const fresh=(await call(admin,expert,row.id,offer)).data.charges.at(-1)
  assert.equal((await call(buyerRoute,buyer,row.id,{action:'accept',chargeId:fresh.id,version:fresh.version})).status,200)
  accepted=await db.orderServiceCharge.findUniqueOrThrow({where:{id:fresh.id},include:{childOrder:{include:{invoice:true}}}})
 }
 if(accepted.status==='ACCEPTED'){
  ids.orders.push(accepted.childOrderId);assert.notEqual(accepted.childOrder.invoice.id,invoice.id)
  await assert.rejects(db.$transaction(tx=>assertOrderChargesSettled(tx,row.id)),/فاکتور/)
  const paid=await db.$transaction(tx=>markInvoicePaid({invoiceId:accepted.childOrder.invoice.id,amount:'700',provider:'FIXTURE',providerTxnId:stamp},tx));assert.equal(paid.ok,true)
  const paidAgain=await db.$transaction(tx=>markInvoicePaid({invoiceId:accepted.childOrder.invoice.id,amount:'700',provider:'FIXTURE',providerTxnId:stamp},tx));assert.equal(paidAgain.alreadyPaid,true)
  await db.$transaction(tx=>assertOrderChargesSettled(tx,row.id));assert.equal(await enqueueOrderFulfillment({orderId:accepted.childOrderId}),null)
 }
 assert.deepEqual(await db.invoice.findUniqueOrThrow({where:{id:invoice.id}}),original)
 assert.equal((await db.order.findUniqueOrThrow({where:{id:row.id}})).totalMinor,3000n)
 await assert.rejects(db.$executeRaw`UPDATE "OrderServiceCharge" SET "amountMinor"=1 WHERE id=${charge.id}`,/immutable/)
 const rejected=await call(admin,expert,row.id,offer);const c=rejected.data.charges.at(-1)
 assert.equal((await call(buyerRoute,buyer,row.id,{action:'reject',chargeId:c.id,version:c.version})).status,200)
 assert.equal((await call(buyerRoute,buyer,row.id,{action:'accept',chargeId:c.id,version:c.version})).status,409)
 const delivered=await order(buyer,expert,'DELIVERED')
 await db.storeExpertWork.create({data:{orderId:delivered.id,status:'COMPLETED',warrantyDays:7,warrantyTerms:'جایگزینی کد نامعتبر'}})
 const {encryptDigitalDelivery}=load('src/modules/catalog/server/digital-delivery.ts')
 const old=await db.productDigitalCode.create({data:{productId:product.id,secret:encryptDigitalDelivery('fixture-old-code'),fingerprint:randomUUID(),orderId:delivered.id,deliveredAt:new Date()}})
 await db.productDigitalCode.create({data:{productId:product.id,secret:encryptDigitalDelivery('fixture-next-code'),fingerprint:randomUUID()}})
 const open={action:'open-case',requestKey:randomUUID(),issueType:'CODE_INVALID',description:'کد قبلاً استفاده شده است',codeId:old.id}
 result=await call(buyerRoute,buyer,delivered.id,open);assert.equal(result.status,200);const serviceCase=result.data.cases[0]
 assert.equal((await call(buyerRoute,buyer,delivered.id,open)).data.cases.length,1)
 assert.equal((await call(admin,colleague,delivered.id,{action:'replace-code',caseId:serviceCase.id,version:serviceCase.version})).status,403)
 result=await call(admin,expert,delivered.id,{action:'replace-code',caseId:serviceCase.id,version:serviceCase.version});assert.equal(result.status,200);assert.equal(result.data.cases[0].status,'RESOLVED')
 assert.equal((await call(admin,expert,delivered.id,{action:'replace-code',caseId:serviceCase.id,version:serviceCase.version})).status,200)
 assert.ok((await db.productDigitalCode.findUniqueOrThrow({where:{id:old.id}})).returnedAt)
 assert.equal((await db.productDelivery.findUniqueOrThrow({where:{orderId:delivered.id}})).status,'DELIVERED')
 const off=await order(buyer,expert,'DELIVERED');assert.equal((await call(buyerRoute,buyer,off.id,{...open,requestKey:randomUUID(),codeId:null})).status,409)
 const held=await order(buyer,expert),other=await order(buyer,colleague)
 const selected={orderIds:[held.id,other.id],message:'سفارش‌های شما در حال بررسی هستند.'}
 const preview=await call(bulk,expert,0,{action:'preview',...selected});assert.equal(preview.status,200);assert.equal(preview.data.orders.filter(r=>r.eligible).length,1)
 const send={action:'send',...selected,token:preview.data.token,requestKey:randomUUID()}
 result=await call(bulk,expert,0,send);assert.deepEqual(result.data.results.map(r=>r.ok),[true,false]);assert.equal((await call(bulk,expert,0,send)).data.results[0].ok,true)
 assert.equal(await db.orderEvent.count({where:{orderId:held.id,status:'BULK_MESSAGE_SENT'}}),1)
 assert.equal((await call(bulk,expert,0,{...send,message:'متن دیگری'})).status,409)
 const stale=await call(bulk,expert,0,{action:'preview',orderIds:[held.id],message:selected.message});await db.order.updateMany({where:{id:held.id,assigneeId:expert.id},data:{assigneeId:colleague.id}})
 result=await call(bulk,expert,0,{...send,orderIds:[held.id],token:stale.data.token,requestKey:randomUUID()});assert.equal(result.data.results[0].ok,false)
 const forbidden=await call(bulk,expert,0,{action:'preview',orderIds:[row.id],message:'password: fixture'});assert.equal(forbidden.status,400)
 console.log('store-order-services: passed separate invoice/decision races, source auth/Origin, immutable finance, warranty replacement/retry and bulk preview/partial/stale/idempotency')
}
async function cleanup(){
 const charges=await db.orderServiceCharge.findMany({where:{orderId:{in:ids.orders}},select:{childOrderId:true}});ids.orders.push(...charges.flatMap(r=>r.childOrderId?[r.childOrderId]:[]))
 const notices=await db.userNotification.findMany({where:{userId:{in:ids.users}},select:{id:true}})
 await db.backgroundJob.deleteMany({where:{dedupeKey:{in:notices.flatMap(r=>['sms','email','push'].map(ch=>`notification:${r.id}:${ch}`))}}});await db.userNotification.deleteMany({where:{userId:{in:ids.users}}})
 await db.orderServiceCase.deleteMany({where:{orderId:{in:ids.orders}}});await db.orderServiceCharge.deleteMany({where:{orderId:{in:ids.orders}}})
 await db.ticketMessage.deleteMany({where:{ticket:{orderId:{in:ids.orders}}}});await db.ticket.deleteMany({where:{orderId:{in:ids.orders}}})
 await db.payment.deleteMany({where:{orderId:{in:ids.orders}}});await db.invoice.deleteMany({where:{orderId:{in:ids.orders}}});await db.orderEvent.deleteMany({where:{orderId:{in:ids.orders}}});await db.productDigitalCode.deleteMany({where:{productId:{in:ids.products}}})
 await db.order.deleteMany({where:{id:{in:ids.orders}}});await db.product.deleteMany({where:{id:{in:ids.products}}});await db.auditLog.deleteMany({where:{actorUserId:{in:ids.users}}});await db.user.deleteMany({where:{id:{in:ids.users}}});await db.role.deleteMany({where:{id:{in:ids.roles}}})
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{try{await cleanup()}catch(e){console.error('fixture cleanup',e.message);process.exitCode=1}finally{await db.$disconnect()}})
