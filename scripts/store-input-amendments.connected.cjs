const assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname,/mobocom_pay_test_/);assert.notEqual(process.getuid?.(),0);process.env.STORE_DELIVERY_KEY||='a'.repeat(64)
const db=new PrismaClient(),stamp='input-amendment-'+randomUUID(),ids={users:[],roles:[],orders:[],products:[]},keep=process.argv.includes('--keep')
const load=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db},'next-auth/jwt':{getToken:async({req})=>({uid:req.headers.get('x-fixture-user'),authAt:Date.now()})}})
const owner=load('src/modules/store/server/input-amendments.ts'),api=load('src/modules/store/server/http/input-amendments.ts'),{sealAnswers,openAnswers}=load('src/modules/store/server/order-inputs.ts'),work=load('src/modules/store/server/expert-operations.ts'),orders=load('src/modules/store/server/orders.ts')
const base='http://localhost',req=(user,body,origin=true,path='/api/store/orders')=>new NextRequest(base+path,{method:body?'POST':'GET',headers:{'x-fixture-user':String(user.id),...(origin?{Origin:base}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
const context=row=>({params:Promise.resolve({id:String(row.id)})})
async function user(name,permissions){const role=permissions?await db.role.create({data:{name:stamp+name,permissions}}):null;if(role)ids.roles.push(role.id);const row=await db.user.create({data:{email:`${stamp}-${name}@example.invalid`,name,profileData:JSON.stringify({firstName:'آزمایش',lastName:name}),passwordHash:'!',role:permissions||name==='manager'?'ADMIN':'CUSTOMER',roleId:role?.id,totpEnabledAt:permissions||name==='manager'?new Date():null,smsAlerts:false,emailAlerts:false,pushAlerts:false}});ids.users.push(row.id);return row}
const answers=[{key:'email',label:'ایمیل مقصد',kind:'email',value:'original@example.invalid'},{key:'region',label:'منطقه',kind:'text',value:'US'},{key:'password',label:'رمز',kind:'secret',value:'synthetic-unchanged-secret'}]
async function order(buyer,worker,product){const row=await db.order.create({data:{userId:buyer.id,assigneeId:worker.id,productId:product.id,status:'PAID',totalAmount:2500,totalMinor:2500n,currency:'IRT',invoice:{create:{userId:buyer.id,number:stamp+randomUUID(),status:'PAID',total:2500,totalMinor:2500n,currency:'IRT',paidAt:new Date()}},productDelivery:{create:{}},lines:{create:{line:0,productId:product.id,name:product.name,kind:'VIRTUAL',deliveryMode:'MANUAL',inputs:sealAnswers(answers),quantity:1,unitPriceMinor:2500n,listPriceMinor:2500n,totalMinor:2500n,currency:'IRT'}}},include:{lines:true,productDelivery:true}});ids.orders.push(row.id);return row}
const proposal=(row,overrides={})=>({action:'REQUEST',lineId:row.lines[0].id,inputVersion:1,requestKey:randomUUID(),reason:'TYPO',changes:{email:'corrected@example.invalid'},...overrides})
const decision=(item,action='ACCEPT')=>({id:item.id,version:1,action})
async function main(){
 const buyer=await user('buyer'),foreign=await user('foreign'),worker=await user('worker','store.orders.handle'),colleague=await user('colleague','store.orders.handle'),manager=await user('manager')
 const product=await db.product.create({data:{name:'اصلاح خدمت آزمایشی',slug:stamp,kind:'VIRTUAL',digitalMode:'MANUAL',price:2500,priceMinor:2500n,currency:'IRT',stock:-1,active:true,approval:'APPROVED'}});ids.products.push(product.id)
 const row=await order(buyer,worker,product),payload=proposal(row),line=row.lines[0]
 assert.equal((await api.POST_buyer(req(buyer,payload,false),context(row))).status,403)
 assert.equal((await api.POST_buyer(req(foreign,payload),context(row))).status,404)
 for(const changes of [{password:'changed'},{foreignAmount:'10'},{unknown:'x'}])assert.equal((await api.POST_buyer(req(buyer,proposal(row,{changes})),context(row))).status,400)
 const before={line:await db.orderLine.findUnique({where:{id:line.id}}),invoice:await db.invoice.findFirst({where:{orderId:row.id}}),order:await db.order.findUnique({where:{id:row.id}})}
 const created=await api.POST_buyer(req(buyer,payload),context(row));assert.equal(created.status,200,await created.clone().text());const item=await created.json()
 assert.deepEqual(await db.orderLine.findUnique({where:{id:line.id}}),before.line,'request never applies input before expert approval')
 assert.equal((await owner.requestInputAmendment(buyer.id,row.id,payload)).id,item.id)
 await assert.rejects(owner.requestInputAmendment(buyer.id,row.id,{...payload,changes:{email:'different@example.invalid'}}),error=>error.status===409)
 const buyerView=await api.GET_buyer(req(buyer),context(row));assert.equal(buyerView.status,200);assert.match(buyerView.headers.get('cache-control'),/no-store/);assert(!(await buyerView.text()).includes('synthetic-unchanged-secret'))
 assert.equal((await api.GET_staff(req(colleague),context(row))).status,403)
 const start={req:req(worker),actor:worker,orderId:row.id,actorId:worker.id,scope:{actorId:worker.id,manager:false}}
 await assert.rejects(work.initializeExpertWork(start),error=>error.code==='INPUT_AMENDMENT_PENDING')
 await assert.rejects(orders.transitionOrder({orderId:row.id,to:'PROCESSING',actorId:worker.id,scope:start.scope}),error=>error.code==='INPUT_AMENDMENT_PENDING')
 const legacy=load('src/modules/catalog/server/http/admin/product-deliveries/route.ts')
 assert.equal((await legacy.PATCH(new NextRequest(base+'/api/admin/product-deliveries',{method:'PATCH',headers:{Origin:base,'Content-Type':'application/json','x-fixture-user':String(manager.id)},body:JSON.stringify({id:row.productDelivery.id,status:'PROCESSING'})}))).status,409)
 const complete=load('src/modules/store/server/line-delivery.ts').completeOrderLine
 await assert.rejects(complete(req(worker),worker,row.id,line.id,{version:0,requestKey:randomUUID(),details:{note:'Fixture completion'}}),error=>error.code==='INPUT_AMENDMENT_PENDING')
 assert.equal((await api.POST_staff(req(colleague,decision(item)),context(row))).status,403)
 const raced=await Promise.allSettled([owner.decideInputAmendment(req(worker),{actor:worker},row.id,decision(item)),owner.decideInputAmendment(req(manager),{actor:manager},row.id,decision(item))])
 if(!raced.some(value=>value.status==='fulfilled')) console.log(raced.map(value=>value.status==='rejected'?{message:value.reason.message,status:value.reason.status,code:value.reason.code}:value.status))
 assert.equal(raced.filter(value=>value.status==='fulfilled').length,1);assert.equal(raced.find(value=>value.status==='rejected').reason.status,409)
 const accepted=await db.orderInputAmendment.findUniqueOrThrow({where:{id:item.id}}),after=await db.orderLine.findUniqueOrThrow({where:{id:line.id}})
 assert.equal(after.inputVersion,2);assert.equal(openAnswers(after.inputs).find(value=>value.key==='email').value,'corrected@example.invalid');assert.equal(openAnswers(after.inputs).find(value=>value.key==='password').value,'synthetic-unchanged-secret')
 assert.equal(accepted.originalInputs,before.line.inputs);assert(!accepted.proposedInputs.includes('corrected@example.invalid'));assert.equal(accepted.status,'ACCEPTED')
 const deciding=accepted.decidedBy===worker.id?worker:manager;await owner.decideInputAmendment(req(deciding),{actor:deciding},row.id,decision(item))
 await owner.requestInputAmendment(buyer.id,row.id,payload)
 assert.deepEqual(await db.invoice.findFirst({where:{orderId:row.id}}),before.invoice);const nowOrder=await db.order.findUniqueOrThrow({where:{id:row.id}});for(const key of ['status','totalMinor','currency'])assert.deepEqual(nowOrder[key],before.order[key]);assert.equal(await db.walletTx.count({where:{orderId:row.id}}),0)
 const messages=await db.ticketMessage.findMany({where:{ticket:{orderId:row.id}}});assert(!JSON.stringify(messages).includes('corrected@example.invalid'));assert(!JSON.stringify(messages).includes('synthetic-unchanged-secret'))
 const cancelOrder=await order(buyer,worker,product),cancelled=await owner.requestInputAmendment(buyer.id,cancelOrder.id,proposal(cancelOrder));await owner.decideInputAmendment(req(buyer),{userId:buyer.id},cancelOrder.id,decision(cancelled,'CANCEL'));assert.equal((await db.orderInputAmendment.findUniqueOrThrow({where:{id:cancelled.id}})).proposedInputs,'')
 const rejectOrder=await order(buyer,worker,product),rejected=await owner.requestInputAmendment(buyer.id,rejectOrder.id,proposal(rejectOrder));await owner.decideInputAmendment(req(worker),{actor:worker},rejectOrder.id,decision(rejected,'REJECT'));assert.equal((await db.orderInputAmendment.findUniqueOrThrow({where:{id:rejected.id}})).originalInputs,'')
 const expiryOrder=await order(buyer,worker,product),expired=await owner.requestInputAmendment(buyer.id,expiryOrder.id,proposal(expiryOrder));await db.orderInputAmendment.updateMany({where:{id:expired.id},data:{createdAt:new Date(Date.now()-2000),expiresAt:new Date(Date.now()-1000)}});await owner.expireInputAmendments();assert.equal((await db.orderInputAmendment.findUniqueOrThrow({where:{id:expired.id}})).status,'EXPIRED')
 const raceOrder=await order(buyer,worker,product),racePayload=proposal(raceOrder),raceStart={...start,orderId:raceOrder.id}
 const startRace=await Promise.allSettled([owner.requestInputAmendment(buyer.id,raceOrder.id,racePayload),work.initializeExpertWork(raceStart)])
 assert.equal(startRace.filter(value=>value.status==='fulfilled').length,1,'request and actual start serialize on canonical Order')
 const oldStartedOrder=await order(buyer,worker,product)
 await db.auditLog.create({data:{actorUserId:manager.id,actorEmail:manager.email,action:'product_delivery.update',targetType:'ProductDelivery',targetId:String(oldStartedOrder.productDelivery.id),metadata:JSON.stringify({status:'PROCESSING',orderId:oldStartedOrder.id})}})
 await db.$executeRawUnsafe(fs.readFileSync('prisma/migrations/20270430120000_store_amendment_start_history/migration.sql','utf8'))
 assert((await db.order.findUniqueOrThrow({where:{id:oldStartedOrder.id}})).storeWorkStartedAt,'legacy PROCESSING audit survives current PENDING state during upgrade')
 await assert.rejects(owner.requestInputAmendment(buyer.id,oldStartedOrder.id,proposal(oldStartedOrder)),error=>error.code==='INPUT_AMENDMENT_CLOSED')
 const requestEraseOrder=await order(buyer,worker,product)
 await Promise.allSettled([owner.requestInputAmendment(buyer.id,requestEraseOrder.id,proposal(requestEraseOrder)),orders.eraseOrderInputs({orderId:requestEraseOrder.id,actorId:manager.id})])
 assert.equal((await db.orderLine.findUniqueOrThrow({where:{id:requestEraseOrder.lines[0].id}})).inputs,'');assert((await db.orderInputAmendment.findMany({where:{orderId:requestEraseOrder.id}})).every(item=>item.originalInputs===''&&item.proposedInputs===''),'request never recreates erased history')
 const legacyRaceOrder=await order(buyer,worker,product)
 const legacyRace=await Promise.allSettled([owner.requestInputAmendment(buyer.id,legacyRaceOrder.id,proposal(legacyRaceOrder)),legacy.PATCH(new NextRequest(base+'/api/admin/product-deliveries',{method:'PATCH',headers:{Origin:base,'Content-Type':'application/json','x-fixture-user':String(manager.id)},body:JSON.stringify({id:legacyRaceOrder.productDelivery.id,status:'PROCESSING'})}))])
 const legacyState=await db.productDelivery.findUniqueOrThrow({where:{orderId:legacyRaceOrder.id}});assert(!(legacyState.status==='PROCESSING'&&await db.orderInputAmendment.count({where:{orderId:legacyRaceOrder.id,status:'REQUESTED'}})),'legacy processing cannot pass a concurrent proposal')
 const eraseOrder=await order(buyer,worker,product),eraseProposal=await owner.requestInputAmendment(buyer.id,eraseOrder.id,proposal(eraseOrder));await orders.eraseOrderInputs({orderId:eraseOrder.id,actorId:manager.id});await assert.rejects(owner.decideInputAmendment(req(worker),{actor:worker},eraseOrder.id,decision(eraseProposal)),error=>error.status===409);assert.equal((await db.orderLine.findUniqueOrThrow({where:{id:eraseOrder.lines[0].id}})).inputs,'')
 const eraseRaceOrder=await order(buyer,worker,product),eraseRaceProposal=await owner.requestInputAmendment(buyer.id,eraseRaceOrder.id,proposal(eraseRaceOrder));await Promise.allSettled([owner.decideInputAmendment(req(worker),{actor:worker},eraseRaceOrder.id,decision(eraseRaceProposal)),orders.eraseOrderInputs({orderId:eraseRaceOrder.id,actorId:manager.id})]);assert.equal((await db.orderLine.findUniqueOrThrow({where:{id:eraseRaceOrder.lines[0].id}})).inputs,'');assert.equal((await db.orderInputAmendment.findUniqueOrThrow({where:{id:eraseRaceProposal.id}})).proposedInputs,'')
 const erasedBuyer=await user('erased'),erasedOrder=await order(erasedBuyer,worker,product),erasedProposal=await owner.requestInputAmendment(erasedBuyer.id,erasedOrder.id,proposal(erasedOrder));await db.$transaction(tx=>load('src/modules/identity/server/erasure/financial.ts').eraseFinancialIdentity(tx,erasedBuyer.id));const erased=await db.orderInputAmendment.findUniqueOrThrow({where:{id:erasedProposal.id}});assert.equal(erased.proposedInputs,'');assert.equal(erased.originalInputs,'');assert(erased.erasedAt)
 const retentionOrder=await order(buyer,worker,product),retentionProposal=await owner.requestInputAmendment(buyer.id,retentionOrder.id,proposal(retentionOrder));await owner.decideInputAmendment(req(worker),{actor:worker},retentionOrder.id,decision(retentionProposal));await db.orderLine.updateMany({where:{id:retentionOrder.lines[0].id},data:{inputs:'',inputsErasedAt:new Date()}});await db.productDelivery.updateMany({where:{orderId:retentionOrder.id},data:{status:'CANCELLED',updatedAt:new Date(Date.now()-9*86400000)}});await orders.eraseFinishedOrderInputs(200);assert.equal((await db.orderInputAmendment.findUniqueOrThrow({where:{id:retentionProposal.id}})).originalInputs,'','finished-input retention cleans history even with blank effective input')
 await assertMixedRetention(buyer,worker,product)
 const twoLine=await order(buyer,worker,product),second=await db.orderLine.create({data:{orderId:twoLine.id,line:1,productId:product.id,name:'Second service',kind:'VIRTUAL',deliveryMode:'MANUAL',inputs:sealAnswers(answers),quantity:1,unitPriceMinor:0n,listPriceMinor:0n,totalMinor:0n,currency:'IRT'}})
 await complete(req(worker),worker,twoLine.id,twoLine.lines[0].id,{version:0,requestKey:randomUUID(),details:{note:'First line completed'}})
 await assert.rejects(owner.requestInputAmendment(buyer.id,twoLine.id,proposal(twoLine,{lineId:second.id})),error=>error.code==='INPUT_AMENDMENT_CLOSED')
 await db.productDelivery.updateMany({where:{orderId:twoLine.id},data:{status:'PENDING'}})
 await assert.rejects(owner.requestInputAmendment(buyer.id,twoLine.id,proposal(twoLine,{lineId:second.id})),error=>error.code==='INPUT_AMENDMENT_CLOSED')
 // Deliberately reconstruct an older inconsistent start marker to exercise the
 // helper's own gate rather than rely only on proposal eligibility.
 await db.order.updateMany({where:{id:twoLine.id},data:{storeWorkStartedAt:null}})
 const twoProposal=await owner.requestInputAmendment(buyer.id,twoLine.id,proposal(twoLine,{lineId:second.id}))
 await assert.rejects(load('src/modules/store/server/line-delivery.ts').correctOrderLine(req(worker),worker,twoLine.id,twoLine.lines[0].id,{version:1,requestKey:randomUUID(),reason:'CLARIFICATION',keepPreviousFiles:true,details:{note:'Correct first line'}}),error=>error.code==='INPUT_AMENDMENT_PENDING');assert.equal(await db.storeExpertWork.count({where:{orderId:twoLine.id}}),0)
 if(keep){const {encode}=require('next-auth/jwt'),cookie=async user=>[{name:'next-auth.session-token',url:'http://localhost:3128',value:await encode({secret:process.env.NEXTAUTH_SECRET,token:{uid:String(user.id),sub:String(user.id),role:user.role,email:user.email,authAt:Date.now()}})}];const browserOrder=await order(buyer,worker,product);fs.mkdirSync('var/professional',{recursive:true});fs.writeFileSync('var/professional/input-amendments.private.json',JSON.stringify({baseURL:'http://localhost:3128',orderId:browserOrder.id,lineId:browserOrder.lines[0].id,buyerCookies:await cookie(buyer),adminCookies:await cookie(manager)}),{mode:0o600})}
 console.log('PASS input amendments PostgreSQL: owner/Origin/nonsecret scope, frozen encrypted history, holder/CAS/replay, pending start/completion/legacy guards, unchanged finance, cancellation/rejection/expiry, actual start race and input erasure race')
}
async function cleanup(){if(keep)return;await db.ticketMessage.deleteMany({where:{ticket:{orderId:{in:ids.orders}}}});await db.ticket.deleteMany({where:{orderId:{in:ids.orders}}});await db.orderEvent.deleteMany({where:{orderId:{in:ids.orders}}});await db.invoice.deleteMany({where:{orderId:{in:ids.orders}}});await db.order.deleteMany({where:{id:{in:ids.orders}}});await db.product.deleteMany({where:{id:{in:ids.products}}});await db.auditLog.deleteMany({where:{actorUserId:{in:ids.users}}});await db.user.deleteMany({where:{id:{in:ids.users}}});await db.role.deleteMany({where:{id:{in:ids.roles}}})}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{await cleanup();await db.$disconnect()})
async function assertMixedRetention(buyer, worker, product) {
 const mixed = await order(buyer, worker, product)
 const [active] = mixed.lines
 const template = { orderId: mixed.id, name: 'retention fixture', quantity: 1, unitPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' }
 const parcel = await db.orderLine.create({ data: { ...template, line: 1, kind: 'PHYSICAL', deliveryMode: 'PHYSICAL', inputs: sealAnswers(answers) } })
 const completed = await db.orderLine.create({ data: { ...template, line: 2, kind: 'VIRTUAL', deliveryMode: 'MANUAL', inputs: sealAnswers(answers) } })
 const now = new Date(), old = new Date(now.getTime() - 9 * 86400_000)
 await db.orderLineDelivery.create({ data: { orderId: mixed.id, lineId: completed.id, deliveredAt: old, completionKey: randomUUID(), completionHash: 'synthetic-only' } })
 const savedHistory = await db.orderInputAmendment.create({ data: {
  orderId: mixed.id, lineId: active.id, baseInputVersion: 1, status: 'ACCEPTED', reason: 'OTHER',
  originalInputs: sealAnswers(answers), proposedInputs: sealAnswers(answers), requestKey: randomUUID(), requestHash: 'synthetic-only',
  createdAt: new Date(old.getTime() - 86400_000), decidedAt: old, expiresAt: now,
 } })
 for (const status of ['DELIVERED', 'RETURNED']) {
  await db.productDelivery.updateMany({ where: { orderId: mixed.id }, data: { status, updatedAt: old } })
  await orders.eraseFinishedOrderInputs(200, now)
  const rows = await db.orderLine.findMany({ where: { orderId: mixed.id }, orderBy: { line: 'asc' } })
  assert(rows[0].inputs && !rows[0].inputsErasedAt, 'parcel result cannot erase unfinished service inputs')
  assert.equal(rows[1].id, parcel.id)
  assert.equal(rows[1].inputs, '')
  assert.equal(rows[2].id, completed.id)
  assert.equal(rows[2].inputs, '')
  assert((await db.orderInputAmendment.findUniqueOrThrow({ where: { id: savedHistory.id } })).originalInputs)
 }
}
