// Actual PostgreSQL Pay/Wallet/Audit/queue. Only auth transport and outbound bot/provider boundaries are controlled.
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server')
if(!/^mobocom_pay_test_/.test(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').pathname.slice(1)))throw Error('Disposable Pay test database required')
process.env.PANEL_CREDENTIAL_KEY='12'.repeat(32)
process.env.NEXTAUTH_URL='https://mobocom.invalid'
process.env.MOBOCOM_PAY_BANK_PROVIDER='fixture'
process.env.MOBOCOM_PAY_BANK_SECRET='synthetic-fixture-secret-only-0123456789abcdef'
const prisma=new PrismaClient(),stamp='bot-'+randomUUID(),users=[],keys=['billing.mobocom-pay.v1','publicApiEnabled'],snapshots=new Map()
const state={enabled:true,globalDenied:false,maintenance:false,auditFault:false,mode:'ok',sends:0,section:'open',verificationKeys:[],statusQueries:[],statusMode:'delivered',onStatusQuery:null}
function wrap(client){return new Proxy(client,{get(target,name){if(name==='$transaction')return(work,options)=>target.$transaction(tx=>work(wrap(tx)),options);if(name==='auditLog')return new Proxy(target.auditLog,{get(model,method){if(method==='create')return args=>{if(state.auditFault&&args.data.action==='mobocom-pay.payment.verified')throw Error('late audit fault');return model.create(args)};return typeof model[method]==='function'?model[method].bind(model):model[method]}});return typeof target[name]==='function'?target[name].bind(target):target[name]}})}
const db=wrap(prisma),mocks={
 '@/platform/database/prisma':{db},react:{...require('react'),cache:fn=>fn},
 '@/extensions/server/modules':{isModuleEnabled:async()=>state.enabled},
 '@/modules/identity/server/access':{resolveCurrentUser: async (id, _at, tx = db) => { const u = await tx.user.findUnique({where:{id}}); return u?.status === 'ACTIVE' ? u : null },requireUser:async(req,tx=db)=>tx.user.findUnique({where:{id:Number(req.headers.get('x-fixture-user'))}}),requirePerm:async(req,_p,tx=db)=>tx.user.findUnique({where:{id:Number(req.headers.get('x-fixture-user'))}})},
 '@/modules/identity/server/authentication-restrictions':{globalAuthenticationDenied:async()=>state.globalDenied},
 // A non-fresh lookup represents a stale open cache; fresh reads see current authority.
 '@/modules/account/server/section-access':{userOpensSection:async(_section,_userId,fresh)=>{if(!fresh)return true;if(state.section==='unavailable')throw Error('section access unavailable');return state.section==='open'}},
 '@/modules/site/server/maintenance':{loadMaintenance:async()=>state.maintenance?{'mobocom-pay':{enabled:true}}:{}},
 '@/modules/billing/server/pay/bot/transport':{
  sendBotVerification:async(url,token,id,key)=>{state.sends++;state.verificationKeys.push(key);assert.equal(url,'https://merchant.invalid/api/payment');assert.equal(token,'independent-bot-payment-secret');assert.ok(id.startsWith('order-'));if(state.mode==='not-sent')throw new (load('src/modules/billing/domain/pay-outbound.ts').PayCallbackNotSentError)();if(state.mode==='timeout')throw Error('transport interrupted');return {status:200,body:state.mode==='unknown'?'{"unknown":true}':state.mode==='boolean'?'{"status":true}':'{"ok":true}'}},
  queryBotDeliveryStatus:async (url,token,orderId,deliveryId)=>{
   state.statusQueries.push({url,token,orderId,deliveryId})
   if(state.onStatusQuery)await state.onStatusQuery()
   if(state.statusMode==='timeout')throw Error('status transport interrupted')
   return {status:200,body:JSON.stringify({order_id:orderId,delivery_id:deliveryId,status:state.statusMode})}
  },
 },
}
const load=require('./connected-source-loader.cjs')(mocks),pay=load('src/modules/billing/server/pay.ts'),policy=load('src/modules/billing/domain/pay-policy.ts')
mocks['@/modules/identity/server/access'].requireAdmin=async(req,tx=db)=>{
 const user=await tx.user.findUnique({where:{id:Number(req.headers.get('x-fixture-user'))}})
 return user?.id===users[2]?.id ? {...user, role:'ADMIN', permissions:['mobocom-pay.manage']} : null
}
mocks['@/modules/identity/server/access'].currentAdminHasPermission=(actor,permission)=>actor.permissions.includes(permission)
let merchant,otherMerchant,terminal,bank,gateway,connection
const put=(key,value)=>db.setting.upsert({where:{key},create:{key,value},update:{value}})
const actor=u=>({id:u.id,email:u.email,req:new NextRequest('https://mobocom.invalid/api/pay',{headers:{origin:'https://mobocom.invalid','x-fixture-user':String(u.id)}})})
async function main(){
 for(const key of keys)snapshots.set(key,await db.setting.findUnique({where:{key}}))
 for(const label of['owner','other','admin'])users.push(await db.user.create({data:{email:stamp+label+'@example.invalid',passwordHash:'!'}}))
 const a=actor(users[0]),b=actor(users[1]),r=actor(users[2])
 bank=await db.bankAccount.create({data:{bankName:stamp,holderName:stamp,accountNumber:'123456789'}})
 gateway=await db.gateway.create({data:{name:stamp,provider:'CARD_TRANSFER',active:true,fiat:'IRR'}})
 await put(keys[0],JSON.stringify({...policy.defaults(),incomingEnabled:true,providerId:'fixture',bankAccountIds:[bank.id],minPaymentRial:'1'}));await put(keys[1],'true')
 merchant=await pay.enrollMerchant(r,{userId:users[0].id,note:'Synthetic Admin provision',name:stamp,website:'https://merchant.invalid'});await pay.changeMerchant(r,{id:merchant.id,status:'ACTIVE'})
 terminal=await pay.createTerminal(a,{name:stamp,returnUrl:'https://merchant.invalid/return'})
 const config={terminalId:terminal.id,version:0,callbackUrl:'https://merchant.invalid/api/payment',callbackToken:'independent-bot-payment-secret',ackPolicy:'JSON_OK',responseMode:'URL',active:true}
 await assert.rejects(pay.saveBotIntegration(b,config),e=>e.status===403)
 otherMerchant=await pay.enrollMerchant(r,{userId:users[1].id,note:'Synthetic Admin provision',name:stamp+'other',website:'https://merchant.invalid'});await pay.changeMerchant(r,{id:otherMerchant.id,status:'ACTIVE'})
 await assert.rejects(pay.saveBotIntegration(b,config),e=>e.status===404)
 assert.deepEqual(await pay.botIntegrations(b),[])
 await assert.rejects(pay.saveBotIntegration(a,{...config,ackPolicy:'UNCONFIGURED'}))
 await assert.rejects(pay.saveBotIntegration(a,{...config,callbackUrl:'https://foreign.invalid/api/payment'}))
 const hostedTerminal=await pay.createTerminal(a,{name:stamp+' hosted bot',channelType:'BOT',returnUrl:'https://merchant.invalid/return'});const hosted=await pay.saveBotIntegration(a,{...config,terminalId:hostedTerminal.id,callbackUrl:'https://external-bot-panel.invalid/api/payment',active:false});assert.equal(hosted.integration.callbackUrl,'https://external-bot-panel.invalid/api/payment','external bot panels are independent from the merchant website');
 const created=await pay.saveBotIntegration(a,config);connection=created.integration
 const token=created.token;assert.match(token,/^mcpbot_/)
 const stored=await db.payBotIntegration.findUniqueOrThrow({where:{id:connection.id}});assert.notEqual(stored.keyHash,token);assert.match(stored.callbackTokenCiphertext,/^encv1:/)
 assert.equal(JSON.stringify(await pay.botIntegrations(a)).includes('independent-bot-payment-secret'),false)
 const input={api_key:token,amount:10000,order_id:'order-one',user_id:123456789,type:'purchase',payment_count:3,membership_days:45,register:1735689600,balance:25000,username:'example',first_name:'علی',phone_number:'09120001111'}
 const create=data=>pay.createBotPayment(new NextRequest('https://mobocom.invalid/api/v1/pay/bot/'+connection.id),connection.id,data)
 for(const section of ['restricted','unavailable']){
  state.section=section
  const order_id='order-denied-'+section
  await assert.rejects(create({...input,order_id}),section==='restricted'?e=>e.status===403:/section access unavailable/)
  assert.equal(await db.payPayment.count({where:{merchantId:merchant.id,externalId:order_id}}),0,'denied authority creates no payment')
  assert.equal(state.sends,0)
 }
 state.section='open'
 const results=await Promise.all([create(input),create({...input,user_id:String(input.user_id)})]);assert.equal(results[0].url,results[1].url)
 const paymentId=new URL(results[0].url).pathname.split('/').pop()
 let payment=await db.payPayment.findUniqueOrThrow({where:{id:paymentId}}),delivery=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId}})
 assert.equal(payment.amountMinor,100000n);assert.equal(payment.status,'PENDING');assert.equal(delivery.status,'WAITING')
 assert.match(delivery.customerContactCiphertext, /^encv1:/)
 assert.equal((await pay.adminPayPaymentDetails(r,paymentId)).botCustomer,null)
 await db.user.update({where:{id:r.id},data:{role:'ADMIN',roleId:null}})
 assert.deepEqual((await pay.adminPayPaymentDetails(r,paymentId)).botCustomer,
  {telegramId:'123456789',username:'example',name:'علی',phone:'+989120001111'})
 assert.equal(await db.auditLog.count({where:{actorUserId:r.id,action:'mobocom-pay.payment.bot-customer.read',targetId:paymentId}}),1)
 assert.equal((await create({...input,username:'changed'})).url,results[0].url)
 assert.equal((await pay.adminPayPaymentDetails(r,paymentId)).botCustomer.username,'example')
 assert.equal(JSON.stringify(await pay.payPaymentById(a,paymentId)).includes('123456789'),false)
 const history = load('src/modules/billing/server/pay/admin-customer-history.ts').adminPayCustomerHistory
 const later = await create({...input,order_id:'order-later',type:'renewal'})
 const laterId = new URL(later.url).pathname.split('/').pop()
 await assert.rejects(history(a,laterId),error=>error.status===403)
 const prior = (await history(r,laterId)).items.find(item=>item.id===paymentId)
 assert.equal(prior?.telegramMatch,true)
 assert.equal(prior?.phoneMatch,false)
 await pay.deliverBotPayment({deliveryId:delivery.id});assert.equal(state.sends,0)
 await assert.rejects(create({...input,amount:10001}),e=>e.status===409)
 await assert.rejects(create({...input,user_id:987654321}),e=>e.status===409)
 await assert.rejects(create({...input,user_id:'987654321'}),e=>e.status===409)
 await assert.rejects(create({...input,amount:1.2}));await assert.rejects(create({...input,api_key:'bad'}))
 state.enabled=false;await assert.rejects(create(input));state.enabled=true
 state.globalDenied=true;await assert.rejects(create(input));state.globalDenied=false
 await assert.rejects(db.payBotDelivery.update({where:{id:delivery.id},data:{status:'QUEUED'}}),'database denies pre-payment delivery')
 async function settle(id,ref){
  await db.payPayment.update({where:{id},data:{payerVerifiedAt:new Date()}})
  await pay.reportPayReference(id,ref)
  const row=await db.payPayment.findUniqueOrThrow({where:{id}})
  return pay.acceptBankEvent({providerId:'fixture',externalId:stamp+ref,bankAccountId:bank.id,transferReference:ref,amountRial:row.totalMinor.toString(),occurredAt:new Date().toISOString(),targetPaymentId:id},stamp+ref)
 }
 state.auditFault=true;await assert.rejects(settle(paymentId,'BOTREF001'),/late audit fault/);state.auditFault=false
 assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:paymentId}})).status,'PENDING')
 assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{paymentId}})).status,'WAITING')
 assert.equal(await db.backgroundJob.count({where:{kind:'pay.bot-delivery',payload:{contains:delivery.id}}}),0)
 await settle(paymentId,'BOTREF001');delivery=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId}})
 assert.equal(delivery.status,'QUEUED');assert.equal(await db.walletTx.count({where:{userId:a.id,type:'PAY_CREDIT'}}),1)
 assert.ok((await pay.adminPayPayments(r,new URLSearchParams({status:'BOT_UNDELIVERED'}))).items.some(item=>item.id===paymentId))
 assert.equal(await db.backgroundJob.count({where:{kind:'pay.bot-delivery',payload:{contains:delivery.id}}}),1)
 state.section='unavailable';await assert.rejects(pay.deliverBotPayment({deliveryId:delivery.id}),/section access unavailable/);assert.equal(state.sends,0)
 assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}})).status,'QUEUED')
 state.section='restricted';await pay.deliverBotPayment({deliveryId:delivery.id});assert.equal(state.sends,0)
 delivery=await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}});assert.equal(delivery.status,'BLOCKED')
 state.section='open';await pay.recoverBotDelivery(a,{id:delivery.id,version:delivery.version,action:'retry',confirmed:true})
 for(const flag of ['enabled','maintenance']){
  state[flag]=flag==='maintenance';await pay.deliverBotPayment({deliveryId:delivery.id});assert.equal(state.sends,0)
  delivery=await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}});assert.equal(delivery.status,'BLOCKED')
  state[flag]=flag==='enabled';await pay.recoverBotDelivery(a,{id:delivery.id,version:delivery.version,action:'retry',confirmed:true})
 }
 state.mode='unknown';await Promise.all([pay.deliverBotPayment({deliveryId:delivery.id}),pay.deliverBotPayment({deliveryId:delivery.id})]);assert.equal(state.sends,1)
 delivery=await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}});assert.equal(delivery.status,'UNKNOWN')
 await require('./pay-payment-timeline.scenarios.cjs').assertBotTimeline({ db, pay, actor: r, paymentId, deliveryRow: delivery })
 assert.equal((await pay.payOperationalHealth()).botAttention, 1)
 const actionable=(await pay.payActionAlerts(r))
 assert.equal(actionable.totals.BOT_UNKNOWN,1)
 assert.ok(actionable.items.some(item=>item.id===paymentId&&item.kind==='BOT_UNKNOWN'))
 assert.doesNotMatch(JSON.stringify(actionable),/merchant.invalid\/api|independent-bot-payment-secret/)
 const adminPayments = await pay.adminPayPayments(r, new URLSearchParams({ q: paymentId, status: 'BOT_ATTENTION' }))
 assert.equal(adminPayments.total, 1)
 assert.equal(adminPayments.items[0].status, 'PAID')
 assert.equal(adminPayments.items[0].botResult.status, 'UNKNOWN')
 assert.equal(adminPayments.items[0].botResult.attempts, 1)
 assert.ok(!JSON.stringify(adminPayments.items[0].botResult).includes('merchant.invalid'))
 assert.equal((await pay.payPaymentById(a, paymentId)).botResult, undefined)
 const review=load('src/modules/ai/server/management-review.ts')
 const desk=load('src/modules/ai/server/management-actions.ts')
 await review.reviewNow(r.req)
 let report=(await review.reviewHistory(r.req)).reviews[0]
 const ref={id:report.id,signalId:'pay.delivery'}
 await review.decideReview(r.req,{...ref,version:report.version,decision:'APPROVED'})
 report=(await review.reviewHistory(r.req)).reviews[0]
 const targets=await desk.listDeskTargets(r.req,{...ref,version:report.version})
 const candidate=targets.targets.find(item=>item.id===delivery.id)
 assert(candidate.facts.some(fact=>fact.includes('آخرین تلاش')))
 assert(!JSON.stringify(targets).includes('independent-bot-payment-secret'))
 const assessment={...ref,version:report.version,targetId:candidate.id,stamp:candidate.stamp,command:'PAY_ASSESSMENT',assessment:'CONFIRMED',text:'تأیید در پنل مالک بررسی شد'}
 await assert.rejects(desk.prepareDeskAction(r.req,assessment),error=>error.status===422)
 await desk.prepareDeskAction(r.req,{...assessment,externallyChecked:true})
 report=(await review.reviewHistory(r.req)).reviews[0]
 await desk.executeDeskAction(r.req,{...ref,version:report.version,confirmed:true})
 const saved=(await review.reviewHistory(r.req)).reviews[0].findings.find(item=>item.id==='pay.delivery')
 assert.equal(saved.action.result.id,delivery.id)
 assert.equal(saved.action.assessment,'CONFIRMED')
 assert.equal(saved.status,'DONE')
 assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}})).status,'UNKNOWN')
 assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:paymentId}})).status,'PAID')
 assert.equal(await db.walletTx.count({where:{userId:a.id,type:'PAY_CREDIT'}}),1)
 assert.equal(state.sends,1,'recording desk evidence leaves delivery in merchant recovery')
 await pay.deliverBotPayment({deliveryId:delivery.id});assert.equal(state.sends,1,'unknown outcome never retries automatically')
 await assert.rejects(pay.recoverBotDelivery(b,{id:delivery.id,version:delivery.version,action:'retry',confirmed:true}),e=>e.status===404)
 assert.deepEqual(await pay.botDeliveries(b),[])
 await assert.rejects(pay.recoverBotDelivery(a,{id:delivery.id,version:delivery.version,action:'retry',confirmed:false}))
 await pay.recoverBotDelivery(a,{id:delivery.id,version:delivery.version,action:'retry',confirmed:true})
 await assert.rejects(pay.recoverBotDelivery(a,{id:delivery.id,version:delivery.version,action:'retry',confirmed:true}),e=>e.status===409)
 state.mode='ok';await pay.deliverBotPayment({deliveryId:delivery.id});assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}})).status,'SENT');assert.equal(state.sends,2)
 assert.equal((await pay.payOperationalHealth()).botAttention, 0)
 await pay.deliverBotPayment({deliveryId:delivery.id});assert.equal(state.sends,2)
 const second=await create({...input,order_id:'order-two'}),secondId=new URL(second.url).pathname.split('/').pop()
 await settle(secondId,'BOTREF002');let next=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:secondId}})
 const rotated=await pay.saveBotIntegration(a,{...config,version:connection.version,rotateKey:true,responseMode:'LINKS',callbackToken:''});connection=rotated.integration
 await assert.rejects(create(input),e=>e.status===401)
 const list=await create({...input,api_key:rotated.token,order_id:'order-three',user_id:String(input.user_id)});assert.equal(list.links.length,1)
 assert.equal(list.links[0].text,'پرداخت امن با موبوکام');assert.equal(new URL(list.links[0].url).origin,'https://mobocom.invalid')
 const thirdId=new URL(list.links[0].url).pathname.split('/').pop()
 const now=Date.now;Date.now=()=>now()+3600000
 try{assert.equal((await pay.botDeliveries(a)).find(row=>row.paymentId===thirdId).paymentStatus,'EXPIRED')}finally{Date.now=now}
 await pay.deliverBotPayment({deliveryId:next.id});next=await db.payBotDelivery.findUniqueOrThrow({where:{id:next.id}});assert.equal(next.status,'BLOCKED')
 await pay.recoverBotDelivery(a,{id:next.id,version:next.version,action:'retry',confirmed:true});await pay.deliverBotPayment({deliveryId:next.id});assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:next.id}})).status,'SENT')
 const fourth=await create({...input,api_key:rotated.token,order_id:'order-four'}),fourthId=new URL(fourth.links[0].url).pathname.split('/').pop();await settle(fourthId,'BOTREF004')
 let interrupted=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:fourthId}})
 await db.payBotDelivery.update({where:{id:interrupted.id},data:{status:'SENDING',attemptToken:randomUUID(),lastAttemptAt:new Date(Date.now()-130000)}})
 const sends=state.sends;await pay.deliverBotPayment({deliveryId:interrupted.id});assert.equal(state.sends,sends);interrupted=await db.payBotDelivery.findUniqueOrThrow({where:{id:interrupted.id}});assert.equal(interrupted.status,'UNKNOWN')
 await pay.recoverBotDelivery(a,{id:interrupted.id,version:interrupted.version,action:'confirm',confirmed:true});assert.equal(state.sends,sends)
 assert.equal(await db.walletTx.count({where:{userId:a.id,type:'PAY_CREDIT'}}),3,'delivery retries never repeat Wallet credit')
 const boolean=await pay.saveBotIntegration(a,{...config,version:connection.version,ackPolicy:'JSON_STATUS_TRUE',responseMode:'URL',callbackToken:''});connection=boolean.integration
 const fifth=await create({...input,api_key:rotated.token,order_id:'order-five'}),fifthId=new URL(fifth.url).pathname.split('/').pop();await settle(fifthId,'BOTREF005');const pending=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:fifthId}});assert.equal(pending.ackPolicy,'JSON_STATUS_TRUE')
 state.mode='not-sent';const before=state.sends;await pay.deliverBotPayment({deliveryId:pending.id});let queued=await db.payBotDelivery.findUniqueOrThrow({where:{id:pending.id}});assert.equal(queued.status,'QUEUED');assert.equal(queued.lastCode,'NOT_SENT_RETRY');assert.equal(queued.attempts,1);await pay.deliverBotPayment({deliveryId:pending.id});assert.equal(state.sends,before+1,'early reconcile cannot bypass safe retry delay')
 const clock=Date.now;let virtual=clock();Date.now=()=>virtual
 try{for(let attempt=2;attempt<=5;attempt++){virtual+=1000000;await pay.deliverBotPayment({deliveryId:pending.id})}}finally{Date.now=clock}
 queued=await db.payBotDelivery.findUniqueOrThrow({where:{id:pending.id}});assert.equal(queued.status,'BLOCKED');assert.equal(queued.lastCode,'NOT_SENT_RETRY_EXHAUSTED');assert.equal(queued.attempts,5)
 await pay.recoverBotDelivery(a,{id:pending.id,version:queued.version,action:'retry',confirmed:true});state.mode='boolean';await pay.deliverBotPayment({deliveryId:pending.id});assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:pending.id}})).status,'SENT');assert.equal(await db.walletTx.count({where:{userId:a.id,type:'PAY_CREDIT'}}),4,'all transport retries leave exactly one credit per payment')
 assert.ok(state.verificationKeys.every(key=>key===undefined),'existing integrations retain the legacy callback')
 await assert.rejects(pay.saveBotIntegration(a,{...config,version:connection.version,statusRecovery:'true'}),error=>error.status===422)
 const optedIn=await pay.saveBotIntegration(a,{...config,version:connection.version,statusRecovery:true,callbackToken:''})
 connection=optedIn.integration
 assert.equal(connection.statusRecovery,true)
 assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:pending.id}})).statusRecovery,false,'existing delivery is not opted in retroactively')

 async function lostAcknowledgement(orderId,ref) {
  const payment=await create({...input,api_key:rotated.token,order_id:orderId})
  const id=new URL(payment.url).pathname.split('/').pop()
  await settle(id,ref)
  let delivery=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:id}})
  assert.equal(delivery.statusRecovery,true)
  state.mode='timeout'
  await pay.deliverBotPayment({deliveryId:delivery.id})
  delivery=await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}})
  assert.equal(delivery.status,'UNKNOWN')
  assert.equal(state.verificationKeys.at(-1),delivery.id)
  const job=await db.backgroundJob.findUniqueOrThrow({where:{dedupeKey:'pay-bot-status:'+delivery.id+':'+delivery.version}})
  assert.equal(job.kind,'pay.bot-delivery')
  assert.equal(job.status,'QUEUED')
  const payload=JSON.parse(job.payload)
  assert.deepEqual(payload,{deliveryId:delivery.id,statusVersion:delivery.version})
  return {delivery,payload,id}
 }
 const lost=await lostAcknowledgement('order-lost-ack','BOTREF006')
 const sendsBeforeCheck=state.sends
 const creditsBeforeCheck=await db.walletTx.count({where:{userId:a.id,type:'PAY_CREDIT'}})
 await assert.rejects(pay.recoverBotDelivery(b,{id:lost.delivery.id,version:lost.delivery.version,action:'status'}),error=>error.status===404)
 await assert.rejects(pay.recoverBotDelivery(a,{id:lost.delivery.id,version:lost.delivery.version,action:'retry',confirmed:true}),error=>error.status===409)
 assert.equal((await pay.botOperationDetail(a,lost.delivery.id)).operation.canCheckStatus,true)
 await Promise.all([pay.deliverBotPayment(lost.payload),pay.deliverBotPayment(lost.payload)])
 const delivered=await db.payBotDelivery.findUniqueOrThrow({where:{id:lost.delivery.id}})
 assert.equal(delivered.status,'SENT')
 assert.equal(delivered.lastCode,'STATUS_DELIVERY_CONFIRMED')
 assert.equal(delivered.attempts,1)
 assert.equal(await db.auditLog.count({where:{targetId:delivered.id,action:'mobocom-pay.bot.status-check-result'}}),1)
 assert.equal(state.sends,sendsBeforeCheck,'status recovery sends no second verification command')
 assert.equal(await db.walletTx.count({where:{userId:a.id,type:'PAY_CREDIT'}}),creditsBeforeCheck)
 const completedQueries=state.statusQueries.length
 assert.ok(completedQueries>=1&&completedQueries<=2)
 assert.ok(state.statusQueries.every(query=>query.url===config.callbackUrl&&query.token===config.callbackToken&&query.orderId==='order-lost-ack'&&query.deliveryId===delivered.id))
 await pay.deliverBotPayment(lost.payload)
 assert.equal(state.statusQueries.length,completedQueries,'completed status job version cannot be reused')

 const uncertain=await lostAcknowledgement('order-still-unknown','BOTREF007')
 const sendsBeforeUnknown=state.sends
 state.statusMode='unknown'
 await pay.deliverBotPayment(uncertain.payload)
 let unresolved=await db.payBotDelivery.findUniqueOrThrow({where:{id:uncertain.delivery.id}})
 assert.equal(unresolved.status,'UNKNOWN')
 assert.equal(unresolved.lastCode,'STATUS_UNCONFIRMED')
 await assert.rejects(pay.recoverBotDelivery(a,{id:unresolved.id,version:unresolved.version,action:'status'}),error=>error.status===429)
 const realClock=Date.now
 Date.now=()=>realClock()+16000
 try {
  await Promise.all([pay.recoverBotDelivery(a,{id:unresolved.id,version:unresolved.version,action:'status'}),pay.recoverBotDelivery(a,{id:unresolved.id,version:unresolved.version,action:'status'})])
 } finally { Date.now=realClock }
 const statusKey='pay-bot-status:'+unresolved.id+':'+unresolved.version
 assert.equal(await db.backgroundJob.count({where:{dedupeKey:statusKey}}),1)
 assert.equal(await db.auditLog.count({where:{targetId:unresolved.id,action:'mobocom-pay.bot.status-check-requested'}}),1)
 state.statusMode='delivered'
 state.onStatusQuery=async()=>{
  state.onStatusQuery=null
  await pay.saveBotIntegration(a,{...config,version:connection.version,callbackToken:'',statusRecovery:false})
 }
 await pay.deliverBotPayment(JSON.parse((await db.backgroundJob.findUniqueOrThrow({where:{dedupeKey:statusKey}})).payload))
 unresolved=await db.payBotDelivery.findUniqueOrThrow({where:{id:unresolved.id}})
 assert.equal(unresolved.status,'UNKNOWN','config changes during a status call invalidate a matching response')
 assert.equal(unresolved.lastCode,'STATUS_AUTHORITY_CHANGED')
 assert.equal((await pay.botOperationDetail(a,unresolved.id)).operation.canCheckStatus,false)
 assert.equal(state.sends,sendsBeforeUnknown)
 assert.equal(await db.walletTx.count({where:{userId:a.id,type:'PAY_CREDIT'}}),creditsBeforeCheck+1)
 console.log('Pay bot native acceptance: exact Toman, terminal keys, concurrent idempotency, current authority, financial/delivery atomicity, privacy, uncertain response, rotation, interrupted lease and explicit recovery passed')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 try{
  const ids=merchant?(await db.payBotDelivery.findMany({where:{payment:{merchantId:merchant.id}},select:{id:true}})).map(x=>x.id):[]
  if(ids.length)await db.backgroundJob.deleteMany({where:{kind:'pay.bot-delivery',OR:ids.map(id=>({payload:{contains:id}}))}})
  if(merchant){await db.payBotDelivery.deleteMany({where:{payment:{merchantId:merchant.id}}});await db.payBotIntegration.deleteMany({where:{terminal:{merchantId:merchant.id}}});await db.payBankEvent.deleteMany({where:{bankAccountId:bank.id}});await db.payPayment.deleteMany({where:{merchantId:merchant.id}});await db.payTerminal.deleteMany({where:{merchantId:merchant.id}});await db.payMerchant.deleteMany({where:{id:merchant.id}})}
  if(otherMerchant)await db.payMerchant.deleteMany({where:{id:otherMerchant.id}})
  const idsUsers=users.map(u=>u.id)
  await db.payment.deleteMany({where:{userId:{in:idsUsers}}});await db.walletTx.deleteMany({where:{userId:{in:idsUsers}}});await db.walletAccount.deleteMany({where:{userId:{in:idsUsers}}});await db.auditLog.deleteMany({where:{actorUserId:{in:idsUsers}}});await db.userNotification.deleteMany({where:{userId:{in:idsUsers}}});await db.user.deleteMany({where:{id:{in:idsUsers}}})
  if(gateway)await db.gateway.delete({where:{id:gateway.id}});if(bank)await db.bankAccount.delete({where:{id:bank.id}})
  for(const[key,row]of snapshots){if(row)await put(key,row.value);else await db.setting.deleteMany({where:{key}})}
 }catch(e){console.error('Owned fixture cleanup failed',e);process.exitCode=1}finally{await db.$disconnect()}
})
