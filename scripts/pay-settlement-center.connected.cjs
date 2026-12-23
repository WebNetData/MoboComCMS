const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto')
const {NextRequest}=require('next/server')
;(async()=>{const h=await require('./pay-center.fixture.cjs')('settlement-center'),{db,pay,actors:[first,second,owner,other]}=h;try{
 const {payAdminHttp}=h.load('src/modules/billing/server/http/pay.ts')
 const {GET:financeGet}=h.load('src/modules/billing/server/http/admin/finance/route.ts')
 const {dashboardSales}=h.load('src/modules/billing/server/dashboard-sales.ts')
 const {changeMerchantPaymentLifecycle}=h.load('src/modules/billing/server/pay/payment-lifecycle.ts')
 const {tehranDay}=h.load('src/shared/time/day.ts')
 const staffRequest=(actor,path)=>new NextRequest('https://mobocom.invalid'+path,{headers:actor?.req.headers})
 const payDashboard=(actor,resource)=>payAdminHttp(staffRequest(actor,'/api/admin/mobocom-pay/'+resource),{params:Promise.resolve({resource})})
 const getSnapshot=async(actor,resource)=>{
  const response=await payDashboard(actor,resource)
  assert.equal(response.status,200,JSON.stringify(await response.clone().json()))
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  const {data}=await response.json()
  assert.equal(data.memberId,actor.id)
  return data
 }
 const paymentsBefore=await getSnapshot(first,'dashboard-payments')
 const settlementsBefore=await getSnapshot(first,'dashboard-settlements')
 await h.paid('100000000')
 const paymentsAfter=await getSnapshot(first,'dashboard-payments')
 assert.deepEqual(Object.keys(paymentsAfter).sort(),['asOf','memberId','paidToday','pending','underReview'])
 assert.equal(paymentsAfter.paidToday,paymentsBefore.paidToday+1)
 const pending=await pay.createPayPayment(owner,{terminalId:h.terminal.id,externalId:h.stamp+'-pending',amountRial:'1000000'},randomUUID())
 assert.equal((await getSnapshot(first,'dashboard-payments')).pending,paymentsBefore.pending+1)
 await changeMerchantPaymentLifecycle(owner,pending.id,'cancel')
 assert.equal((await getSnapshot(first,'dashboard-payments')).pending,paymentsBefore.pending)
 const account=()=>db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:owner.id,currency:'IRR'}}})
 const before=await account(),dest='IR062960000000100324200001'
 const profile=await pay.saveSettlementDestination(owner,{label:'Synthetic bank',railId:'IRR_BANK',destination:dest})
 await assert.rejects(pay.saveSettlementDestination(other,{id:profile.id,version:0,active:false}))
 await assert.rejects(async()=>pay.saveSettlementDestination(owner,{id:profile.id,version:0,destination:dest}))
 const quote=()=>pay.createPayQuote(owner,{amountRial:'1000000',railId:'IRR_BANK'})
 const q=await quote(),key=randomUUID(),future=new Date(Date.now()+3600000).toISOString()
 await h.setPolicy({settlementApprovalThresholdRial:'500000'})
 const input={quoteId:q.id,destination:dest,destinationProfileId:profile.id,destinationVersion:0,scheduledFor:future}
 const scheduled=await pay.requestPaySettlement(owner,input,key)
 assert.equal(scheduled.requiresSecondApproval,true);assert.equal((await account()).withdrawableMinor,before.withdrawableMinor-1000000n)
 assert.equal((await getSnapshot(first,'dashboard-settlements')).scheduled,settlementsBefore.scheduled+1)
 const center = await pay.settlementCenter(owner)
 assert.deepEqual(center.calendar,{items:[{id:scheduled.id,scheduledFor:future,status:'REQUESTED',currency:'IRR',amount:'1000000',overdue:false}],hasMore:false})
 assert.equal(center.balances.find(row=>row.currency==='IRR').availableMinor,(before.withdrawableMinor-1000000n).toString())
 assert.equal((await pay.requestPaySettlement(owner,input,key)).id,scheduled.id)
 await assert.rejects(pay.requestPaySettlement(owner,{...input,scheduledFor:new Date(Date.now()+7200000).toISOString()},key),e=>e.status===409)
 await assert.rejects(pay.decidePaySettlement(first,{id:scheduled.id,version:0,action:'approve'}),e=>e.code==='PAY_SETTLEMENT_SCHEDULED')
 await assert.rejects(db.paySettlement.updateMany({where:{id:scheduled.id,status:'REQUESTED',version:0},data:{approvedById:first.id,firstApprovedAt:new Date(),version:{increment:1}}}))
 await assert.rejects(db.$transaction(async tx=>{
  await tx.$executeRaw`SET LOCAL TIME ZONE 'Asia/Tehran'`
  return tx.paySettlement.updateMany({where:{id:scheduled.id,status:'REQUESTED',version:0},
   data:{approvedById:first.id,firstApprovedAt:new Date(),version:{increment:1}}})
 }),e=>e.message.includes('scheduled settlement is not due'))
 await pay.saveSettlementDestination(owner,{id:profile.id,version:0,label:'Renamed'})
 assert.equal((await db.paySettlement.findUniqueOrThrow({where:{id:scheduled.id}})).destinationLabel,'Synthetic bank')
 await assert.rejects(db.paySettlement.updateMany({where:{id:scheduled.id,status:'REQUESTED'},data:{scheduledFor:null,version:{increment:1}}}))
 await pay.decidePaySettlement(first,{id:scheduled.id,version:0,action:'reject',reason:'Synthetic scheduled cancellation'})
 await assert.rejects(pay.decidePaySettlement(first,{id:scheduled.id,version:0,action:'reject',reason:'Duplicate'}))
 assert.equal((await account()).withdrawableMinor,before.withdrawableMinor)
 assert.equal(await db.walletTx.count({where:{userId:owner.id,type:'PAY_RELEASE'}}),1)
 assert.deepEqual((await pay.settlementCenter(owner)).calendar.items,[])
 const make=async()=>pay.requestPaySettlement(owner,{quoteId:(await quote()).id,destination:dest},randomUUID())
 const dual=await make();await assert.rejects(pay.decidePaySettlement(owner,{id:dual.id,version:0,action:'approve'}),e=>e.status===403)
 const results=await Promise.allSettled([pay.decidePaySettlement(first,{id:dual.id,version:0,action:'approve'}),pay.decidePaySettlement(second,{id:dual.id,version:0,action:'approve'})])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 const once=await db.paySettlement.findUniqueOrThrow({where:{id:dual.id}});assert.equal(once.status,'REQUESTED');assert.equal(once.version,1)
 const winner=once.approvedById===first.id?first:second,reviewer=winner.id===first.id?second:first
 await assert.rejects(pay.decidePaySettlement(winner,{id:dual.id,version:1,action:'approve'}),e=>e.code==='PAY_SECOND_REVIEWER_REQUIRED')
 await assert.rejects(db.paySettlement.updateMany({where:{id:dual.id,status:'REQUESTED',version:1},data:{status:'APPROVED',secondApprovedById:winner.id,secondApprovedAt:new Date(),version:{increment:1}}}))
 await h.setPolicy({settlementApprovalThresholdRial:'0'})
 const approved=await pay.decidePaySettlement(reviewer,{id:dual.id,version:1,action:'approve'});assert.equal(approved.status,'APPROVED');assert.equal(approved.requiresSecondApproval,true)
 await pay.decidePaySettlement(first,{id:dual.id,version:2,action:'paid',reference:'CENTERTRANSFER001'})
 await assert.rejects(pay.decidePaySettlement(first,{id:dual.id,version:2,action:'paid',reference:'CENTERTRANSFER001'}))
 const receipt=await pay.settlementReceipt(owner,dual.id);assert(receipt.html.includes('رسید ثبت انتقال وجه'));assert(receipt.html.includes('CENTERTRANSFER001'));assert.equal(receipt.settlement.secondApprovedById,reviewer.id)
 await assert.rejects(pay.settlementReceipt(other,dual.id),e=>e.status===404)
 const ordinary=await make();assert.equal(ordinary.requiresSecondApproval,false);assert.equal((await pay.decidePaySettlement(first,{id:ordinary.id,action:'approve'})).status,'APPROVED')
 const b1=await make(),b2=await make();const batch=await pay.decideSettlementBatch(first,{action:'approve',items:[{id:b1.id,version:0},{id:b2.id,version:123}]});assert.equal(batch.items[0].ok,true);assert.equal(batch.items[1].ok,false)
 await assert.rejects(pay.decideSettlementBatch(first,{action:'approve',items:[{id:b1.id,version:0},{id:b1.id,version:0}]}))
 await assert.rejects(pay.decideSettlementBatch(first,{action:'paid',items:[{id:b1.id,version:1}]}))
 const queue=await pay.settlementQueue(first,new URLSearchParams('phase=approved'));assert(queue.items.some(x=>x.id===b1.id));assert(queue.counts.approved>=2)
 const snapshot=await getSnapshot(first,'dashboard-settlements')
 assert.deepEqual(Object.keys(snapshot).sort(),['approved','asOf','due','memberId','paidRecordedToday','rejectedToday','scheduled'])
 for(const key of ['approved','due','scheduled'])assert.equal(snapshot[key],queue.counts[key])
 assert.equal(snapshot.paidRecordedToday,settlementsBefore.paidRecordedToday+1)
 assert.equal(snapshot.rejectedToday,settlementsBefore.rejectedToday+1)
 assert((await pay.settlementCenter(owner)).destinations.some(d=>d.id===profile.id&&d.label==='Renamed'))
 const report=await pay.payFinancialReport(owner,'merchant',new URLSearchParams())
 assert.deepEqual(Object.fromEntries(report.settlements.map(row=>[row.status,[row.count,row.sourceAmount]])),{
  APPROVED:[2,'2000000'],PAID:[1,'1000000'],REJECTED:[1,'1000000'],REQUESTED:[1,'1000000'],
 })
 assert.deepEqual(report.closing.find(row=>row.currency==='IRR'),{currency:'IRR',credited:'100000000',paid:'1000000',difference:'99000000'})
 const otherMerchant = await db.payMerchant.create({ data: { id: randomUUID(), userId: other.id, name: 'Another merchant', website: 'https://other.invalid', status: 'ACTIVE' } })
 try {
  assert.deepEqual((await pay.settlementCenter(other)).calendar.items,[])
  const isolated = await pay.payFinancialReport(other,'merchant',new URLSearchParams())
  assert.deepEqual(isolated.settlements,[])
  assert.equal(isolated.totals.paidCount,0)
  assert.equal(isolated.closing.find(row=>row.currency==='IRR').paid,'0')
 } finally { await db.payMerchant.delete({ where: { id: otherMerchant.id } }) }
 const financePath='/api/admin/finance?view=dashboard'
 const financeBefore=await financeGet(staffRequest(first,financePath))
 assert.equal(financeBefore.status,200)
 assert.equal(financeBefore.headers.get('cache-control'),'private, no-store')
 assert.equal((await financeBefore.json()).memberId,first.id)
 const now=new Date('2098-02-07T11:30:00+03:30'),day=tehranDay(now)
 const invoicePrefix=h.stamp+'-dashboard-sales-'
 const role=await db.role.create({data:{name:invoicePrefix,permissions:'mobocom-pay.settle'}})
 try {
  await db.user.update({where:{id:second.id},data:{roleId:role.id}})
  assert.equal((await payDashboard(second,'dashboard-payments')).status,403)
  await getSnapshot(second,'dashboard-settlements')
  assert.equal((await financeGet(staffRequest(second,financePath))).status,403)
  await db.role.update({where:{id:role.id},data:{permissions:'finance.manage'}})
  assert.equal((await financeGet(staffRequest(second,financePath))).status,200)
  assert.equal((await payDashboard(second,'dashboard-payments')).status,403)
  assert.equal((await payDashboard(second,'dashboard-settlements')).status,403)
  assert.equal((await payDashboard(owner,'dashboard-settlements')).status,403)
  assert.equal((await financeGet(staffRequest(owner,financePath))).status,403)
  assert.equal((await payDashboard(null,'dashboard-payments')).status,401)
  await h.put('extension.mobocom-pay.state.v1','{"enabled":false,"settings":{}}')
  assert.equal((await payDashboard(first,'dashboard-settlements')).status,404)
  assert.equal((await financeGet(staffRequest(first,financePath))).status,200)
  const entries=[
   ['00:00:00','BILLING','PAID','IRR',9007199254740993n,1],
   ['08:15:00','BILLING','PAID','USD',200n,0],
   ['09:00:00','BILLING','PAID','USD',0n,0.35],
   ['11:30:00','BILLING','PAID','USD',0n,0.01],
   ['11:30:01','BILLING','PAID','USD',100n,0],
   ['09:00:00','WALLET_TOPUP','PAID','USD',300n,0],
   ['09:00:00','BILLING','REFUNDED','USD',400n,0],
  ]
  await db.invoice.createMany({data:entries.map(([at,kind,status,currency,totalMinor,total],i)=>({
   number:invoicePrefix+i,userId:owner.id,kind,status,currency,totalMinor,total,paidAt:new Date(day+'T'+at+'+03:30'),
  })).concat({number:invoicePrefix+'previous',userId:owner.id,kind:'BILLING',status:'PAID',currency:'USD',totalMinor:300n,total:0,paidAt:new Date('2098-02-06T23:59:59+03:30')})})
  const sales=await dashboardSales(first.id,now)
  assert.deepEqual(sales,{memberId:first.id,asOf:now.toISOString(),currencies:[
   {currency:'IRR',count:1,totalMinor:'9007199254740993'},{currency:'USD',count:3,totalMinor:'236'},
  ]})
 } finally {
  await db.invoice.deleteMany({where:{number:{startsWith:invoicePrefix},userId:owner.id}})
  await db.user.update({where:{id:second.id},data:{roleId:null}})
  await db.role.delete({where:{id:role.id}})
 }
 assert.equal(h.calls.length,0)
 console.log('Admin finance dashboard PASS: live Pay queues and recorded resolutions, permission isolation, disabled Pay, private response, exact currencies, legacy invoices and Tehran window')
 console.log('Settlement center PASS: schedule reservation/replay/reject, immutable profiles/policies, concurrent independent dual approval and SQL denial, legacy single approval, bounded batch outcomes and private paid receipt')
 }finally{await h.cleanup()}})().catch(e=>{console.error(e.stack);process.exitCode=1})
