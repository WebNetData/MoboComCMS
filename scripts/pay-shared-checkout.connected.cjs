// Disposable PostgreSQL only; real owners with SMS/bank transports and request identity doubled.
const assert=require('node:assert/strict'),{randomUUID,randomBytes}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server');
if(!/^mobocom_pay_test_/.test(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').pathname.slice(1)))throw Error('Owned mobocom_pay_test_* database required');
const db=new PrismaClient(),tag='pay-shared-'+randomUUID(),users=[],merchants=[],gateways=[],invoiceIds=[],images=[],snapshots=new Map(),codes=[],tickets=[];
process.env.NEXTAUTH_SECRET='synthetic-pay-shared-secret';process.env.PANEL_CREDENTIAL_KEY=randomBytes(32).toString('hex');process.env.NEXTAUTH_URL='https://example.invalid';process.env.MOBOCOM_PAY_BANK_PROVIDER='fixture';process.env.MOBOCOM_PAY_BANK_SECRET='synthetic-bank-secret-only-0123456789';
const state={enabled:true,reviewer:0,createCount:0,unknown:false,auditFails:false,reversalCount:0};const mocks={
 '@/platform/database/prisma':{db},'@/extensions/server/modules':{isModuleEnabled:async()=>state.enabled,moduleGuard:async()=>null},
 '@/extensions/server/runtime':{emitExtensionEvent:async()=>{}},'@/modules/automation/server/engine':{emitAutomation:async()=>{}},
 '@/modules/identity/server/access':{resolveCurrentUser: async (id, _at, tx = db) => { const u = await tx.user.findUnique({where:{id}}); return u?.status === 'ACTIVE' ? u : null },requireUser:async(req,tx=db)=>tx.user.findUnique({where:{id:Number(req.headers.get('x-fixture-user')||-1)}}),requirePerm:async(req,perm,tx=db)=>Number(req.headers.get('x-fixture-user'))===state.reviewer&&['mobocom-pay.manage','mobocom-pay.settle','tickets.handle'].includes(perm)?tx.user.findUnique({where:{id:state.reviewer}}):null},
 '@/modules/identity/server/authentication-restrictions':{globalAuthenticationDenied:async()=>false},'@/modules/account/server/section-access':{userOpensSection:async()=>true},
 '@/modules/identity/server/human-check':{verifyHuman:async token=>token==='synthetic-human'},
 '@/modules/public-api/server/api-keys':{resolveApiCaller:async()=>null},'@/modules/public-api/server/availability':{isPublicApiEnabled:async()=>false},
 '@/modules/sms/server/ippanel':{sendText:async(key,from,to,text)=>{codes.push(text.match(/\b\d{6}\b/)[0]);return{ok:true,id:'fixture-sms',error:''}},sendPattern:async()=>{throw Error('unexpected pattern')}},
};
const originalFetch=global.fetch;global.fetch=async(url,init)=>{
 if(String(url).startsWith('https://bpm.shaparak.ir/')){const body=String(init.body),method=(body.match(/<m:(\w+)/)||body.match(/<ns1:(\w+)/)||[])[1];if(body.includes('bpPayRequest')){state.createCount++;if(state.unknown)throw Error('synthetic ambiguous transport');return new Response('<return>0,FIXTUREPAYREF'+state.createCount+'</return>')}
 if(body.includes('bpReversalRequest'))state.reversalCount++;return new Response('<return>0</return>')}
 throw Error('No external network in native check: '+url)
};
const load=require('./connected-source-loader.cjs')(mocks),policy=load('src/modules/billing/domain/pay-policy.ts'),smsDomain=load('src/modules/sms/domain/sms.ts');
const realAudit=load('src/platform/audit/server.ts');mocks['@/platform/audit/server']={...realAudit,auditSystemStrict:(...a)=>{if(state.auditFails)throw Error('synthetic audit failure');return realAudit.auditSystemStrict(...a)},auditAdminStrict:(...a)=>{if(state.auditFails)throw Error('synthetic audit failure');return realAudit.auditAdminStrict(...a)}};
const pay=load('src/modules/billing/server/pay.ts'),payer=load('src/modules/billing/server/pay/payer.ts'),gatewayOwner=load('src/modules/billing/server/pay/checkout-gateways.ts'),billing=load('src/modules/billing/server/billing.ts'),mellat=load('src/modules/billing/server/http/payment/mellat.ts'),mellatInfra=load('src/modules/billing/infrastructure/mellat.ts');
const req=(id='',cookie='',body,method='GET',user)=>new NextRequest('https://example.invalid/api/pay/checkout/'+id,{method,headers:{origin:'https://example.invalid',...(cookie?{cookie}:{}),...(user?{'x-fixture-user':String(user)}:{}),...(body&&!(body instanceof FormData)?{'content-type':'application/json'}:{})},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});
const actor=u=>({id:u.id,email:u.email,req:req('','',null,'GET',u.id)});
let bank,owner,reviewer,terminal,merchant,settings;
async function set(key,value){if(!snapshots.has(key))snapshots.set(key,await db.setting.findUnique({where:{key}}));await db.setting.upsert({where:{key},create:{key,value:JSON.stringify(value)},update:{value:JSON.stringify(value)}})}
async function make(suffix,amount='1000000'){return pay.createPayPayment(actor(owner),{terminalId:terminal.id,externalId:tag+'-'+suffix,amountRial:amount},randomUUID())}
async function proof(row,index){const phone='+98912000'+String(index).padStart(4,'0'),sent=await payer.requestPayPayerOtp(req(row.id),row.id,{phone,humanToken:'synthetic-human'});const challenge=payer.payPayerChallengeCookie(row.id)+'='+sent.challengeToken;const verified=await payer.verifyPayPayerOtp(req(row.id,challenge),row.id,{phone,code:codes.at(-1)});return{phone,cookie:payer.payPayerCookie(row.id)+'='+verified.token}}
async function receipt(row,proof,tracking='NATIVE'+randomUUID().replaceAll('-','').slice(0,12)){const body=new FormData();for(const[k,v]of Object.entries({method:'CARD',payerName:'مشتری آزمایشی',payerBank:'بانک آزمایشی',trackingCode:tracking,payerCard:'1234'}))body.set(k,v);body.set('image',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'receipt.png');const result=await pay.submitPayReceipt(req(row.id,proof.cookie,body,'POST'),row.id);const r=await db.paymentReceipt.findUniqueOrThrow({where:{id:result.id}});images.push(r.image);return r}
async function main(){
 for(const email of ['owner','reviewer']){const u=await db.user.create({data:{email:tag+'-'+email+'@example.invalid',passwordHash:'fixture-only',role:email==='reviewer'?'ADMIN':'USER'}});users.push(u.id);if(email==='owner')owner=u;else reviewer=u}state.reviewer=reviewer.id;
 bank=await db.bankAccount.create({data:{bankName:tag,holderName:'نمونه',cardNumber:'6037990000000000'}});
 for(const provider of ['CARD_TRANSFER','MELLAT']){const g=await db.gateway.create({data:{name:tag+'-'+provider,provider,fiat:'IRR',active:true,apiKey:provider==='MELLAT'?'123':'',accountUser:'fixture',secretKey:'fixture',isDefault:provider==='CARD_TRANSFER'}});gateways.push(g)}
 settings={...policy.defaults(),incomingEnabled:true,providerId:'fixture',bankAccountIds:[bank.id],minPaymentRial:'1',feeBps:200,flatFeeRial:'1000',feeCapRial:'10000'};await set('billing.mobocom-pay.v1',settings);await set('sms.config.v1',{...smsDomain.DEFAULT_SMS,enabled:true,apiKey:'synthetic-ippanel-key',fromNumber:'3000505'});
 merchant=await pay.enrollMerchant(actor(reviewer),{userId:owner.id,note:'Synthetic Admin provision',name:tag,website:'https://example.invalid'});merchants.push(merchant.id);await pay.changeMerchant(actor(reviewer),{id:merchant.id,status:'ACTIVE'});terminal=await pay.createTerminal(actor(owner),{name:'پایانه آزمایشی',returnUrl:'https://example.invalid/return'});
 const p=await make('merchant-fee');assert.equal(p.feeMinor,10000n);assert.equal(p.totalMinor,1000000n);assert.equal(p.netMinor,990000n);
 await pay.changeMerchant(actor(reviewer),{action:'terms',id:merchant.id,feeBearer:'CUSTOMER',feeBps:250,flatFeeRial:'2000',feeCapRial:'12000'});const customer=await make('customer-fee');assert.equal(customer.feeMinor,12000n);assert.equal(customer.totalMinor,1012000n);assert.equal(customer.netMinor,1000000n);assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:p.id}})).feeMinor,10000n);
 await assert.rejects(() => pay.saveMerchantFeeShare(actor(reviewer), {customerFeeShareBps:3000}), e => e.status === 403);
 await assert.rejects(() => pay.saveMerchantFeeShare(actor(owner), {customerFeeShareBps:10001}), e => e.status === 422);
 await pay.saveMerchantFeeShare(actor(owner), {customerFeeShareBps:3000});
 const shared = await make('shared-fee');
 assert.equal(shared.feeBearer, 'SPLIT'); assert.equal(shared.feeMinor,12000n); assert.equal(shared.totalMinor,1003600n); assert.equal(shared.netMinor,991600n);
 const sharedView = await pay.checkoutView(shared.id,req(shared.id));
 assert.equal(sharedView.customerFeeRial,'3600'); assert.equal(sharedView.merchantFeeRial,'8400');
 const zero = policy.paymentAmounts('1001',{...settings,feeBps:0,flatFeeRial:'1',feeCapRial:'0'}, {...policy.merchantFeeTerms(settings),feeBps:0,flatFeeRial:'1',feeCapRial:'0',customerFeeShareBps:5000});
 assert.equal(zero.feeBearer,'MERCHANT'); assert.equal(zero.netMinor,1000n); assert.equal(zero.totalMinor,1001n);
 await pay.saveMerchantFeeShare(actor(owner), {customerFeeShareBps:0});
 const selfPaid = await make('self-fee'); assert.equal(selfPaid.totalMinor,1000000n); assert.equal(selfPaid.netMinor,988000n);
 await pay.saveMerchantFeeShare(actor(owner), {customerFeeShareBps:10000});
 const allCustomer = await make('all-customer-fee'); assert.equal(allCustomer.totalMinor,1012000n); assert.equal(allCustomer.netMinor,1000000n);
 await pay.saveMerchantFeeShare(actor(owner), {customerFeeShareBps:null});
 assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:shared.id}})).netMinor,991600n);
 const publicView=await pay.checkoutView(p.id,req(p.id));assert.equal(publicView.bank,null);assert.deepEqual(publicView.gateways,[]);assert.equal(publicView.verification.verified,false);await assert.rejects(gatewayOwner.startPayGateway(req(p.id),p.id,{gatewayRef:'db:'+gateways[0].id}),e=>e.status===401);
 const presentation = load('src/modules/billing/server/pay/checkout-presentation.ts')
 assert.equal(publicView.brand,undefined)
 const brandInput = {id:terminal.id,version:0,accent:'JADE',label:'Synthetic storefront label'}
 await assert.rejects(presentation.saveTerminalCheckoutBrand(actor(reviewer),brandInput),error=>[403,409].includes(error.status))
 await assert.rejects(async()=>presentation.saveTerminalCheckoutBrand(actor(owner),{...brandInput,accent:'red;url(example)'}),error=>error.status===422)
 assert.equal((await presentation.saveTerminalCheckoutBrand(actor(owner),brandInput)).version,1)
 await assert.rejects(presentation.saveTerminalCheckoutBrand(actor(owner),brandInput),error=>error.status===409)
 const branded = await pay.checkoutView(p.id,req(p.id))
 assert.equal(branded.merchantName,publicView.merchantName)
 assert.deepEqual(branded.brand,{accent:'JADE',label:brandInput.label})
 const checkoutHttp = load('src/modules/billing/server/http/pay-checkout.ts')
 const opening = methodRequest => checkoutHttp.payCheckoutAction(methodRequest,{params:Promise.resolve({id:p.id,action:'opened'})})
 assert.equal((await opening(new NextRequest('https://example.invalid/api/pay/checkout/'+p.id+'/opened',{method:'POST'}))).status,403)
 await Promise.all([1,2].map(()=>presentation.recordCheckoutOpening(p.id)))
 assert.equal(await db.payCheckoutVisit.count({where:{paymentId:p.id}}),1)
 const { checkoutFunnel } = load('src/modules/billing/server/pay/checkout-funnel.ts')
 const funnelParams = new URLSearchParams({terminalId:terminal.id})
 const beginning = (await checkoutFunnel(actor(owner),'merchant',funnelParams)).counts
 assert.equal(beginning.observedOpened,1)
 assert.equal(beginning.paid,0)
 await assert.rejects(checkoutFunnel(actor(owner),'admin',funnelParams),error=>error.status===403)
 const phone='+989120009999';await assert.rejects(payer.requestPayPayerOtp(req(p.id),p.id,{phone,humanToken:'wrong'}));const challenge=await payer.requestPayPayerOtp(req(p.id),p.id,{phone,humanToken:'synthetic-human'});const challengeCookie=payer.payPayerChallengeCookie(p.id)+'='+challenge.challengeToken;
 await assert.rejects(payer.verifyPayPayerOtp(req(p.id),p.id,{phone,code:codes.at(-1)}));for(let i=0;i<2;i++)await assert.rejects(payer.verifyPayPayerOtp(req(p.id,challengeCookie),p.id,{phone,code:'000000'}));assert.equal((await db.otpCode.findFirst({where:{phone},orderBy:{id:'desc'}})).attempts,2);
 const valid=await payer.verifyPayPayerOtp(req(p.id,challengeCookie),p.id,{phone,code:codes.at(-1)}),first={cookie:payer.payPayerCookie(p.id)+'='+valid.token};await assert.rejects(payer.verifyPayPayerOtp(req(p.id,challengeCookie),p.id,{phone,code:codes.at(-1)}));await assert.rejects(payer.requirePayPayer(req(customer.id,first.cookie),customer.id));
 assert.match((await db.payPayment.findUniqueOrThrow({where:{id:p.id}})).payerPhoneCiphertext,/^encv1:/);assert.equal(await db.user.count({where:{id:{in:users}}}),2);
 const linked = load('src/modules/billing/server/pay/customer-payments.ts')
 const payerAccount = { name: 'Synthetic payer', telegramId: '9012345678', telegramUsername: 'synthetic_payer' }
 await db.user.update({ where: { id: owner.id }, data: { phone, phoneVerifiedAt: new Date(), ...payerAccount } })
 await assert.rejects(linked.claimCustomerPayment(req(p.id, first.cookie, null, 'GET', reviewer.id), p.id), error => error.status === 403)
 assert.equal((await linked.claimCustomerPayment(req(p.id, first.cookie, null, 'GET', owner.id), p.id)).linked, true)
 assert.equal((await linked.customerPayments(actor(owner).req)).items[0].id, p.id)
 assert.deepEqual((await linked.customerPayments(actor(reviewer).req)).items, [])
 const notes = load('src/modules/billing/server/pay/internal-order.ts')
 const followup = load('src/modules/billing/server/pay/invoice-messages.ts')
 assert.deepEqual(await notes.readInternalPayOrder(actor(owner),p.id),{reference:'',note:'',version:0})
 await assert.rejects(notes.readInternalPayOrder(actor(reviewer),p.id),e=>e.status===403||e.status===404)
 await assert.rejects(notes.readInternalPayOrder({...actor(owner),machine:true},p.id),e=>e.status===403)
 const internalDraft = {version:0,reference:'PRIVATE-ORDER-'+randomUUID(),note:'Synthetic merchant-only note'}
 const noteRace = await Promise.allSettled([notes.saveInternalPayOrder(actor(owner),p.id,internalDraft),notes.saveInternalPayOrder(actor(owner),p.id,internalDraft)])
 assert.equal(noteRace.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(noteRace.find(x=>x.status==='rejected').reason.status,409)
 assert.equal((await pay.payList(actor(owner),'payments',new URLSearchParams({q:internalDraft.reference}))).items[0].id,p.id)
 assert.equal((await pay.payList(actor(owner),'payments',new URLSearchParams({q:internalDraft.reference,format:'csv'}))).total,0)
 for (const data of [await pay.payPaymentById(actor(owner),p.id),await linked.customerPayments(actor(owner).req),await pay.checkoutView(p.id,actor(owner).req)])
   assert.ok(!JSON.stringify(data).includes(internalDraft.note))
 assert.deepEqual(await followup.customerPayInvoiceMessages(actor(owner).req,p.id),{items:[],hasMore:false})
 await assert.rejects(followup.customerPayInvoiceMessages(actor(reviewer).req,p.id),e=>e.status===404)
 assert.equal((await payer.requirePayPayer(actor(owner).req, p.id)).phone, phone)
 const digitalReceipt = load('src/modules/billing/server/pay/receipt-verification.ts')
 await assert.rejects(digitalReceipt.issuePayReceiptCode(actor(owner).req,p.id),error=>error.status===409)
 const options=(await pay.checkoutView(p.id,req(p.id,first.cookie))).gateways;assert(options.some(g=>g.provider==='MELLAT'));assert(options.some(g=>g.provider==='CARD_TRANSFER'));const start=await gatewayOwner.startPayGateway(req(p.id,first.cookie),p.id,{gatewayRef:'db:'+gateways[0].id});invoiceIds.push(start.invoiceId);assert.equal(start.manual,true);assert.equal((await db.invoice.findUniqueOrThrow({where:{id:start.invoiceId}})).userId,null);
 await assert.rejects(load('src/modules/billing/server/pay/payment-lifecycle.ts').changeMerchantPaymentLifecycle(actor(owner),p.id,'cancel'),error=>error.code==='PAY_ORDER_UNDER_REVIEW')
 await db.gateway.update({ where: { id: gateways[0].id }, data: { config: JSON.stringify({ autoVerify: true, autoBankAccountId: bank.id }) } })
 try {
  const existing = await pay.checkoutView(p.id, req(p.id, first.cookie))
  assert.equal(existing.selectedGateway.manual, true, 'a direct receipt checkout keeps its original payment mode after enabling SMS')
  assert.ok(existing.bank)
  const repeated = await gatewayOwner.startPayGateway(req(p.id, first.cookie), p.id, { gatewayRef: 'db:' + gateways[0].id })
  assert.deepEqual(repeated, start)
  assert.equal(await db.payBaleCollection.count({ where: { invoiceId: start.invoiceId } }), 0)
 } finally {
  await db.gateway.update({ where: { id: gateways[0].id }, data: { config: gateways[0].config } })
 }
 const r=await receipt(p,first);await assert.rejects(receipt(p,first),e=>e.status===409);assert.equal((await pay.checkoutView(p.id,req(p.id,first.cookie))).receipt.status,'PENDING');await assert.rejects(pay.reviewPayReceipt(actor(owner),{id:r.id,action:'approve'}));
 assert.equal((await pay.adminPayPaymentDetails(actor(reviewer),p.id)).payerPhone,phone)
 try {
  await db.user.update({ where: { id: owner.id }, data: { role: 'ADMIN' } });
  state.reviewer = owner.id;
  assert.equal((await pay.reviewPayReceipt(actor(owner), { id: r.id, action: 'reject', note: 'رسید خوانا نیست' })).status, 'REJECTED');
  assert.equal(await db.payment.count({ where: { invoiceId: start.invoiceId, status: 'CONFIRMED' } }), 0);
 } finally {
  state.reviewer = reviewer.id;
  await db.user.update({ where: { id: owner.id }, data: { role: owner.role } });
 }
 const rejectedPayer = await pay.adminPayPaymentDetails(actor(reviewer),p.id)
 assert.equal(rejectedPayer.payerPhone,phone)
 assert.deepEqual(rejectedPayer.payerAccount,payerAccount)
 assert.equal((await pay.adminPayPaymentDetails(actor(reviewer),p.id,'export')).payerAccount,null)
 assert.equal(rejectedPayer.confirmedAt,null)
 assert.ok(rejectedPayer.followup.receipts.some(row=>row.id===r.id&&row.status==='REJECTED'))
 await db.ticketDepartment.create({data:{slug:tag,nameFa:'آزمایشی',nameEn:'Synthetic'}})
 const ticketHttp = load('src/modules/support/server/http/tickets/route.ts')
 const appeal = id => ticketHttp.POST(req('', '', { department:tag, subject:'Synthetic appeal', message:'Replacement evidence', payPaymentId:p.id, appealedPayReceiptId:r.id }, 'POST', id))
 assert.equal((await appeal(reviewer.id)).status,404)
 const appealResponse=await appeal(owner.id)
 assert.equal(appealResponse.status,200,await appealResponse.clone().text())
 const appealId=(await appealResponse.json()).id
 tickets.push(appealId)
 const linkedTicket=await db.ticket.findUniqueOrThrow({where:{id:appealId}})
 assert.equal(linkedTicket.payPaymentId,p.id)
 assert.equal(linkedTicket.appealedPayReceiptId,r.id)
 const ticketDetail = load('src/modules/support/server/http/tickets/[id]/route.ts')
 const ownerThread = await ticketDetail.GET(req('', '', null, 'GET', owner.id), { params: Promise.resolve({ id: String(appealId) }) })
 assert.deepEqual((await ownerThread.json()).payContext,{paymentUrl:'/pay/'+p.id,receiptId:r.id})
 const staffThread = await ticketDetail.GET(req('', '', null, 'GET', reviewer.id), { params: Promise.resolve({ id: String(appealId) }) })
 assert.deepEqual((await staffThread.json()).payContext,{paymentUrl:'/admin/mobocom-pay/payments?payment='+p.id,receiptId:r.id})
 assert.equal((await linked.customerPayments(actor(owner).req)).items[0].rejectedReceipt.id,r.id)
 const standaloneTicket=await db.ticket.create({data:{userId:owner.id,subject:'Synthetic follow-up',department:tag}})
 tickets.push(standaloneTicket.id)
 const ticketOwner=load('src/modules/billing/server/pay/support-ticket.ts')
 await assert.rejects(ticketOwner.linkPaySupportTicket(actor(owner),p.id,standaloneTicket.id),error=>error.status===403)
 assert.equal((await ticketOwner.linkPaySupportTicket(actor(reviewer),p.id,standaloneTicket.id)).id,standaloneTicket.id)
 assert.equal((await pay.adminPayPaymentDetails(actor(reviewer),p.id)).supportTickets.length,2)
 const retry=await receipt(p,first,'');
 assert.equal(retry.trackingCode, '');
 assert.equal(retry.paidAt, null);
 await assert.rejects(pay.reviewPayReceipt(actor(reviewer), { id: retry.id, action: 'approve' }), e => e.status === 422);
 const reviewInput = { id: retry.id, action: 'approve', trackingCode: 'VERIFIED' + randomUUID().replaceAll('-', '') };
 state.auditFails=true;await assert.rejects(pay.reviewPayReceipt(actor(reviewer),reviewInput));state.auditFails=false;assert.equal((await db.paymentReceipt.findUniqueOrThrow({where:{id:retry.id}})).status,'PENDING');assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:p.id}})).status,'PENDING');
 const races=await Promise.allSettled([pay.reviewPayReceipt(actor(reviewer),reviewInput),pay.reviewPayReceipt(actor(reviewer),reviewInput)]);assert.equal(races.filter(x=>x.status==='fulfilled'&&!x.value.alreadyPaid).length,1,JSON.stringify(races.map(x=>x.status==='rejected'?x.reason.message:x.value)));assert.equal((await pay.reviewPayReceipt(actor(reviewer),{id:retry.id,action:'approve'})).alreadyPaid,true);assert.equal(await db.walletTx.count({where:{userId:owner.id,type:'PAY_CREDIT'}}),1);assert.equal(await db.payment.count({where:{invoiceId:start.invoiceId,status:'CONFIRMED'}}),1);
 assert.equal((await db.paymentReceipt.findUniqueOrThrow({where:{id:retry.id}})).trackingCode, reviewInput.trackingCode);
 assert.equal((await pay.payPaymentById(actor(owner), p.id)).receiptIds, undefined);
 const cp=await proof(customer,1),online=await gatewayOwner.startPayGateway(req(customer.id,cp.cookie),customer.id,{gatewayRef:'db:'+gateways[1].id});invoiceIds.push(online.invoiceId);assert.equal(online.status,'READY');assert.equal(state.createCount,1);await gatewayOwner.startPayGateway(req(customer.id,cp.cookie),customer.id,{gatewayRef:'db:'+gateways[1].id});assert.equal(state.createCount,1);
 const invoice=await db.invoice.findUniqueOrThrow({where:{id:online.invoiceId}}),form=new FormData();for(const[k,v]of Object.entries({RefId:invoice.providerTxnId,ResCode:'0',SaleOrderId:String(mellatInfra.mellatOrderId(invoice.number)),SaleReferenceId:String(Date.now())}))form.set(k,v);
 const callback=()=>mellat.POST_callback(new NextRequest('https://example.invalid/api/payment/mellat/callback',{method:'POST',body:form}));const response=await callback();assert.equal(new URL(response.headers.get('location')).pathname,'/pay/'+customer.id);await callback();assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:customer.id}})).status,'PAID');assert.equal(await db.walletTx.count({where:{userId:owner.id,type:'PAY_CREDIT'}}),2);assert.equal((await db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:owner.id,currency:'IRR'}}})).balanceMinor,1990000n);
 const auto=await make('bank-evidence'),ap=await proof(auto,2),autoStart=await gatewayOwner.startPayGateway(req(auto.id,ap.cookie),auto.id,{gatewayRef:'db:'+gateways[0].id});invoiceIds.push(autoStart.invoiceId);const autoReceipt=await receipt(auto,ap,'AUTOBANK'+randomUUID().replaceAll('-','').slice(0,16));
 const bankEvent={providerId:'fixture',externalId:randomUUID(),targetPaymentId:auto.id,bankAccountId:bank.id,amountRial:auto.totalMinor.toString(),transferReference:autoReceipt.trackingCode,occurredAt:new Date().toISOString()};await pay.acceptBankEvent(bankEvent,randomUUID());assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:auto.id}})).status,'PAID');assert.equal((await db.paymentReceipt.findUniqueOrThrow({where:{id:autoReceipt.id}})).status,'APPROVED');assert.equal((await pay.reviewPayReceipt(actor(reviewer),{id:autoReceipt.id,action:'approve'})).alreadyPaid,true);assert.equal(await db.walletTx.count({where:{userId:owner.id,type:'PAY_CREDIT'}}),3);
 const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date())
 const params = new URLSearchParams({ from: date, to: date })
 const comparison = (await pay.payFinancialReport(actor(reviewer), 'admin', params)).dailyBank
 const { payFinancialTransactionRows } = load('src/modules/billing/server/pay/financial-report.ts')
 const exportRows = await payFinancialTransactionRows(actor(owner), 'merchant', params)
 assert.ok(exportRows.items.some(row=>row.paymentId===p.id && row.grossRial===p.totalMinor.toString() && row.url.startsWith('/pay/merchant/payments?payment=')))
 assert.ok((await pay.payList(actor(owner),'payments',new URLSearchParams({q:p.id}))).items.some(row=>row.id===p.id))
 assert.ok(comparison.groups.NO_EVIDENCE.entries.some(row=>row.paymentId===p.id))
 assert.equal(comparison.groups.BANK_MATCHED.count, 1)
 assert.equal(comparison.groups.BANK_MATCHED.observed, auto.totalMinor.toString())
 const lateExact={...bankEvent,externalId:randomUUID(),targetPaymentId:p.id,amountRial:p.totalMinor.toString(),transferReference:'LATEEXACT'+randomUUID().replaceAll('-','')}
 await pay.acceptBankEvent(lateExact,randomUUID())
 const afterAttestation=(await pay.payFinancialReport(actor(reviewer), 'admin', params)).dailyBank
 assert.ok(afterAttestation.groups.BANK_ATTESTED.entries.some(row=>row.paymentId===p.id&&row.reference===lateExact.transferReference))
 assert.ok(!afterAttestation.groups.NO_EVIDENCE?.entries.some(row=>row.paymentId===p.id))
 const discrepant={...bankEvent,externalId:randomUUID(),targetPaymentId:p.id,amountRial:(p.totalMinor+10n).toString(),transferReference:'VARIANCE'+randomUUID().replaceAll('-','')}
 await pay.acceptBankEvent(discrepant,randomUUID())
 const mismatch=(await pay.payFinancialReport(actor(reviewer), 'admin', params)).dailyBank
 assert.ok(mismatch.groups.AMOUNT_MISMATCH.entries.some(row=>row.paymentId===p.id&&row.observed===discrepant.amountRial))
 assert.ok(!mismatch.groups.NO_EVIDENCE?.entries.some(row=>row.paymentId===p.id))
 assert.ok(!mismatch.groups.UNLINKED_BANK?.entries.some(row=>row.reference===discrepant.transferReference))
 assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:p.id}})).status,'PAID')
 const overview=await pay.payOverview(actor(owner));assert.equal(overview.stats.grossRial,'3024000');assert.equal(BigInt(overview.stats.grossRial),BigInt(overview.stats.netRial)+BigInt(overview.stats.feeRial));
 const duplicate = await make('duplicate-reviewed-reference'), duplicateProof = await proof(duplicate, 6);
 const duplicateStart = await gatewayOwner.startPayGateway(req(duplicate.id, duplicateProof.cookie), duplicate.id, { gatewayRef: 'db:' + gateways[0].id });
 invoiceIds.push(duplicateStart.invoiceId);
 const duplicateReceipt = await receipt(duplicate, duplicateProof, '');
 const detail = await pay.adminPayPaymentDetails(actor(reviewer),duplicate.id)
 assert.deepEqual(detail.receiptAlerts,[{receiptId:duplicateReceipt.id,repeatedImage:true,repeatedReference:false}])
 const document = await pay.adminPayPaymentDetails(actor(reviewer),p.id,'export')
 assert.equal(document.payerPhone,null)
 assert.equal(document.payerPhoneLast4,null)
 const [{code}, replay] = await Promise.all([digitalReceipt.issuePayReceiptCode(actor(owner).req,p.id),digitalReceipt.issuePayReceiptCode(actor(owner).req,p.id)])
 assert.equal(code,replay.code)
 assert.notEqual(code,p.id)
 const verifiedReceipt = await digitalReceipt.verifyPayReceiptCode(code)
 assert.deepEqual(Object.keys(verifiedReceipt).sort(),['merchant','paidAt','status','totalRial'])
 assert.equal(verifiedReceipt.status,'PAID')
 const refund = load('src/modules/billing/server/pay/refunds.ts')
 const refundHttp = load('src/modules/billing/server/http/pay-checkout.ts')
 const refundInput = { paymentId:p.id, reason:'Synthetic refund reason' }
 await assert.rejects(refund.requestPayRefund(actor(reviewer).req,refundInput),e=>e.status===404)
 const noOrigin = new NextRequest('https://example.invalid/api/my/pay-invoices', { method:'POST', body:JSON.stringify(refundInput) })
 assert.equal((await refundHttp.postCustomerPayRefund(noOrigin)).status,403)
 const [requestA,requestB] = await Promise.all([refund.requestPayRefund(actor(owner).req,refundInput),refund.requestPayRefund(actor(owner).req,refundInput)])
 assert.deepEqual(requestA, requestB)
 assert.equal(await db.payRefundRequest.count({where:{paymentId:p.id}}),1)
 assert.equal(await db.auditLog.count({where:{action:'mobocom-pay.refund.request',targetId:p.id}}),1)
 await assert.rejects(refund.payRefundQueue(actor(owner),new URLSearchParams()),e=>e.status===403)
 const refundRow = (await refund.payRefundQueue(actor(reviewer),new URLSearchParams())).items.find(row=>row.paymentId===p.id)
 assert.equal(refundRow.status,'REQUESTED')
 assert.equal((await pay.adminPayOverview(actor(reviewer))).workQueue.openRefunds,1)
 await assert.rejects(refund.reviewPayRefund(actor(reviewer),{id:refundRow.id,version:0,action:'ready',note:'Premature review decision'}),e=>e.status===409)
 await refund.reviewPayRefund(actor(reviewer),{id:refundRow.id,version:0,action:'review'})
 const walletRowsBeforeRefundReview = await db.walletTx.count({where:{userId:owner.id}})
 const reviewRaces = await Promise.allSettled([1,2].map(()=>refund.reviewPayRefund(actor(reviewer),{id:refundRow.id,version:1,action:'ready',note:'Synthetic public decision'})))
 assert.equal(reviewRaces.filter(result=>result.status==='fulfilled').length,1)
 assert.equal(reviewRaces.find(result=>result.status==='rejected').reason.status,409)
 const updatedCustomerPay = (await linked.customerPayments(actor(owner).req)).items.find(row=>row.id===p.id)
 assert.deepEqual(updatedCustomerPay.refundRequest, reviewRaces.find(result=>result.status==='fulfilled').value)
 const reviewNotice = await db.userNotification.findUniqueOrThrow({where:{dedupeKey:'pay-refund-reviewed:'+refundRow.id}})
 assert.equal(reviewNotice.userId,owner.id)
 assert.equal(reviewNotice.deliveryChannels,'-')
 assert.equal((await pay.adminPayOverview(actor(reviewer))).workQueue.openRefunds,1)
 assert.equal(await db.walletTx.count({where:{userId:owner.id}}),walletRowsBeforeRefundReview)
 assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:p.id}})).status,'PAID')
 const { executePayRefund } = load('src/modules/billing/server/pay/refund-execution.ts')
 const fund = {id:refundRow.id,version:2,action:'fund',confirmed:true}
 const complete = {id:refundRow.id,version:3,action:'complete',confirmed:true,reference:'SYNTHETIC-REF-001'}
 await assert.rejects(executePayRefund(actor(owner),fund),e=>e.status===403)
 await assert.rejects(executePayRefund(actor(reviewer),complete),e=>e.status===409)
 const balanceBefore = (await db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:owner.id,currency:'IRR'}}})).withdrawableMinor
 await Promise.all([executePayRefund(actor(reviewer),fund),executePayRefund(actor(reviewer),fund)])
 const reserves = await db.walletTx.findMany({where:{idempotencyKey:'pay-refund-reserve:'+refundRow.id}})
 assert.equal(reserves.length,1)
 assert.equal(reserves[0].amountMinor,-p.totalMinor)
 assert.equal((await db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:owner.id,currency:'IRR'}}})).withdrawableMinor,balanceBefore-p.totalMinor)
 const manager = await db.user.create({data:{email:tag+'-refund-manager@example.invalid',passwordHash:'fixture-only',role:'ADMIN'}})
 users.push(manager.id)
 state.reviewer=manager.id
 try {
   await assert.rejects(executePayRefund(actor(manager),complete),e=>e.status===403)
   await Promise.all([executePayRefund(actor(manager),{...complete,handover:true}),executePayRefund(actor(manager),{...complete,handover:true})])
   const audit = await db.auditLog.findFirstOrThrow({where:{action:'mobocom-pay.refund.complete',targetId:p.id}})
   assert.equal(audit.actorUserId,manager.id)
   assert.equal(JSON.parse(audit.metadata).handoverFrom,reviewer.id)
 } finally { state.reviewer=reviewer.id }
 assert.equal((await executePayRefund(actor(reviewer),complete)).status,'COMPLETED')
 await assert.rejects(executePayRefund(actor(reviewer),{...complete,reference:'SYNTHETIC-REF-002'}),e=>e.status===409)
 assert.equal(await db.auditLog.count({where:{action:'mobocom-pay.refund.complete',targetId:p.id}}),1)
 assert.equal((await pay.adminPayOverview(actor(reviewer))).workQueue.openRefunds,0)
 const { payFinancialRefundRows } = load('src/modules/billing/server/pay/financial-report.ts')
 const refundRows = await payFinancialRefundRows(actor(owner),'merchant',new URLSearchParams())
 assert.equal(refundRows.items[0].walletTxId,reserves[0].id)
 assert.equal(refundRows.items[0].reference,complete.reference)
 const converted = (await checkoutFunnel(actor(owner),'merchant',funnelParams)).counts
 assert.equal(converted.observedOpened,1)
 assert.ok(converted.issued>=converted.opened&&converted.opened>=converted.verified&&converted.verified>=converted.started&&converted.started>=converted.paid)
 assert.ok(converted.paid>=3)
 const conversation = await followup.customerPayInvoiceMessages(actor(owner).req,p.id)
 assert.deepEqual(conversation.items.map(row=>row.title),['رسید فاکتور رد شد','پرداخت فاکتور تأیید شد','نتیجهٔ بررسی درخواست بازگشت وجه','انتقال بازگشت وجه ثبت شد'])
 assert.ok(!JSON.stringify(conversation).includes(internalDraft.note))
 const { payLedgerDiscrepancies } = load('src/modules/billing/server/pay/financial-report.ts')
 const ledgerParams = new URLSearchParams({terminalId:terminal.id})
 assert.equal((await payLedgerDiscrepancies(actor(owner),'merchant',ledgerParams)).total,0)
 const confirmedJournal = await db.payment.findFirstOrThrow({where:{invoiceId:start.invoiceId,status:'CONFIRMED',provider:{not:'MOBOCOM_PAY_ADJUSTMENT'}}})
 await db.payment.delete({where:{id:confirmedJournal.id}})
 try {
   const discrepancies = await payLedgerDiscrepancies(actor(owner),'merchant',ledgerParams)
   assert.equal(discrepancies.total,1)
   assert.equal(discrepancies.items[0].paymentId,p.id)
   assert.equal(discrepancies.items[0].paymentProofMissing,true)
   assert.equal(discrepancies.items[0].walletMismatch,false)
   await assert.rejects(payLedgerDiscrepancies(actor(owner),'admin',ledgerParams),e=>e.status===403)
 } finally {
   await db.payment.create({data:confirmedJournal})
 }
 const openFundedRefund = async paymentId => {
   await db.payPayment.updateMany({where:{id:paymentId,status:'PAID'},data:{payerAccountId:owner.id}})
   await refund.requestPayRefund(actor(owner).req,{...refundInput,paymentId})
   const row = await db.payRefundRequest.findUniqueOrThrow({where:{paymentId}})
   await refund.reviewPayRefund(actor(reviewer),{id:row.id,version:0,action:'review'})
   await refund.reviewPayRefund(actor(reviewer),{id:row.id,version:1,action:'ready',note:'Synthetic approval for release checks'})
   await executePayRefund(actor(reviewer),{...fund,id:row.id})
   return row.id
 }
 const releaseId = await openFundedRefund(customer.id)
 const release = {id:releaseId,version:3,action:'release',confirmed:true,noTransfer:true,note:'Synthetic bank check found no transfer'}
 await assert.rejects(async()=>executePayRefund(actor(reviewer),{...release,noTransfer:false}),e=>e.status===422)
 const beforeRelease = (await db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:owner.id,currency:'IRR'}}})).withdrawableMinor
 await Promise.all([executePayRefund(actor(reviewer),release),executePayRefund(actor(reviewer),release)])
 const releaseEntry = await db.walletTx.findUniqueOrThrow({where:{idempotencyKey:'pay-refund-release:'+releaseId}})
 assert.equal(releaseEntry.amountMinor,customer.totalMinor)
 assert.equal((await db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:owner.id,currency:'IRR'}}})).withdrawableMinor,beforeRelease+customer.totalMinor)
 await assert.rejects(executePayRefund(actor(reviewer),{...complete,id:releaseId}),e=>e.status===409)
 assert.deepEqual(await refund.requestPayRefund(actor(owner).req,{...refundInput,paymentId:customer.id}),{status:'RELEASED',decisionNote:release.note})
 assert.equal((await payFinancialRefundRows(actor(owner),'merchant',new URLSearchParams())).total,1)
 assert.equal(await db.auditLog.count({where:{action:'mobocom-pay.refund.release',targetId:customer.id}}),1)
 const competingId = await openFundedRefund(auto.id)
 const resolutionRace = await Promise.allSettled([
   executePayRefund(actor(reviewer),{...release,id:competingId}),
   executePayRefund(actor(reviewer),{...complete,id:competingId,reference:'SYNTHETIC-COMPETING-001'}),
 ])
 assert.equal(resolutionRace.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(resolutionRace.find(x=>x.status==='rejected').reason.status,409)
 const resolved = await db.payRefundRequest.findUniqueOrThrow({where:{id:competingId}})
 assert.equal(Boolean(resolved.releaseWalletTxId),resolved.status==='RELEASED')
 assert.equal(Boolean(resolved.transferReference),resolved.status==='COMPLETED')
 await db.payRefundRequest.deleteMany({where:{id:{in:[releaseId,competingId]}}})
 await db.payRefundRequest.delete({where:{paymentId:p.id}})
 await assert.rejects(digitalReceipt.verifyPayReceiptCode(p.id),error=>error.status===404)
 await assert.rejects(pay.reviewPayReceipt(actor(reviewer), { ...reviewInput, id: duplicateReceipt.id, trackingCode: reviewInput.trackingCode.toLowerCase() }), e => e.status === 409);
 assert.equal((await db.paymentReceipt.findUniqueOrThrow({where:{id:duplicateReceipt.id}})).status, 'PENDING');
 const limitedRole = await db.role.create({ data: { name: tag + '-limited', permissions: 'mobocom-pay.manage' } });
 const ownApproval = { id: duplicateReceipt.id, action: 'approve', trackingCode: 'OWN' + randomUUID().replaceAll('-', '') };
 try {
  await db.user.update({ where: { id: owner.id }, data: { role: 'ADMIN', roleId: limitedRole.id } });
  state.reviewer = owner.id;
  await assert.rejects(pay.reviewPayReceipt(actor(owner), ownApproval), error => error.status === 403);
  await db.user.update({ where: { id: owner.id }, data: { roleId: null } });
  assert.equal((await pay.reviewPayReceipt(actor(owner), ownApproval)).status, 'APPROVED');
  assert.equal((await pay.reviewPayReceipt(actor(owner), ownApproval)).alreadyPaid, true);
  assert.equal(await db.payment.count({ where: { invoiceId: duplicateStart.invoiceId, status: 'CONFIRMED' } }), 1);
  assert.equal(await db.walletTx.count({ where: { userId: owner.id, idempotencyKey: 'pay-credit:' + duplicate.id, type: 'PAY_CREDIT' } }), 1);
  const audit = await db.auditLog.findFirstOrThrow({ where: { actorUserId: owner.id, action: 'mobocom-pay.receipt.approve', targetId: duplicate.id } });
  assert.equal(JSON.parse(audit.metadata).selfReview, true);
 } finally {
  state.reviewer = reviewer.id;
  await db.user.update({ where: { id: owner.id }, data: { role: owner.role, roleId: null } });
  await db.role.delete({ where: { id: limitedRole.id } });
 }
 const unknown=await make('unknown'),up=await proof(unknown,3);state.unknown=true;const uncertain=await gatewayOwner.startPayGateway(req(unknown.id,up.cookie),unknown.id,{gatewayRef:'db:'+gateways[1].id});invoiceIds.push(uncertain.invoiceId);assert.equal(uncertain.status,'UNKNOWN');const count=state.createCount;await gatewayOwner.startPayGateway(req(unknown.id,up.cookie),unknown.id,{gatewayRef:'db:'+gateways[1].id});assert.equal(state.createCount,count);state.unknown=false;
 const burned=await make('burned-otp'),burnPhone='+989120008888',burn=await payer.requestPayPayerOtp(req(burned.id),burned.id,{phone:burnPhone,humanToken:'synthetic-human'}),burnCookie=payer.payPayerChallengeCookie(burned.id)+'='+burn.challengeToken,burnCode=codes.at(-1),wrongCode=burnCode==='000000'?'111111':'000000';
 for(let i=0;i<5;i++)await assert.rejects(payer.verifyPayPayerOtp(req(burned.id,burnCookie),burned.id,{phone:burnPhone,code:wrongCode}));await assert.rejects(payer.verifyPayPayerOtp(req(burned.id,burnCookie),burned.id,{phone:burnPhone,code:burnCode}));assert.deepEqual(await db.user.findMany({where:{phone:{in:[phone,burnPhone]}},select:{id:true}}),[{id:owner.id}]);
 const draining=await make('draining-bank'), dp=await proof(draining,90)
 const drainingStart=await gatewayOwner.startPayGateway(req(draining.id,dp.cookie),draining.id,{gatewayRef:'db:'+gateways[0].id})
 invoiceIds.push(drainingStart.invoiceId)
 const {retireBankAccount}=load('src/modules/billing/server/card-transfer.ts')
 const drained=await retireBankAccount(bank.id,undefined,true)
 assert.equal(drained.archived,true)
 assert.equal(drained.pendingWork,true)
 const drainingView=await pay.checkoutView(draining.id,req(draining.id,dp.cookie))
 assert.equal(drainingView.bank,null)
 assert.equal(drainingView.bankRetired,true)
 assert.equal(drainingView.selectedGateway.instructions,'')
 assert.ok(!drainingView.gateways.some(g=>g.provider==='CARD_TRANSFER'))
 const retained=await receipt(draining,dp)
 assert.equal(retained.status,'PENDING')
 assert.equal(retained.bankAccountId,bank.id)
 const old = new Date(Date.now() - 95 * 86400000)
 await db.paymentReceipt.update({ where: { id: r.id }, data: { reviewedAt: old } })
 await db.paymentReceipt.update({ where: { id: retained.id }, data: { createdAt: old } })
 const { access } = require('node:fs/promises'), { join } = require('node:path')
 const imagePath = row => join(process.cwd(), 'storage/receipts', row.image)
 await set('billing.mobocom-pay.v1', { ...settings, receiptRetentionDays: 0 })
 assert.equal(await pay.prunePayReceiptImages(), 0)
 await access(imagePath(r))
 await set('billing.mobocom-pay.v1', { ...settings, receiptRetentionDays: 90 })
 const retention = load('src/modules/billing/server/pay/receipt-retention.ts').payReceiptRetentionStatus
 assert.equal((await retention(actor(reviewer))).eligible, 1)
 assert.equal(await pay.prunePayReceiptImages(), 1)
 assert.equal((await retention(actor(reviewer))).lastRun.deleted, 1)
 assert.equal((await retention(actor(reviewer))).eligible, 0)
 assert.equal(await pay.prunePayReceiptImages(), 0)
 await assert.rejects(access(imagePath(r)), { code: 'ENOENT' })
 await access(imagePath(retained))
 await access(imagePath(retry))
 const retainedHistory = await db.paymentReceipt.findUniqueOrThrow({ where: { id: r.id } })
 assert.equal(retainedHistory.image, '')
 assert.equal(retainedHistory.status, 'REJECTED')
 assert.equal(retainedHistory.trackingCode, r.trackingCode)
 assert.equal(await db.payment.count({ where: { invoiceId: start.invoiceId, status: 'CONFIRMED' } }), 1)
 const held=await make('held-merchant'),hp=await proof(held,5),heldStart=await gatewayOwner.startPayGateway(req(held.id,hp.cookie),held.id,{gatewayRef:'db:'+gateways[1].id});invoiceIds.push(heldStart.invoiceId);await pay.changeMerchant(actor(reviewer),{id:merchant.id,status:'SUSPENDED'});
 const heldInvoice=await db.invoice.findUniqueOrThrow({where:{id:heldStart.invoiceId}}),heldForm=new FormData();for(const[k,v]of Object.entries({RefId:heldInvoice.providerTxnId,ResCode:'0',SaleOrderId:String(mellatInfra.mellatOrderId(heldInvoice.number)),SaleReferenceId:String(Date.now())}))heldForm.set(k,v);await mellat.POST_callback(new NextRequest('https://example.invalid/api/payment/mellat/callback',{method:'POST',body:heldForm}));assert.equal(state.reversalCount,1);assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:held.id}})).status,'PENDING');assert.equal(await db.walletTx.count({where:{userId:owner.id,type:'PAY_CREDIT'}}),4);
 await assert.rejects(db.payPayment.update({where:{id:p.id},data:{totalMinor:1n}}));await assert.rejects(db.invoice.update({where:{id:invoice.id},data:{totalMinor:1n}}));
 const { payGatewayHealth } = load('src/modules/billing/server/pay/gateway-health.ts')
 const current = await payGatewayHealth(actor(reviewer))
 const currentMellat = current.gateways.find(item => item.ref === 'db:' + gateways[1].id)
 assert.ok(currentMellat.points.some(point => point.unknown >= 1), 'the actual ambiguous Mellat start is observable')
 assert.equal(current.memberId, reviewer.id)
 await assert.rejects(() => payGatewayHealth(actor(owner)), error => error.status === 403)
 await assert.rejects(() => payGatewayHealth({ ...actor(reviewer), machine: true }), error => error.status === 403)
 await pay.changeMerchant(actor(reviewer), { id: merchant.id, status: 'ACTIVE' })

 const retired = await db.gateway.create({ data: {
   name: tag + '-second-mellat', provider: 'MELLAT', active: false, apiKey: 'fixture-private-key',
 } })
 gateways.push(retired)
 const asOf = new Date('2032-05-04T06:02:30.000Z')
 const startInclusive = Date.parse('2032-05-04T05:05:00.000Z')
 const firstMellat = 'db:' + gateways[1].id, secondMellat = 'db:' + retired.id
 const seriesCases = [
   [firstMellat, 'READY', startInclusive], [firstMellat, 'FAILED', startInclusive + 300000],
   [firstMellat, 'FAILED', startInclusive - 1], [firstMellat, 'UNKNOWN', +asOf],
   [secondMellat, 'UNKNOWN', +asOf - 1], ['env:MELLAT', 'STARTING', +asOf - 1],
   ['internal-wallet-resolution', 'READY', +asOf - 1],
 ]
 for (let index = 0; index < seriesCases.length; index++) {
   const [ref, status, at] = seriesCases[index]
   const attempt = await make('gateway-health-' + index)
   assert.equal((await db.payPayment.updateMany({ where: { id: attempt.id, gatewayAttemptStatus: '', status: 'PENDING' },
     data: { gatewayAttemptAt: new Date(at), gatewayAttemptRef: ref, gatewayAttemptProvider: 'MELLAT', gatewayAttemptStatus: status },
   })).count, 1)
 }
 const stateOfMoney = async () => Promise.all([
   db.payPayment.findMany({ where: { merchantId: merchant.id }, orderBy: { id: 'asc' } }),
   db.invoice.findMany({ where: { id: { in: invoiceIds } }, orderBy: { id: 'asc' } }),
   db.walletTx.findMany({ where: { userId: owner.id }, orderBy: { id: 'asc' } }),
 ])
 const beforeMonitoring = await stateOfMoney()
 const history = await payGatewayHealth(actor(reviewer), asOf)
 const firstGatewayHistory = history.gateways.find(item => item.ref === firstMellat)
 const secondGatewayHistory = history.gateways.find(item => item.ref === secondMellat)
 const environment = history.gateways.find(item => item.ref === 'env:MELLAT')
 assert.equal(history.startsAt, '2032-05-04T05:05:00.000Z')
 assert.equal(history.truncated, false)
 assert.equal(firstGatewayHistory.points.length, 12)
 assert.equal(firstGatewayHistory.points[0].ready, 1)
 assert.equal(firstGatewayHistory.points[1].failed, 1)
 assert.equal(firstGatewayHistory.points.reduce((count, point) => count + point.failed + point.unknown, 0), 1)
 assert.equal(secondGatewayHistory.active, false)
 assert.equal(secondGatewayHistory.points.at(-1).unknown, 1)
 assert.equal(environment.active, null)
 assert.equal(environment.points.at(-1).starting, 1)
 assert.ok(!history.gateways.some(item => item.ref === 'internal-wallet-resolution'))
 assert.ok(!JSON.stringify(history).includes('fixture-private-key'))
 const inactive = history.gateways.find(item => item.ref === 'db:' + gateways[0].id)
 assert.ok(inactive.points.every(point => !point.ready && !point.failed && !point.unknown && !point.starting))
 await db.gateway.update({ where: { id: gateways[1].id }, data: { provider: 'PLISIO', name: tag + '-reconfigured' } })
 const reconfigured = (await payGatewayHealth(actor(reviewer), asOf)).gateways.filter(item => item.ref === firstMellat)
 const originalProvider = reconfigured.find(item => item.provider === 'MELLAT')
 const newProvider = reconfigured.find(item => item.provider === 'PLISIO')
 assert.equal(originalProvider.active, null)
 assert.equal(originalProvider.label, 'MELLAT')
 assert.equal(originalProvider.points[0].ready, 1)
 assert.equal(newProvider.label, tag + '-reconfigured')
 assert.ok(newProvider.points.every(point => !point.ready && !point.failed && !point.unknown && !point.starting))
 assert.notEqual(originalProvider.key, newProvider.key)
 await db.gateway.update({ where: { id: gateways[1].id }, data: { provider: 'MELLAT', name: gateways[1].name } })
 assert.deepEqual(await stateOfMoney(), beforeMonitoring)
 state.enabled=false;await assert.rejects(() => payGatewayHealth(actor(reviewer)), e => e.status === 404)
 await assert.rejects(pay.checkoutView(customer.id,req(customer.id,cp.cookie)),e=>e.status===404);state.enabled=true;
 console.log('PASS shared Pay PostgreSQL: fee sides/cap/snapshot; OTP/privacy/attempts/replay/cross-ticket; canonical receipt/reject/audit rollback/concurrency; real Mellat parser/callback/replay; single Wallet/journal; ambiguous no-retry/module-off');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{global.fetch=originalFetch;try{
 await db.ticketMessage.deleteMany({where:{ticketId:{in:tickets}}})
 await db.ticket.deleteMany({where:{id:{in:tickets}}})
 await db.ticketDepartment.deleteMany({where:{slug:tag}})
 await db.payRefundRequest.deleteMany({where:{payment:{merchantId:{in:merchants}}}})
 const paymentRows=await db.payPayment.findMany({where:{merchantId:{in:merchants}},select:{invoiceId:true}});const ids=[...new Set([...invoiceIds,...paymentRows.flatMap(r=>r.invoiceId?[r.invoiceId]:[])])];
 await db.payBankEvent.deleteMany({where:{bankAccountId:bank?.id||-1}});await db.payPayment.deleteMany({where:{merchantId:{in:merchants}}});await db.payTerminal.deleteMany({where:{merchantId:{in:merchants}}});await db.payMerchant.deleteMany({where:{id:{in:merchants}}});await db.paymentReceipt.deleteMany({where:{invoiceId:{in:ids}}});await db.payment.deleteMany({where:{invoiceId:{in:ids}}});await db.invoice.deleteMany({where:{id:{in:ids}}});await db.walletTx.deleteMany({where:{userId:{in:users}}});await db.walletAccount.deleteMany({where:{userId:{in:users}}});await db.userNotification.deleteMany({where:{userId:{in:users}}});await db.auditLog.deleteMany({where:{actorUserId:{in:users}}});await db.user.deleteMany({where:{id:{in:users}}});await db.gateway.deleteMany({where:{id:{in:gateways.map(g=>g.id)}}});if(bank)await db.bankAccount.delete({where:{id:bank.id}});await db.otpCode.deleteMany({where:{phone:{startsWith:'+98912000'}}});await db.smsLog.deleteMany({where:{phone:{startsWith:'+98912000'}}});for(const[key,row]of snapshots)if(row)await db.setting.update({where:{key},data:{value:row.value}});else await db.setting.deleteMany({where:{key}});for(const image of images)await require('node:fs/promises').unlink(require('node:path').join(process.cwd(),'storage/receipts',image)).catch(()=>{});
}catch(e){console.error('Owned cleanup failed',e);process.exitCode=1}finally{await db.$disconnect()}});
