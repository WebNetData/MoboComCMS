// Owned, synthetic fixtures only. Server business HTTP requests never use this loader.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const runtime=require('./repository-platform-real/runtime.cjs')
async function main(){
 const c=runtime.readRuntime(process.argv[2]);runtime.enter(c);assert.equal(process.getuid(),1000)
 const action=process.argv[3],{PrismaClient}=require('@prisma/client'),db=new PrismaClient(),file=c.workspace+'/fixture-state.json'
 try{
  await runtime.assertDatabase(db,c)
  const load=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db}})
  const wallet=load('src/modules/wallet/server/wallet.ts')
  const setting=(key,value)=>db.setting.upsert({where:{key},create:{key,value:JSON.stringify(value)},update:{value:JSON.stringify(value)}})
  const save=s=>fs.writeFileSync(file,JSON.stringify(s),{mode:0o600})
  if(action==='setup'){
   assert.equal(await db.user.count(),0,'fresh owned database required')
   const state={stamp:'owned-platform-real-'+c.nonce,users:{},roles:{}}
   for(const [name,permissions]of [['admin','repository.manage'],['settings','settings.manage'],['denied','dashboard.view'],['refund','repository.manage,finance.manage']]){
    state.roles[name]=(await db.role.create({data:{name:state.stamp+'-'+name,permissions}})).id
   }
   for(const name of ['admin','settings','denied','monthly','yearly','poor','refund']){
    const staff=Object.hasOwn(state.roles,name)
    const user=await db.user.create({data:{email:state.stamp+'-'+name+'@example.invalid',name:'آزمون محلی اشتراک',passwordHash:'synthetic fixture only',role:staff?'ADMIN':'USER',roleId:staff?state.roles[name]:null,totpEnabledAt:staff?new Date():null}})
    state.users[name]={id:user.id,email:user.email}
   }
   state.gatewayId=(await db.gateway.create({data:{name:'بانک شبیه‌سازی‌شده',provider:'MELLAT',apiKey:'1',secretKey:'owned-fixture',accountUser:'owned-fixture',fiat:'IRR',active:true,isDefault:true}})).id
   await db.setting.create({data:{key:'siteUrl',value:'http://localhost:3000'}})
   await setting('extension.repository.state.v1',{enabled:true,settings:{}})
   await setting('security.policy.v1',{requireAdmin2fa:false})
   await setting('repository.vendor.v1',{enabled:true,name:'آزمون محلی مخزن'})
   assert.equal(await db.setting.count({where:{key:'repository.platform-commerce.v1'}}),0)
   save(state);console.log(JSON.stringify({setup:true,users:Object.fromEntries(Object.entries(state.users).map(([k,v])=>[k,v.id])),walletCreditsSynthetic:false,walletFundingViaGateway:true,pricingAbsent:true}));return
  }
  const state=JSON.parse(fs.readFileSync(file,'utf8'))
  if(action==='auth'){
   const {encode}=require('next-auth/jwt'),tokens={}
   for(const [name,u]of Object.entries(state.users))tokens[name]={id:u.id,token:await encode({secret:c.authSecret,token:{uid:u.id,email:u.email,name:'آزمون محلی',role:state.roles[name]?'ADMIN':'USER',authAt:Date.now(),authMethod:'password'},maxAge:3600})}
   process.stdout.write(JSON.stringify(tokens));return
  }
  if(action==='funding-state'){
   const invoices=await db.invoice.findMany({where:{kind:'WALLET_TOPUP'},orderBy:{id:'asc'},select:{id:true,number:true,userId:true,currency:true,totalMinor:true,status:true,paidAmountMinor:true,providerTxnId:true,idempotencyKey:true}})
   const topups=await db.walletTx.findMany({where:{type:'TOPUP'},orderBy:{id:'asc'},select:{id:true,userId:true,invoiceId:true,currency:true,amountMinor:true,status:true}})
   const payments=await db.payment.findMany({orderBy:{id:'asc'},select:{invoiceId:true,provider:true,status:true,amountMinor:true,currency:true}})
   const accounts=await db.walletAccount.findMany({orderBy:{id:'asc'},select:{userId:true,currency:true,balanceMinor:true}})
   const provider=require('./repository-platform-real/mellat-fixture.cjs').readState(c)
   console.log(JSON.stringify({users:Object.fromEntries(Object.entries(state.users).map(([k,v])=>[k,v.id])),invoices,topups,payments,accounts,provider,adminCredits:await db.walletTx.count({where:{type:'ADMIN_CREDIT'}})},(_,v)=>typeof v==='bigint'?v.toString():v));return
  }
  if(action==='credit-hosted-delivery-test-wallet'){
   assert.equal(await db.walletTx.count(),0,'unused owned database required')
   const credit=await wallet.moveWallet({userId:state.users.monthly.id,currency:'IRT',amount:'16000000',type:'ADMIN_CREDIT',idempotencyKey:'owned-hosted-delivery-'+c.nonce})
   assert(credit.ok);console.log(JSON.stringify({syntheticCreditToman:'16000000'}));return
  }
  if(action==='run-platform-renewal-warning'){
   const purchase=await db.repoPlatformPurchase.findFirstOrThrow({where:{userId:state.users.monthly.id,operation:'BUY'}})
   const {runPlatformRenewalNotices}=load('src/modules/repository/server/platform-renewal-notices.ts')
   const result=await runPlatformRenewalNotices(new Date(purchase.entitlementUntil.getTime()-7*86400_000))
   console.log(JSON.stringify(result));return
  }
  if(action==='bind-monthly-site'||action==='monthly-site-state'){
   const license=await db.repoLicense.findFirst({where:{userId:state.users.monthly.id,product:{slug:'mobocom-core-magazine'}}})
   assert(license);const site='license-state.example.invalid',where={licenseId_site:{licenseId:license.id,site}}
   if(action==='bind-monthly-site')await db.repoActivation.upsert({where,create:{licenseId:license.id,site,active:true},update:{active:true}})
   const activation=await db.repoActivation.findUnique({where});assert(activation)
   console.log(JSON.stringify({site,active:activation.active}));return
  }
  if(action==='orphan'){
   const requestId='owned-orphan-'+c.nonce,userId=state.users.monthly.id
   const row=await wallet.moveWallet({userId,currency:'IRT',amount:'-1',type:'PURCHASE',idempotencyKey:`repo:platform:${userId}:${requestId}`})
   assert(row.ok);console.log(JSON.stringify({requestId,userId,walletTxId:row.txId}));return
  }
  if(action==='revoke-admin'||action==='restore-admin'){
   await db.role.update({where:{id:state.roles.admin},data:{permissions:action==='revoke-admin'?'':'repository.manage'}})
   console.log(JSON.stringify({permissionsUpdated:true}));return
  }
  if(action==='suspend-monthly'||action==='restore-monthly'){
   const from=action==='suspend-monthly'?'ACTIVE':'BANNED',to=action==='suspend-monthly'?'BANNED':'ACTIVE'
   const changed=await db.user.updateMany({where:{id:state.users.monthly.id,role:'USER',status:from},data:{status:to}});assert.equal(changed.count,1)
   console.log(JSON.stringify({accountStatusUpdated:true}));return
  }
  if(action==='module-off'){
   await setting('extension.repository.state.v1',{enabled:false,settings:{}})
   console.log(JSON.stringify({repositoryModuleDisabledInOwnedDB:true}));return
  }
  if(action==='snapshot'){
   const rows=await db.repoPlatformPurchase.findMany({orderBy:{id:'asc'}}),licenses=await db.repoLicense.findMany({orderBy:{id:'asc'}}),transactions=await db.walletTx.findMany({where:{type:'PURCHASE'},orderBy:{id:'asc'}})
   const accounts=await db.walletAccount.findMany({orderBy:{id:'asc'}})
   const fundingInvoices=await db.invoice.findMany({orderBy:{id:'asc'}}),fundingPayments=await db.payment.findMany({orderBy:{id:'asc'}}),topups=await db.walletTx.findMany({where:{type:'TOPUP'},orderBy:{id:'asc'}})
   const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x,(_,v)=>typeof v==='bigint'?v.toString():v)).digest('hex')
   const data={receipts:rows.map(r=>({id:r.id,userId:r.userId,requestId:r.requestId,operation:r.operation,months:r.months,priceMinor:r.priceMinor.toString(),walletTxId:r.walletTxId,licenseId:r.licenseId,entitlementUntil:r.entitlementUntil.toISOString(),expectedUntil:r.expectedUntil?.toISOString()??null})),licenses:licenses.map(l=>({id:l.id,userId:l.userId,source:l.source,paidMinor:l.paidMinor.toString(),keyHash:l.keyHash,entitlementUntil:l.entitlementUntil?.toISOString(),subscriptionMonths:l.subscriptionMonths,status:l.status})),purchases:transactions.map(t=>({id:t.id,userId:t.userId,amountMinor:t.amountMinor.toString(),currency:t.currency,status:t.status,type:t.type})),accounts:accounts.map(a=>({userId:a.userId,currency:a.currency,balanceMinor:a.balanceMinor.toString()})),financialHash:hash({rows,licenses,transactions,accounts,fundingInvoices,fundingPayments,topups}),auditCount:await db.auditLog.count()}
   const licenseTerms=licenses.map(({hostedDeliveredAt,hostedDeliveredSite,...terms})=>terms)
   data.settlementHash=hash({rows,licenseTerms,transactions,accounts,fundingInvoices,fundingPayments,topups})
   data.hostedDeliveryAudits=await db.auditLog.count({where:{action:'repository.license.platform.delivery'}})
   console.log(JSON.stringify(data));return
  }
  if(action==='prepare-platform-refund-browser'){
   const userId=state.users.yearly.id
   assert.equal(await db.walletTx.count({where:{userId}}),0,'fresh owned buyer required')
   const credit=await wallet.moveWallet({userId,currency:'IRT',amount:'16000000',type:'ADMIN_CREDIT',idempotencyKey:'owned-platform-refund-'+c.nonce})
   assert(credit.ok)
   const ticket=await db.ticket.create({data:{userId,subject:'لغو خرید آزمایشی',messages:{create:{userId,body:'برای این خرید استفاده‌نشده درخواست لغو دارم.'}}}})
   console.log(JSON.stringify({ticketId:ticket.id}));return
  }
  throw Error('unsupported owned fixture action')
 }finally{await db.$disconnect()}
}
main().catch(()=>{console.error('OWNED_REAL_FIXTURE_FAILED');process.exitCode=1})
