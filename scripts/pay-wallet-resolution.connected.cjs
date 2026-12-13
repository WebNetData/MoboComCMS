const assert=require('node:assert/strict'),{randomUUID,randomBytes,createHash}=require('node:crypto'),{NextRequest}=require('next/server')
async function main(){
 const f=await require('./pay-center.fixture.cjs')('wallet-resolution'),{db,pay,load,actors:[admin,,owner],merchant,bank,gateway}=f
 const made=[],uploadedImages=[];let terminal
 try{
  terminal=await pay.createTerminal(owner,{name:'Wallet-only synthetic bot',channelType:'BOT',returnUrl:'https://merchant.invalid/return'})
  const config={terminalId:terminal.id,version:0,callbackUrl:'https://merchant.invalid/api/payment',callbackToken:'synthetic-wallet-only-secret',ackPolicy:'JSON_OK',responseMode:'URL',active:true,walletProfile:'MIRZA_WALLET_V1'}
  let mode='capability',walletSends=0,serviceSends=0
  f.setTransport(async(url,raw)=>{
   const body=JSON.parse(raw)
   if(body.actions==='wallet_credit_capabilities_v1')return{status:200,body:JSON.stringify({version:1,profile:mode==='wrong-profile'?'CIRO_WALLET_V1':'MIRZA_WALLET_V1',wallet_only:true,idempotency:true,status_query:true,currency:'IRR',service_guard:true})}
   if(body.actions==='custom_payment_verify'){serviceSends++;throw Error('Purchase command forbidden')}
   if(body.actions==='wallet_credit_v1'||body.actions==='wallet_credit_status_v1'){
    walletSends++;assert.equal(url,'https://merchant.invalid/api/mobocom-pay-wallet.php')
    if(mode==='timeout')throw Error('Synthetic response lost')
    return{status:200,body:JSON.stringify({version:1,delivery_id:body.delivery_id,order_id:body.order_id,user_id:body.user_id,credit_amount_rial:body.credit_amount_rial,currency:'IRR',status:mode==='not-found'?'not_found':'credited',service_delivered:mode==='bad-proof'})}
   }
   throw Error('Unexpected outbound action')
  })
  mode='wrong-profile';await assert.rejects(pay.saveBotIntegration(owner,config),e=>e.code==='BOT_WALLET_CAPABILITY_REQUIRED')
  assert.equal(await db.payBotIntegration.count({where:{terminalId:terminal.id}}),0)
  mode='capability';let saved=await pay.saveBotIntegration(owner,config)
  assert.equal(saved.integration.walletReady,true)
  const billing=load('src/modules/billing/server/billing.ts')
  async function pending({legacy=false,share=0,automatic=false,uploadAmount,type='purchase'}={}){
   await db.payMerchant.update({where:{id:merchant.id},data:{feeBps:200,flatFeeMinor:0n,feeCapMinor:0n,customerFeeShareBps:share}})
   const order='wallet-'+randomUUID(),input={api_key:saved.token,amount:75000,order_id:order,user_id:'123456789',type}
   const result=await pay.createBotPayment(new NextRequest('https://mobocom.invalid/api/v1/pay/bot/'+saved.integration.id),saved.integration.id,input)
   let id=new URL(result.url).pathname.split('/').pop(),p=await db.payPayment.findUniqueOrThrow({where:{id}})
   // Insert a legacy-shaped request; never remove a snapshot from a stored row.
   if(legacy){const originalBot=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:id}});id=randomBytes(24).toString('base64url');p=await db.payPayment.create({data:{...p,id,externalId:'legacy.'+p.externalId,idempotencyKey:'legacy.'+p.idempotencyKey,fingerprint:createHash('sha256').update(id).digest('hex'),feePolicyJson:''}});await db.payBotDelivery.create({data:{...originalBot,id:randomUUID(),paymentId:id}})}
   let quote,payerRequest
   if(automatic){const secret=randomBytes(32).toString('base64url'),cipher=load('src/modules/providers/server/panel-credentials.ts').encryptPanelCredential;await db.payPayment.update({where:{id},data:{payerVerifiedAt:new Date(),payerSessionHash:createHash('sha256').update(secret).digest('hex'),payerSessionExpiresAt:new Date(Date.now()+3600000),payerPhoneCiphertext:cipher('+989120000000'),payerPhoneLast4:'0000'}});const payer=new NextRequest('https://mobocom.invalid/pay/'+id,{headers:{cookie:'pay_payer_'+id+'='+secret}});const started=await pay.startPayGateway(payer,id,{gatewayRef:'db:'+gateway.id});quote=await db.payBaleCollection.findUniqueOrThrow({where:{activeInvoiceId:started.invoiceId}});await pay.changeBaleCheckout(quote.id,payer,'accept');payerRequest=payer}
   const manualSecret=createHash('sha256').update(id).digest('base64url')
   let {invoice,receipt}=await db.$transaction(async tx=>{
    const invoice=quote?await tx.invoice.findUniqueOrThrow({where:{id:quote.invoiceId}}):await billing.createInvoiceForOrder({userId:null,kind:'PAY_COLLECTION',currency:'IRR',subtotal:p.totalMinor.toString(),gatewayId:gateway.id},tx)
    if(!quote)await tx.payPayment.updateMany({where:{id,status:'PENDING',invoiceId:null},data:{invoiceId:invoice.id,payerVerifiedAt:new Date(),payerSessionHash:createHash('sha256').update(manualSecret).digest('hex'),payerSessionExpiresAt:new Date(Date.now()+3600000),payerPhoneCiphertext:load('src/modules/providers/server/panel-credentials.ts').encryptPanelCredential('+989120000000'),payerPhoneLast4:'0000',gatewayAttemptStatus:'READY',gatewayAttemptRef:'db:'+gateway.id,gatewayAttemptProvider:'CARD_TRANSFER'}})
    if(uploadAmount!==undefined)return{invoice,receipt:null}
    const receipt=await tx.paymentReceipt.create({data:{invoiceId:invoice.id,userId:null,bankAccountId:bank.id,amountMinor:p.totalMinor,currency:'IRR',image:randomUUID()+'.png',imageType:'image/png',payerName:'Synthetic payer'}})
    if(quote)await tx.payBaleCollection.update({where:{id:quote.id},data:{status:'UNDER_REVIEW',receiptId:receipt.id,receiptAmountRial:quote.principalRial}})
    return{invoice,receipt}
   })
   if(uploadAmount!==undefined){
    const form=new FormData();form.set('payerName','Synthetic receipt payer');form.set('paidAmountRial',uploadAmount)
    form.set('image',new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6zvUAAAAASUVORK5CYII=','base64')],'receipt.png',{type:'image/png'}))
    const request=new NextRequest('https://mobocom.invalid/api/pay/checkout/'+id+'/receipt',{method:'POST',headers:{origin:'https://mobocom.invalid',cookie:payerRequest?.headers.get('cookie')||'pay_payer_'+id+'='+manualSecret},body:form})
    await pay.submitPayReceipt(request,id)
    receipt=await db.paymentReceipt.findFirstOrThrow({where:{invoiceId:invoice.id}})
    uploadedImages.push(receipt.image)
   }
   made.push({id,invoiceId:invoice.id,receiptId:receipt.id})
   return {id,p,receipt,quote,payerCookie:payerRequest?.headers.get('cookie')||'pay_payer_'+id+'='+manualSecret,invoiceId:invoice.id,input:{receiptId:receipt.id,receivedRial:'740000',trackingCode:'WR'+randomUUID().replaceAll('-','').slice(0,20),note:'Synthetic bank statement verified'}}
  }
  for(const share of[0,5000,10000]){
   const fixture=await pending({share})
   if(share===0)await db.payPayment.update({where:{id:fixture.id},data:{payerAccountId:f.actors[3].id}})
   const before=await db.payPayment.findUniqueOrThrow({where:{id:fixture.id}})
   await assert.rejects(pay.previewWalletResolution(owner,fixture.input),e=>e.status===403)
   await assert.rejects(pay.previewWalletResolution({...admin,machine:true},fixture.input),e=>e.status===403)
   for(const receivedRial of['0','740001','750000','760000'])await assert.rejects(async()=>pay.previewWalletResolution(admin,{...fixture.input,receivedRial}))
   const preview=await pay.previewWalletResolution(admin,fixture.input)
   assert.equal(preview.feeRial,'14800');assert.equal(preview.merchantCreditRial,'725200')
   assert.equal(preview.customerCreditRial,share===0?'740000':share===5000?'732600':'725200')
   assert.equal(preview.feePolicyOrigin,'PAYMENT')
   await db.payMerchant.update({where:{id:merchant.id},data:{feeBps:1000,customerFeeShareBps:10000}})
   assert.deepEqual(await pay.previewWalletResolution(admin,fixture.input),preview,'new policy cannot rewrite a saved request')
   const body={...fixture.input,previewHash:preview.previewHash,confirmed:true}
   const results=await Promise.all([pay.confirmWalletResolution(admin,body),pay.confirmWalletResolution(admin,body)])
   assert.equal(results[0].settlementPaymentId,results[1].settlementPaymentId)
   await assert.rejects(pay.confirmWalletResolution(admin,{...body,receivedRial:'730000'}),e=>e.status===409)
   const original=await db.payPayment.findUniqueOrThrow({where:{id:fixture.id}}),child=await db.payPayment.findUniqueOrThrow({where:{id:results[0].settlementPaymentId}})
   assert.equal(original.status,'CANCELLED');assert.equal(original.walletTxId,null);assert.equal(original.totalMinor,before.totalMinor);assert.equal(original.amountMinor,before.amountMinor)
   assert.equal((await db.invoice.findUniqueOrThrow({where:{id:fixture.invoiceId}})).status,'VOID')
   assert.equal((await db.paymentReceipt.findUniqueOrThrow({where:{id:fixture.receipt.id}})).amountMinor,before.totalMinor)
   assert.equal(child.status,'PAID');assert.equal(child.totalMinor,740000n);assert.equal(child.netMinor,725200n)
   assert.equal(await db.payment.count({where:{invoiceId:child.invoiceId,status:'CONFIRMED',amountMinor:740000n}}),1)
   assert.equal(await db.payWebhookDelivery.count({where:{paymentId:child.id}}),0,'never publish purchase success for redirected money')
   assert.equal(load('src/modules/billing/server/pay/refunds.ts').eligibleForRefundRequest(child),false)
   await assert.rejects(db.payRefundRequest.create({data:{id:randomUUID(),paymentId:child.id,reason:'Synthetic forbidden wallet refund'}}))
   if(share===0)await assert.rejects(load('src/modules/billing/server/pay/refunds.ts').requestPayRefund(f.actors[3].req,{paymentId:child.id,reason:'Synthetic external wallet refund'}),e=>e.code==='BOT_WALLET_REVERSAL_REQUIRED')
   const delivery=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:child.id}})
   assert.equal(delivery.deliveryAction,'WALLET_ONLY');assert.equal(JSON.parse(delivery.walletPayload).order_id,fixture.p.externalId)
   mode='bad-proof';await pay.deliverBotPayment({deliveryId:delivery.id})
   let current=await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}});assert.equal(current.status,'UNKNOWN')
   await assert.rejects(pay.recoverBotDelivery(owner,{id:delivery.id,version:current.version,action:'confirm',confirmed:true}),e=>e.status===409)
   if(share===5000){mode='not-found';await pay.deliverBotPayment({deliveryId:delivery.id,statusVersion:current.version});current=await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}});assert.equal(current.status,'QUEUED');mode='credited';await pay.deliverBotPayment({deliveryId:delivery.id})}
   else{mode='credited';await pay.deliverBotPayment({deliveryId:delivery.id,statusVersion:current.version})}
   current=await db.payBotDelivery.findUniqueOrThrow({where:{id:delivery.id}});assert.equal(current.status,'SENT')
   const sends=walletSends;await pay.deliverBotPayment({deliveryId:delivery.id});assert.equal(walletSends,sends)
   assert.equal((await db.walletTx.findUniqueOrThrow({where:{id:child.walletTxId}})).amountMinor,725200n)
   await assert.rejects(db.payWalletResolution.update({where:{originalPaymentId:original.id},data:{receivedRial:730000n}}))
   await assert.rejects(db.payPayment.update({where:{id:original.id},data:{walletOnlyResolved:false}}))
  }
  assert.equal(serviceSends,0)
  const legacy=await pending({legacy:true}),oldPreview=await pay.previewWalletResolution(admin,legacy.input)
  assert.equal(oldPreview.feePolicyOrigin,'CURRENT_REVIEW')
  await assert.rejects(async()=>pay.confirmWalletResolution(admin,{...legacy.input,previewHash:oldPreview.previewHash,confirmed:true}),e=>e.status===422)
  await db.payMerchant.update({where:{id:merchant.id},data:{feeBps:1000}})
  await assert.rejects(pay.confirmWalletResolution(admin,{...legacy.input,previewHash:oldPreview.previewHash,confirmed:true,acceptCurrentFeePolicy:true}),e=>e.status===409)
  const freshPreview=await pay.previewWalletResolution(admin,legacy.input)
  assert.equal(freshPreview.feeRial,'74000')
  await pay.confirmWalletResolution(admin,{...legacy.input,previewHash:freshPreview.previewHash,confirmed:true,acceptCurrentFeePolicy:true})
  assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:legacy.id}})).feePolicyJson,'','legacy history remains unchanged')
  const rollback=await pending(),rollbackPreview=await pay.previewWalletResolution(admin,rollback.input)
  f.setAuditFault(true)
  await assert.rejects(pay.confirmWalletResolution(admin,{...rollback.input,previewHash:rollbackPreview.previewHash,confirmed:true}))
  f.setAuditFault(false)
  assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:rollback.id}})).status,'PENDING')
  assert.equal((await db.paymentReceipt.findUniqueOrThrow({where:{id:rollback.receipt.id}})).status,'PENDING')
  assert.equal(await db.payWalletResolution.count({where:{originalPaymentId:rollback.id}}),0)
  const raced=await pending(),racePreview=await pay.previewWalletResolution(admin,raced.input)
  const race=await Promise.allSettled([pay.confirmWalletResolution(admin,{...raced.input,previewHash:racePreview.previewHash,confirmed:true}),pay.reviewPayReceipt(admin,{id:raced.receipt.id,action:'approve',note:'Synthetic full approval competing claim',trackingCode:raced.input.trackingCode})])
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1,'ordinary approval and wallet disposition cannot both settle')
  const resolutions=await db.payWalletResolution.count({where:{originalPaymentId:raced.id}}),racedRow=await db.payPayment.findUniqueOrThrow({where:{id:raced.id}})
  assert.equal(racedRow.status,resolutions?'CANCELLED':'PAID')
  const invalid=await pending()
  await assert.rejects(db.payPayment.update({where:{id:invalid.id},data:{status:'CANCELLED',walletOnlyResolved:true}}),'SQL rejects cancellation without settlement proof')
  const {payAdminHttp}=load('src/modules/billing/server/http/pay.ts')
  const foreign=await payAdminHttp(new NextRequest('https://mobocom.invalid/api/admin/mobocom-pay/wallet-resolution-preview',{method:'POST',headers:{...Object.fromEntries(admin.req.headers),origin:'https://foreign.invalid','content-type':'application/json'},body:JSON.stringify(invalid.input)}),{params:Promise.resolve({resource:'wallet-resolution-preview'})})
  assert.equal(foreign.status,403)
  await db.bankAccount.update({where:{id:bank.id},data:{accountNumber:'5900900000002',cardNumber:'7777777777777792'}})
  await db.gateway.update({where:{id:gateway.id},data:{config:JSON.stringify({autoVerify:true,autoBankAccountId:bank.id})}})
  await f.setPolicy({bale:{...f.policy.defaults().bale,enabled:true}})
  await db.payMerchant.update({where:{id:merchant.id},data:{baleAllowed:true}});await db.payTerminal.update({where:{id:terminal.id},data:{baleEnabled:true}})
  const savedSource=await pay.saveSmsSource(admin,{label:f.stamp,bankAccountId:bank.id,template:{bankCode:'bankmeli',sender:'bankmeli',creditTemplate:'CREDIT {amount} {account}',debitTemplate:'DEBIT {amount} {account}',unit:'IRR',calendar:'GREGORIAN'},format:'FORWARDER_V1',active:true,verified:true});const source=savedSource.source
  const auto=await pending({automatic:true}),autoPreview=await pay.previewWalletResolution(admin,auto.input)
  await pay.confirmWalletResolution(admin,{...auto.input,previewHash:autoPreview.previewHash,confirmed:true})
  const finalQuote=await db.payBaleCollection.findUniqueOrThrow({where:{id:auto.quote.id}})
  assert.equal(finalQuote.status,'REVIEW');assert.equal(finalQuote.activeInvoiceId,null)
  for(const field of['dueMinor','principalRial','adjustmentRial','collectedRial','policyRevision'])assert.equal(finalQuote[field],auto.quote[field],'original automatic quote is retained')
  await assert.rejects(pay.reviewPayReceipt(admin,{id:auto.receipt.id,action:'approve',note:'Cannot settle original again',trackingCode:auto.input.trackingCode}),e=>e.status===409)
  const oldBridge=await pending({type:'balance_increase',share:10000})
  const fullV1Input={...oldBridge.input,resolutionMode:'FULL_WALLET',receivedRial:'404410'}
  await assert.rejects(pay.previewWalletResolution(admin,{...fullV1Input,receivedRial:'900000'}),e=>e.code==='BOT_WALLET_V2_REQUIRED')
  const fullV1Preview=await pay.previewWalletResolution(admin,fullV1Input)
  const fullV1Result=await pay.confirmWalletResolution(admin,{...fullV1Input,previewHash:fullV1Preview.previewHash,confirmed:true})
  assert.equal(fullV1Result.customerCreditRial,'404410')
  mode='credited'
  await pay.deliverBotPayment({deliveryId:fullV1Result.deliveryId})
  assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:fullV1Result.deliveryId}})).status,'SENT')
  // V2 overpayment: original paid + surplus child OR cancelled + full-gross child.
  f.setTransport(async(url,raw)=>{
   const body=JSON.parse(raw)
   if(body.actions==='wallet_credit_capabilities_v2')return{status:200,body:JSON.stringify({version:2,profile:'MIRZA_WALLET_V2',wallet_only:true,idempotency:true,status_query:true,currency:'IRR',service_guard:true,surplus_after_paid:true})}
   if(body.actions==='custom_payment_verify'){serviceSends++;return{status:200,body:JSON.stringify({ok:true})}}
   assert(['wallet_credit_v2','wallet_credit_status_v2'].includes(body.actions));walletSends++
   return{status:200,body:JSON.stringify({version:2,delivery_id:body.delivery_id,order_id:body.order_id,user_id:body.user_id,credit_amount_rial:body.credit_amount_rial,currency:'IRR',status:mode==='not-found'?'not_found':'credited',disposition:body.disposition,order_paid:mode==='bad-proof'?! (body.disposition==='SURPLUS'):body.disposition==='SURPLUS'})}
  })
  const token=saved.token
  const v2=await pay.saveBotIntegration(owner,{...config,version:saved.integration.version,walletProfile:'MIRZA_WALLET_V2',callbackToken:undefined})
  saved={...v2,token}
  for(const [type,receivedRial] of [['balance_increase','40440'],['purchase','900000'],['renewal','750000']]){
   const item=await pending({type,share:10000,automatic:type!=='purchase'})
   const input={...item.input,receivedRial,resolutionMode:'FULL_WALLET'}
   const card=(await pay.payReceipts(admin,[item.receipt.id])).items[0]
   assert.equal(card.canWalletResolve,true)
   assert.equal(card.botTopUp,type==='balance_increase')
   assert.equal(card.payerPhone,'+989120000000')
   if(type==='balance_increase'){
    const limited=f.actors[1]
    const role=await db.role.create({data:{name:'pay-review-'+randomUUID(),permissions:'mobocom-pay.manage'}})
    try{
     await db.user.update({where:{id:limited.id},data:{roleId:role.id}})
     const masked=(await pay.payReceipts(limited,[item.receipt.id])).items[0]
     assert.equal(masked.phoneLast4,'0000')
     assert(!JSON.stringify(masked).includes('+989120000000'))
     assert.equal(masked.payerPhone,undefined)
    }finally{
     await db.user.update({where:{id:limited.id},data:{roleId:null}})
     await db.role.delete({where:{id:role.id}})
    }
   }
   await assert.rejects(async()=>pay.previewWalletResolution(admin,{...input,userId:'99999',customerCreditRial:'999990'}),e=>e.status===422)
   await assert.rejects(pay.previewWalletResolution(owner,input),e=>e.status===403)
   await assert.rejects(pay.previewWalletResolution(admin,{...input,receivedRial:'40441'}),e=>e.status===422)
   await assert.rejects(pay.previewWalletResolution(admin,{...input,receivedRial:String(item.quote?.collectedRial??item.p.totalMinor)}),e=>e.status===422)
   if(type==='balance_increase')await assert.rejects(pay.previewWalletResolution(admin,{...input,receivedRial:'900000',resolutionMode:'SERVICE_SURPLUS'}))
   const preview=await pay.previewWalletResolution(admin,input)
   assert.equal(preview.customerCreditRial,receivedRial)
   assert.equal(preview.serviceAmountRial,'0')
   assert.equal(BigInt(preview.merchantCreditRial)+BigInt(preview.feeRial),BigInt(receivedRial))
   const body={...input,confirmed:true,previewHash:preview.previewHash}
   await assert.rejects(pay.confirmWalletResolution(admin,{...body,receivedRial:'920000'}))
   const [first,second]=await Promise.all([pay.confirmWalletResolution(admin,body),pay.confirmWalletResolution(admin,body)])
   assert.equal(first.deliveryId,second.deliveryId)
   assert.equal(first.customerCreditRial,receivedRial)
   const delivery=await db.payBotDelivery.findUniqueOrThrow({where:{id:first.deliveryId}})
   const payload=JSON.parse(delivery.walletPayload)
   assert.equal(payload.user_id,'123456789')
   assert.equal(payload.credit_amount_rial,receivedRial)
   assert.equal(payload.disposition,'ALL_WALLET')
   const sendsBefore=walletSends
   await pay.deliverBotPayment({deliveryId:first.deliveryId})
   await pay.deliverBotPayment({deliveryId:second.deliveryId})
   assert.equal(walletSends,sendsBefore+1)
   assert.equal(serviceSends,0)
   assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:first.deliveryId}})).status,'SENT')
   assert.equal((await pay.payReceipts(admin,[item.receipt.id])).items[0].payerPhone,undefined)
   assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:item.id}})).status,'BLOCKED')
   assert.equal((await db.invoice.findUniqueOrThrow({where:{id:item.invoiceId}})).status,'VOID')
   await assert.rejects(pay.reviewPayReceipt(admin,{id:item.receipt.id,action:'approve',trackingCode:input.trackingCode}))
   assert.equal(await db.payWalletResolution.count({where:{originalPaymentId:item.id}}),1)
  }
  for(const resolutionMode of ['OVERPAID_WALLET','SERVICE_SURPLUS'])for(const share of[0,5000,10000]){
   const item=await pending({share,automatic:share===5000}),input={...item.input,receivedRial:'900000',resolutionMode}
   const before=await db.payPayment.findUniqueOrThrow({where:{id:item.id}})
   const preview=await pay.previewWalletResolution(admin,input)
   const a=item.quote?.adjustmentRial??0n,F=18000n,C=F*BigInt(share)/10000n,service=resolutionMode==='SERVICE_SURPLUS'
   const D=(900000n-C-a-(service?750000n:0n))%10n
   assert.equal(preview.feeRial,(F+a+D).toString());assert.equal(preview.collectionAdjustmentRial,a.toString())
   assert.equal(preview.customerCreditRial,(900000n-C-a-D-(service?750000n:0n)).toString())
   const body={...input,previewHash:preview.previewHash,confirmed:true}
   const [one,two]=await Promise.all([pay.confirmWalletResolution(admin,body),pay.confirmWalletResolution(admin,body)])
   assert.equal(one.settlementPaymentId,two.settlementPaymentId)
   await assert.rejects(pay.confirmWalletResolution(admin,{...body,resolutionMode:service?'OVERPAID_WALLET':'SERVICE_SURPLUS'}),e=>e.status===409)
   const original=await db.payPayment.findUniqueOrThrow({where:{id:item.id}}),child=await db.payPayment.findUniqueOrThrow({where:{id:one.settlementPaymentId}})
   for(const k of['amountMinor','totalMinor','feeMinor','netMinor','feePolicyJson'])assert.equal(original[k],before[k],'original monetary history retained')
   assert.equal(original.status,service?'PAID':'CANCELLED');assert.equal(child.status,'PAID')
   assert.equal((service?original.totalMinor:0n)+child.totalMinor,900000n)
   assert.equal((service?original.netMinor:0n)+child.netMinor,900000n-F-a-D)
   assert.equal(child.amountMinor,BigInt(preview.customerCreditRial))
   const journals=await db.payment.aggregate({where:{invoiceId:{in:[...(service?[original.invoiceId]:[]),child.invoiceId]},status:'CONFIRMED'},_sum:{amountMinor:true}})
   assert.equal(journals._sum.amountMinor,900000n,'one deposit gross across canonical documents')
   assert.equal(await db.payWebhookDelivery.count({where:{paymentId:child.id}}),0)
   const childDelivery=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:child.id}})
   assert.equal(childDelivery.status,service?'WAITING':'QUEUED')
   const beforeSends=walletSends
   if(service){await pay.deliverBotPayment({deliveryId:childDelivery.id});assert.equal(walletSends,beforeSends,'surplus never sent before original acknowledgement');const order=await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:item.id}});await pay.deliverBotPayment({deliveryId:order.id});assert.equal((await db.payBotDelivery.findUniqueOrThrow({where:{id:childDelivery.id}})).status,'QUEUED')}
   mode='bad-proof';await pay.deliverBotPayment({deliveryId:childDelivery.id});let cd=await db.payBotDelivery.findUniqueOrThrow({where:{id:childDelivery.id}});assert.equal(cd.status,'UNKNOWN')
   mode='credited';await pay.deliverBotPayment({deliveryId:cd.id,statusVersion:cd.version});cd=await db.payBotDelivery.findUniqueOrThrow({where:{id:cd.id}});assert.equal(cd.status,'SENT')
   await assert.rejects(db.payWalletResolution.update({where:{originalPaymentId:item.id},data:{resolutionMode:'UNDERPAID_WALLET'}}))
   await assert.rejects(db.payRefundRequest.create({data:{id:randomUUID(),paymentId:child.id,reason:'Cannot refund external wallet'}}))
   if(item.quote){const q=await db.payBaleCollection.findUniqueOrThrow({where:{id:item.quote.id}});assert.equal(q.activeInvoiceId,null);assert.equal(q.collectedRial,item.quote.collectedRial);assert.equal(q.adjustmentRial,a)}
  }
  const rollbackOver=await pending(),ri={...rollbackOver.input,receivedRial:'900000',resolutionMode:'SERVICE_SURPLUS'},rp=await pay.previewWalletResolution(admin,ri)
  f.setAuditFault(true);await assert.rejects(pay.confirmWalletResolution(admin,{...ri,previewHash:rp.previewHash,confirmed:true}));f.setAuditFault(false)
  assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:rollbackOver.id}})).status,'PENDING');assert.equal(await db.payWalletResolution.count({where:{originalPaymentId:rollbackOver.id}}),0)
  const conflict=await pending(),ci={...conflict.input,receivedRial:'900000'},cp1=await pay.previewWalletResolution(admin,{...ci,resolutionMode:'SERVICE_SURPLUS'}),cp2=await pay.previewWalletResolution(admin,{...ci,resolutionMode:'OVERPAID_WALLET'})
  const choices=await Promise.allSettled([pay.confirmWalletResolution(admin,{...ci,resolutionMode:'SERVICE_SURPLUS',previewHash:cp1.previewHash,confirmed:true}),pay.confirmWalletResolution(admin,{...ci,resolutionMode:'OVERPAID_WALLET',previewHash:cp2.previewHash,confirmed:true})])
  assert.equal(choices.filter(x=>x.status==='fulfilled').length,1,'conflicting financial dispositions cannot both win')
  const choice=await db.payWalletResolution.findUniqueOrThrow({where:{originalPaymentId:conflict.id}})
  const cchild=await db.payPayment.findUniqueOrThrow({where:{id:choice.settlementPaymentId}})
  await assert.rejects(db.$executeRawUnsafe('UPDATE "PayPayment" SET "feeMinor"="feeMinor"+1,"netMinor"="netMinor"-1,"creditMinor"="creditMinor"-1 WHERE id=$1',cchild.id),'SQL refuses altered financial proof')
  const legacyOver=await pending({legacy:true}),li={...legacyOver.input,receivedRial:'900000',resolutionMode:'OVERPAID_WALLET'},lp=await pay.previewWalletResolution(admin,li)
  await assert.rejects(pay.confirmWalletResolution(admin,{...li,previewHash:lp.previewHash,confirmed:true}),e=>e.status===422)
  await pay.confirmWalletResolution(admin,{...li,previewHash:lp.previewHash,confirmed:true,acceptCurrentFeePolicy:true})
  const multipartImages=[]
  for(const automatic of [true,false])for(const amount of ['740000','900000']){
   const uploaded=await pending({automatic,uploadAmount:amount}),r=uploaded.receipt
   multipartImages.push(r.image)
   assert.equal(r.reportedAmountMinor,BigInt(amount));assert.equal(r.amountMinor,uploaded.p.totalMinor)
   assert.equal((await db.invoice.findUniqueOrThrow({where:{id:uploaded.invoiceId}})).status,'UNPAID')
   const view=(await pay.payReceipts(admin,[r.id])).items[0];assert.equal(view.reportedRial,amount)
   await assert.rejects(pay.reviewPayReceipt(admin,{id:r.id,action:'approve',note:'Cannot approve a conflicting actual amount',trackingCode:uploaded.input.trackingCode}),e=>e.status===409)
   await assert.rejects(db.$transaction(async tx=>{await tx.paymentReceipt.updateMany({where:{id:r.id,status:'PENDING'},data:{status:'APPROVED',reviewedBy:admin.id,reviewedAt:new Date(),trackingCode:uploaded.input.trackingCode}});const paid=await billing.markInvoicePaid({invoiceId:uploaded.invoiceId,provider:'CARD_TRANSFER',providerTxnId:uploaded.input.trackingCode,amount:uploaded.p.totalMinor.toString()},tx);assert(paid.ok);assert.equal((await tx.payPayment.findUniqueOrThrow({where:{id:uploaded.id}})).status,'PAID');await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE')}),e=>e.code==='REPORTED_AMOUNT_REVIEW'||/reported discrepancy needs its explicit financial disposition/.test(e.message),'generic canonical approval cannot bypass Pay SQL disposition proof')
   await assert.rejects(db.paymentReceipt.update({where:{id:r.id},data:{reportedAmountMinor:730000n}}))
   await assert.rejects(db.$transaction(async tx=>{
    await tx.paymentReceipt.updateMany({where:{id:r.id,status:'PENDING'},data:{status:'APPROVED',reviewedBy:admin.id,reviewedAt:new Date(),trackingCode:uploaded.input.trackingCode}})
    await tx.invoice.updateMany({where:{id:uploaded.invoiceId,status:'UNPAID'},data:{status:'PAID',paidAt:new Date(),paidAmount:Number(uploaded.p.totalMinor),paidAmountMinor:uploaded.p.totalMinor}})
    const credit=await load('src/modules/wallet/server/wallet.ts').moveWallet({userId:merchant.userId,amount:uploaded.p.creditMinor.toString(),currency:'IRR',type:'PAY_CREDIT',funds:'WITHDRAWABLE',idempotencyKey:'pay-credit:'+uploaded.id},tx);assert(credit.ok&&credit.txId)
    await tx.payment.create({data:{invoiceId:uploaded.invoiceId,provider:'CARD_TRANSFER',providerTxnId:uploaded.input.trackingCode,eventKey:'invoice:'+uploaded.invoiceId+':payment:CARD_TRANSFER:'+uploaded.input.trackingCode,currency:'IRR',amount:Number(uploaded.p.totalMinor),amountMinor:uploaded.p.totalMinor,status:'CONFIRMED',confirmedAt:new Date()}})
    await tx.payPayment.updateMany({where:{id:uploaded.id,status:'PENDING'},data:{status:'PAID',paidAt:new Date(),walletTxId:credit.txId}})
    await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE')
   }),/reported discrepancy needs its explicit financial disposition/,'native SQL rejects complete canonical money rows that skip the discrepancy disposition')
   if(automatic){
    const beforeQuote=await db.payBaleCollection.findUniqueOrThrow({where:{id:uploaded.quote.id}});assert.equal(beforeQuote.receiptAmountRial,BigInt(amount))
    const received=await load('src/modules/billing/server/pay/sms/forwarder.ts').receiveForwardedSms(source.id,Buffer.from(JSON.stringify({sms:'CREDIT '+beforeQuote.collectedRial+' 5900900000002',bank:'bankmeli',token:savedSource.secret})))
    const notice=await db.payBaleNotice.findFirstOrThrow({where:{smsSourceId:source.id,amountMinor:beforeQuote.collectedRial}})
    const result=await load('src/modules/billing/server/pay/bale/collection-match.ts').matchBaleNotice(notice.id)
    assert.equal(result.financialApproval,false);assert.equal(result.code,'REPORTED_AMOUNT_REVIEW')
    assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:uploaded.id}})).status,'PENDING')
   }
   const input={...uploaded.input,receivedRial:amount,resolutionMode:amount==='740000'?'UNDERPAID_WALLET':'OVERPAID_WALLET'}
   const preview=await pay.previewWalletResolution(admin,input),confirmed=await pay.confirmWalletResolution(admin,{...input,previewHash:preview.previewHash,confirmed:true})
   assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:uploaded.id}})).status,'CANCELLED')
   assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:confirmed.settlementPaymentId}})).totalMinor,BigInt(amount))
  }
  const rejected=await pending({uploadAmount:'740000'})
  multipartImages.push(rejected.receipt.image)
  await pay.reviewPayReceipt(admin,{id:rejected.receipt.id,action:'reject',note:'Synthetic mistaken reported deposit rejected'})
  const exactForm=new FormData();exactForm.set('payerName','Synthetic corrected payer');exactForm.set('paidAmountRial',rejected.p.totalMinor.toString());exactForm.set('image',new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6zvUAAAAASUVORK5CYII=','base64')],'receipt.png',{type:'image/png'}))
  await pay.submitPayReceipt(new NextRequest('https://mobocom.invalid/api/pay/checkout/'+rejected.id+'/receipt',{method:'POST',headers:{origin:'https://mobocom.invalid',cookie:rejected.payerCookie},body:exactForm}),rejected.id)
  const exactReceipt=await db.paymentReceipt.findFirstOrThrow({where:{invoiceId:rejected.invoiceId,status:'PENDING'}});made.push({receiptId:exactReceipt.id});multipartImages.push(exactReceipt.image)
  await pay.reviewPayReceipt(admin,{id:exactReceipt.id,action:'approve',note:'Synthetic corrected exact deposit verified',trackingCode:'CORRECTED'+randomUUID().replaceAll('-','').slice(0,20)})
  assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:rejected.id}})).status,'PAID','rejected old discrepancy cannot poison the replacement exact receipt')
  const feeOnly=await pending({automatic:true,uploadAmount:'750000'});multipartImages.push(feeOnly.receipt.image)
  const fi={...feeOnly.input,receivedRial:'750000',resolutionMode:'SHORTFALL_WALLET'},fp=await pay.previewWalletResolution(admin,fi)
  const fc=await pay.confirmWalletResolution(admin,{...fi,previewHash:fp.previewHash,confirmed:true})
  assert.equal((await db.payPayment.findUniqueOrThrow({where:{id:feeOnly.id}})).status,'CANCELLED');assert.equal(JSON.parse((await db.payBotDelivery.findUniqueOrThrow({where:{paymentId:fc.settlementPaymentId}})).walletPayload).disposition,'ALL_WALLET')
  for(const image of multipartImages)await require('fs/promises').unlink(require('path').join(load('src/modules/billing/server/card-transfer.ts').receiptDirectory(),image))
  console.log('Actual multipart receipt differences: less/more automatic and manual bot requests, immutable canonical/report evidence, exact SMS cannot bypass review, same-customer wallet resolution passed')
  console.log('V2 overpayments: both dispositions, actual-gross aggregate fees, saved adjustment, exact canonical journals/Wallet, replay/conflicting choice, rollback, strict proof and ordered surplus passed')
  console.log('Wallet-only native PostgreSQL: frozen merchant/customer/split fees, preserved original, exact child ledger/Wallet, SQL proof, races/replays, strict bot acknowledgement and no service event passed')
 }catch(error){console.error('Primary wallet resolution regression failure:',error);throw error}finally{
  for(const image of uploadedImages)await require('fs/promises').unlink(require('path').join(load('src/modules/billing/server/card-transfer.ts').receiptDirectory(),image)).catch(error=>{if(error.code!=='ENOENT')throw error})
  const ids=(await db.payPayment.findMany({where:{merchantId:merchant.id},select:{id:true}})).map(p=>p.id)
  await db.$transaction(async tx=>{await tx.$executeRawUnsafe('ALTER TABLE "PayWalletResolution" DISABLE TRIGGER "PayWalletResolution_immutable"');await tx.payWalletResolution.deleteMany({where:{originalPaymentId:{in:ids}}});await tx.$executeRawUnsafe('ALTER TABLE "PayWalletResolution" ENABLE TRIGGER "PayWalletResolution_immutable"')})
  const deliveries=await db.payBotDelivery.findMany({where:{paymentId:{in:ids}},select:{id:true}})
  await db.backgroundJob.deleteMany({where:{kind:'pay.bot-delivery',OR:deliveries.map(d=>({payload:{contains:d.id}}))}})
  await db.payBotDelivery.deleteMany({where:{paymentId:{in:ids}}});await db.payBotIntegration.deleteMany({where:{terminalId:terminal?.id||'none'}})
  const quoteIds=(await db.payBaleCollection.findMany({where:{invoice:{payCollection:{merchantId:merchant.id}}},select:{id:true}})).map(q=>q.id)
  if(quoteIds.length)await db.$transaction(async tx=>{await tx.$executeRawUnsafe('ALTER TABLE "PayBaleCollection" DISABLE TRIGGER "PayBaleCollection_no_delete"');await tx.payBaleCollection.deleteMany({where:{id:{in:quoteIds}}});await tx.$executeRawUnsafe('ALTER TABLE "PayBaleCollection" ENABLE TRIGGER "PayBaleCollection_no_delete"')})
  await db.paymentReceipt.deleteMany({where:{id:{in:made.map(x=>x.receiptId)}}})
  await db.payBaleNotice.deleteMany({where:{bankAccountId:bank.id}})
  await db.paySmsSource.deleteMany({where:{bankAccountId:bank.id}})
  await f.cleanup()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
