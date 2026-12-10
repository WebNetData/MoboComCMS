/* Real HTTP acceptance against the lifecycle-owned database. Never run on customer data. */
'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {chromium,expect:baseExpect,request:apiRequest}=require('@playwright/test')
const expect=baseExpect.configure({timeout:45000})
const base='http://localhost:3000',api='/api/repo/platform',adminApi='/api/admin/repository'
async function run({auth,fixture,output,hostedDeliveryOnly=false,refundOnly=false}){
 const browser=await chromium.launch({headless:true,args:['--no-proxy-server']})
 const observations=[],screenshots=[],contexts=new Set(),pageErrors=[],postRequests=[],diagnostics=[]
 const note=(name,detail={})=>{observations.push({name,...detail});fs.writeFileSync(path.join(output,'browser-progress.json'),JSON.stringify({observations,screenshots,pageErrors},null,2));console.log('REAL_E2E '+name)}
 const make=async(name,viewport={width:1440,height:1000})=>{
  const c=await browser.newContext({baseURL:base,viewport,locale:'fa-IR',serviceWorkers:'block'})
  contexts.add(c);await c.addCookies([{name:'next-auth.session-token',value:auth[name].token,url:base,httpOnly:true,sameSite:'Lax'}])
  await c.route('**/*',route=>{
   const r=route.request(),u=new URL(r.url()),headers=r.headers()
   if(u.origin!==base||u.pathname.startsWith('/api/chat')||headers['next-router-prefetch']==='1'||headers.purpose==='prefetch')return route.abort()
   return route.continue()
  })
  const p=await c.newPage();p.setDefaultTimeout(45000);p.setDefaultNavigationTimeout(90000)
  p.on('pageerror',e=>pageErrors.push(e.message))
  p.on('request',r=>{if(new URL(r.url()).pathname===api&&r.method()==='POST')postRequests.push(r.postDataJSON())})
  return {c,p,close:async()=>{diagnostics.push({account:name,path:new URL(p.url()).pathname,headings:await p.locator('h1,h2').allTextContents().catch(()=>[]),pageErrors:[...pageErrors]});fs.writeFileSync(path.join(output,'browser-diagnostics.json'),JSON.stringify(diagnostics,null,2));await c.close();contexts.delete(c)}}
 }
 const request=async(name,url,{method='GET',data,origin=base,account,expected=200}={})=>{
  const headers=name==='anonymous'?{}:{Cookie:'next-auth.session-token='+auth[name].token}
  if(origin!==null)headers.Origin=origin
  if(account!==undefined)headers['X-Platform-Account']=String(account)
  const r=await apiRequest.newContext({baseURL:base,extraHTTPHeaders:headers,timeout:45000})
  try{
   const res=await r.fetch(url,{method,data,failOnStatusCode:false}),body=await res.json().catch(()=>null)
   assert.equal(res.status(),expected,'actual HTTP status '+method+' '+new URL(url,base).pathname)
   return {body,headers:res.headers()}
  }finally{await r.dispose()}
 }
 const get=async(name,url,expected=200)=>(await request(name,url,{expected})).body
 const money=()=>fixture('snapshot')
 const unchanged=async fn=>{const before=money();await fn();assert.equal(money().financialHash,before.financialHash,'read/rejected request mutated financial data')}
 const account=(s,name)=>s.accounts.find(a=>a.userId===auth[name].id&&a.currency==='IRR')?.balanceMinor??'0'
 const pricing=async (enabled,pilot)=>{
  const view=await make('settings',pilot?.viewport)
  try{
   await view.p.goto('/admin/repository/settings');const form=view.p.locator('section').filter({has:view.p.getByRole('heading',{name:'فروش اشتراک پایه',exact:true})})
   await expect(form.getByLabel('ماهانه (تومان)',{exact:true})).toHaveValue('8000000')
   await form.getByLabel('ماهانه (تومان)',{exact:true}).fill('۸۰۰۰۰۰۰');await form.getByLabel('سالانه (تومان)',{exact:true}).fill('۸۰۰۰۰۰۰۰')
   if(pilot){
    const accounts=form.getByRole('textbox',{name:'شناسهٔ حساب‌های منتخب'})
    if(pilot.userId)await accounts.fill(pilot.userId.toLocaleString('fa-IR',{useGrouping:false}))
    else await expect(accounts).toHaveValue(String(auth.monthly.id))
    await form.getByRole('checkbox',{name:'فروش فقط برای حساب‌های منتخب'}).setChecked(pilot.enabled)
   }
   await form.getByRole('checkbox',{name:'فعال‌سازی فروش اشتراک پایه'}).setChecked(enabled)
   const response=view.p.waitForResponse(r=>new URL(r.url()).pathname===adminApi&&r.request().method()==='POST')
   await form.getByRole('button',{name:'ذخیرهٔ قیمت و وضعیت فروش',exact:true}).click();const saved=await response;assert.equal(saved.status(),200)
   if(pilot){
    assert.equal(saved.headers()['cache-control'],'private, no-store')
    assert.deepEqual((await saved.json()).pilot,{enabled:pilot.enabled,userIds:[auth.monthly.id]})
   }
   await expect(form.getByText('قیمت و وضعیت فروش با موفقیت ذخیره شد.',{exact:true})).toBeVisible()
   const persisted=await get('settings',adminApi+'?view=platform-pricing');assert.equal(persisted.pricing.enabled,enabled)
  }finally{await view.close()}
 }
 const widget=page=>page.getByRole('region',{name:'اشتراک پایه موبوکام',exact:true})
 const buy=async(view,months)=>{
  const w=widget(view.p);await expect(w.getByRole('button',{name:'بررسی خرید اشتراک',exact:true})).toBeEnabled()
  await w.getByRole('combobox').selectOption(String(months));await w.getByRole('button',{name:'بررسی خرید اشتراک',exact:true}).click()
  const response=view.p.waitForResponse(r=>new URL(r.url()).pathname===api&&r.request().method()==='POST')
  await w.getByRole('button',{name:/^تأیید و پرداخت/}).click();const res=await response;assert.equal(res.status(),200)
  const command=res.request().postDataJSON(),body=await res.json();assert(body.receipt)
  await expect(w.getByText(/خرید ثبت شد/)).toBeVisible()
  await expect(require('./repository-platform-real/customer-history.cjs').region(view.p).getByRole('heading',{name:'رسید '+body.receipt.id.toLocaleString('fa-IR'),exact:true})).toBeVisible()
  return {command,receipt:body.receipt}
 }
 const tracking=async(page,userId,requestId)=>{
  const region=page.getByRole('region',{name:'پیگیری رسید',exact:true})
  await region.getByLabel('شناسهٔ کاربر برای پیگیری',{exact:true}).fill(String(userId))
  await region.getByLabel('شناسهٔ درخواست برای پیگیری',{exact:true}).fill(requestId)
  const response=page.waitForResponse(r=>r.url().includes('view=platform-purchase-check'))
  await region.getByLabel('شناسهٔ درخواست برای پیگیری',{exact:true}).press('Enter')
  assert.equal((await response).status(),200);return region
 }
 const noSecrets=value=>{const raw=JSON.stringify(value);for(const field of ['keyHash','keyEncrypted','passwordHash','email','idempotencyKey','description','note'])assert(!raw.includes('"'+field+'"'),'private field leaked: '+field)}
 try{
  const initial=await get('monthly',api);assert.equal(initial.available,false);assert.equal(initial.pricing.monthlyMinor,'8000000');assert.equal(initial.pricing.yearlyMinor,'80000000')
  if(refundOnly){
   await pricing(true)
   await require('./repository-platform-real/platform-refund.cjs').run({make,get,fixture,buy,money,account,note})
   assert.equal(postRequests.length,1)
   assert.deepEqual(pageErrors,[])
   return {status:'passed',businessAPI:'real HTTP (no business response fixtures)',observations,pageErrors:0,providerCalls:0}
  }
  if(hostedDeliveryOnly){
   fixture('credit-hosted-delivery-test-wallet')
   await pricing(false,{enabled:true,userId:auth.monthly.id})
   assert.equal((await get('monthly',api)).available,true)
   assert.equal((await get('yearly',api)).available,false)
   const customer=await make('monthly')
   let purchase
   try{await customer.p.goto('/dashboard/licenses');purchase=await buy(customer,1)}finally{await customer.close()}
   assert.equal(account(money(),'monthly'),'80000000')
   await pricing(false,{enabled:false,viewport:{width:390,height:844}})
   assert.equal((await get('monthly',api)).available,false)
   assert.equal((await get('monthly',api+'?requestId='+purchase.receipt.requestId)).receipt.id,purchase.receipt.id)
   note('pilot-browser-real-sale-and-pause',{publicSaleOff:true,selectedBuyerOnly:true,receiptSurvivesPause:true,desktopAndMobile:true})
   await require('./repository-platform-real/hosted-delivery.cjs').run({make,get,request,money,note,licenseId:purchase.receipt.licenseId})
   assert.equal(fixture('run-platform-renewal-warning').deliveredOrExisting,1)
   const inbox=await make('monthly',{width:390,height:844})
   try{
    await inbox.p.goto('/dashboard/notifications')
    await expect(inbox.p.getByRole('link',{name:'اشتراک پایهٔ موبوکام رو به پایان است',exact:true})).toHaveAttribute('href','/dashboard/licenses')
   }finally{await inbox.close()}
   const otherInbox=await get('yearly','/api/inbox')
   assert(!otherInbox.notifications.some(item=>item.kind==='REPOSITORY_PLATFORM_EXPIRING'))
   note('repository-renewal-notice-in-real-owner-inbox',{ownerOnly:true,href:'/dashboard/licenses',viewportWidth:390})
   assert.equal(postRequests.length,1)
   assert.deepEqual(pageErrors,[])
   return {status:'passed',businessAPI:'real HTTP (no business response fixtures)',observations,pageErrors:0,providerCalls:0}
  }
  await require('./repository-platform-real/customer-onboarding.cjs').saleOff({make,widget,unchanged,note})
  await require('./repository-platform-real/wallet-funding.cjs').runFunding({make,fixture,note,output})
  const month=await make('monthly')
  let first,renew,year,firstReadRace
  try{
   await month.p.goto('/dashboard/licenses');await expect(widget(month.p).getByRole('button',{name:'بررسی خرید اشتراک',exact:true})).toBeDisabled()
   await pricing(true);firstReadRace=await require('./repository-platform-real/license-state.cjs').armEmptyMine(month.p)
   await month.p.reload();await firstReadRace.ready();const w=widget(month.p)
   await expect(w.getByRole('button',{name:'بررسی خرید اشتراک',exact:true})).toBeEnabled()
   await expect(w.getByRole('link',{name:'شارژ کیف پول',exact:true})).toHaveCount(0)
   const beforePosts=postRequests.length;await w.getByRole('button',{name:'بررسی خرید اشتراک',exact:true}).click();await w.getByRole('button',{name:'انصراف',exact:true}).click();assert.equal(postRequests.length,beforePosts)
   first=await buy(month,1)
   note('license-read-after-purchase-race',await firstReadRace.finish());await firstReadRace.dispose();firstReadRace=null
   let s=money();assert.equal(s.receipts.length,1);assert.equal(s.purchases.length,1);assert.equal(s.licenses.length,1);assert.equal(s.purchases[0].amountMinor,'-80000000');assert.equal(account(s,'monthly'),'1920000000')
   const originalLicense=s.licenses[0]
   await unchanged(async()=>{
    const replies=await Promise.all([1,2].map(()=>request('monthly',api,{method:'POST',data:first.command,account:auth.monthly.id})))
    for(const reply of replies)assert.equal(reply.body.receipt.id,first.receipt.id)
   });note('monthly-buy-and-concurrent-replay',{receipt:first.receipt.id,priceToman:'8000000',walletDebitIRR:'80000000'})
   // The upstream handler commits normally; only the browser's HTTP response is lost.
   let resolveLoss,rejectLoss;const lost=new Promise((resolve,reject)=>{resolveLoss=resolve;rejectLoss=reject})
   await month.p.route('**/api/repo/platform',async route=>{
    if(route.request().method()!=='POST')return route.fallback()
    try{const res=await route.fetch();assert.equal(res.status(),200);renew={command:route.request().postDataJSON(),receipt:(await res.json()).receipt};assert(renew.receipt);await route.abort('failed');resolveLoss()}catch(e){rejectLoss(e);await route.abort('failed').catch(()=>{})}
   })
   await expect(w.getByRole('button',{name:'بررسی تمدید اشتراک',exact:true})).toBeEnabled();await w.getByRole('button',{name:'بررسی تمدید اشتراک',exact:true}).click()
   await w.getByRole('button',{name:/^تأیید و پرداخت/}).click();await lost;await month.p.unroute('**/api/repo/platform');await expect(w.getByRole('button',{name:'بررسی نتیجهٔ درخواست',exact:true})).toBeEnabled()
   await expect(w.getByRole('link',{name:'شارژ کیف پول',exact:true})).toHaveCount(0)
   s=money();assert.equal(s.receipts.length,2);assert.equal(s.purchases.length,2);assert.equal(account(s,'monthly'),'1840000000')
   assert.equal(s.licenses[0].keyHash,originalLicense.keyHash);assert.equal(s.licenses[0].source,originalLicense.source);assert.equal(s.licenses[0].paidMinor,originalLicense.paidMinor)
   assert.equal(renew.command.expectedUntil,first.receipt.entitlementUntil);assert.equal(renew.receipt.licenseId,first.receipt.licenseId)
   await pricing(false);await month.p.reload();const posts=postRequests.length
   const receiptRead=month.p.waitForResponse(r=>new URL(r.url()).pathname===api&&r.request().method()==='GET'&&new URL(r.url()).searchParams.has('requestId'))
   await widget(month.p).getByRole('button',{name:'بررسی نتیجهٔ درخواست',exact:true}).click();assert.equal((await receiptRead).status(),200)
   await expect(widget(month.p).getByText(/خرید ثبت شد/)).toBeVisible();assert.equal(postRequests.length,posts)
   assert.equal(await month.p.evaluate(id=>sessionStorage.getItem('mobocom.platform.purchase.v1:'+id),auth.monthly.id),null)
   await unchanged(async()=>assert.equal((await request('monthly',api,{method:'POST',data:renew.command,account:auth.monthly.id})).body.receipt.id,renew.receipt.id))
   note('renewal-response-loss-and-read-only-recovery',{receipt:renew.receipt.id,replayWhileSalesOff:true,stableLicenseKey:true})
  }finally{if(firstReadRace)await firstReadRace.dispose();await month.close()}
  await pricing(true)
  const annual=await make('yearly');try{await annual.p.goto('/dashboard/licenses');year=await buy(annual,12)}finally{await annual.close()}
  let s=money();assert.equal(s.receipts.length,3);assert.equal(s.purchases.length,3);assert.equal(s.purchases.find(p=>p.userId===auth.yearly.id).amountMinor,'-800000000');assert.equal(account(s,'yearly'),'1200000000');assert.equal(s.licenses.find(l=>l.userId===auth.yearly.id).subscriptionMonths,12)
  await require('./repository-platform-real/customer-onboarding.cjs').insufficient({make,widget,unchanged,note})
  const poor=await make('poor');try{await poor.p.goto('/dashboard/licenses');await expect(widget(poor.p).getByText('موجودی کیف پول برای این دوره کافی نیست.',{exact:true})).toBeVisible();await expect(widget(poor.p).getByRole('button',{name:'بررسی خرید اشتراک',exact:true})).toBeDisabled()}finally{await poor.close()}
  const poorOffer=await get('poor',api),fresh=()=>crypto.randomUUID()
  await unchanged(async()=>{
   await request('poor',api,{method:'POST',data:{operation:'BUY',months:1,quoteHash:poorOffer.quoteHash,requestId:fresh()},account:auth.poor.id,expected:402})
   await request('monthly',api,{method:'POST',data:first.command,account:auth.monthly.id,origin:null,expected:403})
   await request('monthly',api,{method:'POST',data:first.command,account:auth.monthly.id,origin:'https://example.invalid',expected:403})
   await request('monthly',api,{method:'POST',data:first.command,account:auth.yearly.id,expected:409})
   await request('yearly',api,{method:'POST',data:{...year.command,requestId:fresh(),quoteHash:'0'.repeat(64)},account:auth.yearly.id,expected:409})
   await request('monthly',api,{method:'POST',data:{...renew.command,requestId:fresh()},account:auth.monthly.id,expected:409})
  });s=money();assert.equal(account(s,'poor'),'0');assert(!s.licenses.some(l=>l.userId===auth.poor.id));note('annual-buy-and-financial-rejection-guards',{priceToman:'80000000',walletDebitIRR:'800000000'})
  await require('./repository-platform-real/customer-history.cjs').run({make,get,request,unchanged,auth,first:first.receipt,renew:renew.receipt,year:year.receipt,note})
  await require('./repository-platform-real/license-state.cjs').verifyRefresh({make,unchanged,note,output})
  await require('./repository-platform-real/hosted-delivery.cjs').run({make,get,request,money,note,licenseId:first.receipt.licenseId})
  await require('./repository-platform-real/license-state.cjs').verifyRelease({make,fixture,unchanged,note,output})
  const params=new URLSearchParams({view:'platform-purchases',userId:String(auth.monthly.id),licenseId:String(first.receipt.licenseId),requestId:first.command.requestId,operation:'BUY'})
  const check=(userId,requestId)=>adminApi+'?'+new URLSearchParams({view:'platform-purchase-check',userId:String(userId),requestId})
  await unchanged(async()=>{
   for(const name of ['admin','settings']){const list=await get(name,adminApi+'?view=platform-purchases');assert.equal(list.total,3);noSecrets(list)}
   const filtered=await get('admin',adminApi+'?'+params);assert.equal(filtered.total,1);assert.equal(filtered.rows[0].id,first.receipt.id)
   const recorded=await request('admin',check(auth.monthly.id,first.command.requestId));assert.match(recorded.headers['cache-control'],/private/);assert.match(recorded.headers['cache-control'],/no-store/);assert.equal(recorded.body.outcome,'RECORDED');assert.equal(recorded.body.receipt.proof,'MATCH');noSecrets(recorded.body)
   for(const name of ['denied','monthly'])await get(name,adminApi+'?view=platform-purchases',403)
   await get('admin',adminApi+'?view=platform-purchases&page=01',422)
   assert.equal((await get('admin',check(auth.monthly.id,'owned-not-found-12345678'))).outcome,'NOT_FOUND')
  });note('admin-http-history-and-authorization',{realReceipts:3,readOnlyHashUnchanged:true})
  const orphan=fixture('orphan')
  await unchanged(async()=>{const found=await get('admin',check(orphan.userId,orphan.requestId));assert.equal(found.outcome,'LEDGER_ONLY');assert.equal(found.wallet.id,orphan.walletTxId);assert.equal(found.wallet.amountMinor,'-10');noSecrets(found)})
  const admin=await make('admin')
  try{
   await admin.p.goto('/admin/repository/purchases');await expect(admin.p.getByRole('table')).toBeVisible()
   let region=await tracking(admin.p,auth.monthly.id,'owned-not-found-12345678');await expect(region.getByText(/این نتیجه مجوز برداشت دوباره نیست/)).toBeVisible()
   region=await tracking(admin.p,orphan.userId,orphan.requestId);await expect(region.getByRole('heading',{name:'تراکنش بدون رسید اشتراک',exact:true})).toBeVisible()
   region=await tracking(admin.p,auth.monthly.id,first.command.requestId);await expect(region.getByRole('heading',{name:'رسید ثبت شده است',exact:true})).toBeVisible()
   const filters=admin.p.getByRole('region',{name:'فیلتر رسیدها',exact:true})
   await filters.getByLabel('شناسهٔ کاربر',{exact:true}).fill(String(auth.monthly.id));await filters.getByLabel('شناسهٔ لایسنس',{exact:true}).fill(String(first.receipt.licenseId));await filters.getByLabel('شناسهٔ درخواست',{exact:true}).fill(first.command.requestId);await filters.getByRole('combobox').selectOption('BUY')
   const response=admin.p.waitForResponse(r=>r.url().includes('view=platform-purchases')&&r.url().includes('operation=BUY'));await filters.getByRole('button',{name:'اعمال فیلترها',exact:true}).click();assert.equal((await response).status(),200)
   await expect(admin.p.locator('tbody tr')).toHaveCount(1);await admin.p.locator('tbody summary').click();await expect(admin.p.locator('tbody')).toContainText('تطبیق با کیف پول')
  }finally{await admin.close()}
  await request('admin',adminApi,{method:'POST',data:{op:'license.status',id:first.receipt.licenseId,status:'REVOKED'}})
  const revoked=await get('admin',check(auth.monthly.id,first.command.requestId));assert.equal(revoked.receipt.proof,'MATCH');assert.equal(revoked.receipt.currentLicense.status,'REVOKED');assert.notEqual(revoked.receipt.entitlementUntil,revoked.receipt.currentLicense.entitlementUntil)
  const axe=require('axe-core')
  for(const name of ['admin','monthly','poor'])for(const width of [1440,390])for(const dark of [false,true]){
   const view=await make(name,{width,height:1000})
   try{
    if(name==='poor')await require('./repository-platform-real/customer-onboarding.cjs').navigate(view.p)
    else await view.p.goto(name==='admin'?'/admin/repository/purchases':'/dashboard/licenses')
    const desired=dark?'dark':'light',html=view.p.locator('html')
    if(await html.getAttribute('data-theme')!==desired){const navigation=view.p.waitForNavigation({waitUntil:'domcontentloaded'});await view.p.getByRole('button',{name:dark?'فعال کردن حالت تاریک':'فعال کردن حالت روشن',exact:true}).click();await navigation}
    await expect(html).toHaveAttribute('data-theme',desired)
    if(name==='admin'){const region=await tracking(view.p,auth.monthly.id,first.command.requestId);await expect(region.getByRole('heading',{name:'رسید ثبت شده است',exact:true})).toBeVisible();await expect(region).toContainText('لغوشده');await expect(view.p.getByRole('table')).toBeVisible()}
    else {
     await expect(widget(view.p).getByRole('button',{name:'بررسی خرید اشتراک',exact:true})).toBeVisible()
     const history=require('./repository-platform-real/customer-history.cjs').region(view.p)
     await expect(history.getByRole('listitem')).toHaveCount(name==='poor'?0:2)
     if(name==='poor')await expect(widget(view.p).getByRole('link',{name:'شارژ کیف پول',exact:true})).toBeVisible()
     else await history.locator('summary').first().click()
    }
    assert(await view.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'document overflows viewport')
    await view.p.evaluate(axe.source)
    const scope=name==='admin'?view.p.locator('.rp'):view.p.locator('.pr-portal')
    const result=await scope.evaluate(async el=>window.axe.run(el,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}))
    assert.deepEqual(result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)})),[],'scoped accessibility violations')
    if(name!=='admin'){
     const history=require('./repository-platform-real/customer-history.cjs').region(view.p)
     const historyAxe=await history.evaluate(async el=>window.axe.run(el,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}))
     assert.deepEqual(historyAxe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],'customer history accessibility')
    }
    await view.p.evaluate(()=>window.scrollTo(0,0))
    await expect.poll(()=>view.p.evaluate(()=>window.scrollY)).toBe(0)
    const file=path.join(output,`${name}-${width}-${desired}.png`)
    await view.p.screenshot({path:file,fullPage:true,caret:'initial',style:'.pr-actions code { visibility: hidden !important; }',mask:[view.p.locator('.pr-actions code')]})
    screenshots.push({surface:name,width,theme:desired,file:path.basename(file),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),axeViolations:0})
   }finally{await view.close()}
  }
  note('real-rtl-browser-and-scoped-accessibility',{screenshots:screenshots.length,viewports:[1440,390],themes:['light','dark'],historicalPaymentPreservedAfterRevocation:true})
  await unchanged(async()=>{
   fixture('revoke-admin');await get('admin',check(auth.monthly.id,first.command.requestId),403);await get('admin',check(auth.monthly.id,'owned-not-found-12345678'),403);fixture('restore-admin')
   fixture('suspend-monthly');await get('monthly',api,401);await get('monthly','/api/repo/platform/purchases',401);fixture('restore-monthly')
  })
  const vendor=await make('settings');try{
   await vendor.p.goto('/admin/repository/settings');const section=vendor.p.locator('section').filter({has:vendor.p.getByRole('heading',{name:'نقش فروشنده',exact:true})})
   await section.getByRole('checkbox').setChecked(false);const response=vendor.p.waitForResponse(r=>new URL(r.url()).pathname===adminApi&&r.request().method()==='POST');await section.getByRole('button',{name:'ذخیره',exact:true}).click();assert.equal((await response).status(),200)
  }finally{await vendor.close()}
  await unchanged(async()=>assert.equal((await get('admin',check(auth.monthly.id,first.command.requestId))).outcome,'RECORDED'))
  assert.equal((await get('monthly','/api/repo/platform/purchases')).total,2)
  const final=money();fixture('module-off');await get('admin',adminApi+'?view=platform-purchases',404);await get('monthly',api,404);await get('monthly','/api/repo/platform/purchases',404);assert.equal(money().financialHash,final.financialHash)
  assert.deepEqual(pageErrors,[],'browser page errors');assert.equal(postRequests.length,3,'only three real browser payment commands');assert.equal(final.receipts.length,3);assert.equal(final.licenses.length,2);assert.equal(final.purchases.length,4)
  note('fresh-role-account-module-and-vendor-guards',{browserPaymentCommands:3,receipts:3,licenses:2,purchasesIncludingSyntheticOrphan:4})
  return {status:'passed',businessAPI:'real HTTP (no business response fixtures)',observations,screenshots,pageErrors:0,financialSummary:{receipts:3,licenses:2,purchases:4,browserPaymentCommands:3},providerCalls:0}
 }finally{for(const context of contexts)await context.close().catch(()=>{});await browser.close()}
}
module.exports={run}
