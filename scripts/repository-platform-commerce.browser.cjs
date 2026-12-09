// Actual localhost UI + explicit transport contract fixtures. Real money invariants run separately on owned PostgreSQL.
const {chromium}=require('@playwright/test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const root=path.resolve(__dirname,'..'),base='http://localhost:3000',output=path.join(root,'.mobocom/commerce-browser',new Date().toISOString().replace(/[:.]/g,'-'))
fs.mkdirSync(output,{recursive:true})
const auth=path.join(output,'private-auth.json'),reports=[],errors=[],contexts=[]
let browser,state,stage='setup',page
function docker(args){return cp.execFileSync('docker',args,{encoding:'utf8',stdio:'pipe',windowsHide:true})}
function fixture(op){return docker(['exec','--user','node','mobocom-app','node','/tmp/repository-platform-commerce.browser-fixture.cjs',op])}
function record(name,detail={}){reports.push({name,...detail});console.log(JSON.stringify({passed:name,...detail}))}
const pricing={enabled:false,currency:'IRT',monthlyMinor:'8000000',yearlyMinor:'80000000'}
let version='a'.repeat(64),license=null,mode='normal',posts=[],receipts=new Map()
async function context(token,width=1440,theme='light'){
 const c=await browser.newContext({viewport:{width,height:1000},colorScheme:theme,locale:'fa-IR'});contexts.push(c)
 await c.addCookies([{name:'next-auth.session-token',value:token,url:base,httpOnly:true,sameSite:'Lax'}])
 await c.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());let body=null
  if(r.method()==='POST'){try{body=r.postDataJSON()}catch{/* unrelated native form request */}}
  if(u.origin!==base||r.headers()['next-router-prefetch']==='1'||u.pathname.startsWith('/api/chat'))return route.abort()
  const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
  if(u.pathname==='/api/repo/platform'){
   if(r.method()==='GET'){
    if(u.searchParams.has('requestId'))return json({receipt:receipts.get(u.searchParams.get('requestId'))??null})
    return json({userId:state.buyer.id,available:pricing.enabled,reason:pricing.enabled?undefined:'فروش اشتراک پایه در حال حاضر فعال نیست',pricing,quoteHash:version,balanceMinor:'200000000',license})
   }
   assert.equal(r.headers()['x-platform-account'],String(state.buyer.id));posts.push(body)
   if(mode==='stale'){mode='normal';return json({error:'قیمت تغییر کرده است؛ پیش از خرید دوباره بررسی کنید'},409)}
   const prior=receipts.get(body.requestId);if(prior)return json({receipt:{...prior,repeated:true}})
   if(body.operation==='RENEW')assert.equal(body.expectedUntil,license.entitlementUntil)
   const until=body.operation==='BUY'?'2027-01-09T12:00:00.000Z':'2027-02-09T12:00:00.000Z'
   const receipt={id:receipts.size+1,requestId:body.requestId,operation:body.operation,licenseId:901,months:body.months,priceMinor:body.months===1?pricing.monthlyMinor:pricing.yearlyMinor,currency:'IRT',entitlementUntil:until,createdAt:'2026-12-09T12:00:00.000Z'}
   license={id:901,status:'ACTIVE',months:body.months,entitlementUntil:until,updatesUntil:until};receipts.set(body.requestId,receipt)
   if(mode==='lost-response'){mode='normal';return route.abort()}
   return json({receipt})
  }
  if(u.pathname==='/api/admin/repository'&&(u.searchParams.get('view')==='platform-pricing'||body?.op==='platform.pricing')){
   if(r.method()==='GET')return json({pricing,version,configured:true,invalid:false})
   assert.equal(body.version,version);Object.assign(pricing,body.pricing);version='b'.repeat(64)
   return json({pricing,version,configured:true,invalid:false})
  }
  if(u.pathname==='/api/repo/mine'&&r.method()==='GET')return json({licenses:license?[{id:license.id,key:'MBC-SYNTHETIC-DEMO',product:'موبوکام Core + Magazine',slug:'mobocom-core-magazine',status:license.status,siteLimit:1,updatesUntil:license.updatesUntil,createdAt:'2026-12-09T12:00:00.000Z',sites:[]}]:[]})
  return route.continue()
 })
 return c
}
async function open(c,url){const p=await c.newPage();p.on('pageerror',e=>errors.push(e.name));assert.equal((await p.goto(base+url,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);return p}
async function ready(p,heading){await p.getByRole('heading',{name:heading,exact:true}).waitFor({timeout:90000});await p.waitForLoadState('load');await p.waitForFunction(()=>document.fonts.status==='loaded')}
async function theme(p,value){if(await p.locator('html').getAttribute('data-theme')!==value)await Promise.all([p.waitForNavigation({waitUntil:'domcontentloaded'}),p.getByRole('button',{name:value==='dark'?'فعال کردن حالت تاریک':'فعال کردن حالت روشن',exact:true}).click({noWaitAfter:true})]);assert.equal(await p.locator('html').getAttribute('data-theme'),value)}
async function capture(p,scope,name){
 await p.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'))
 const violations=await scope.evaluate(async el=>(await window.axe.run(el,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(x=>({id:x.id,targets:x.nodes.map(n=>n.target)})))
 assert.deepEqual(violations,[],JSON.stringify(violations));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'NO_DOCUMENT_OVERFLOW')
 await p.screenshot({path:path.join(output,name+'.png'),fullPage:true});record(name,{axeViolations:0})
}
async function main(){
 try{
  const current=JSON.parse(docker(['inspect','mobocom-app']))[0];assert.equal(current.Config.Labels['com.docker.compose.project'],'mobocom-local');assert.deepEqual(current.NetworkSettings.Ports['3000/tcp'],[{HostIp:'127.0.0.1',HostPort:'3000'}])
  docker(['cp',path.join(__dirname,'repository-platform-commerce.browser-fixture.cjs'),'mobocom-app:/tmp/repository-platform-commerce.browser-fixture.cjs']);fixture('setup')
  docker(['cp','mobocom-app:/tmp/repository-platform-commerce-browser.json',auth]);state=JSON.parse(fs.readFileSync(auth,'utf8'))
  browser=await chromium.launch({headless:true,args:['--no-proxy-server']})
  const admin=await context(state.admin.token),buyer=await context(state.buyer.token)
  // APIRequestContext bypasses page interception: these are actual HTTP guard/default checks.
  const real=await buyer.request.get(base+'/api/repo/platform');assert.equal(real.status(),200);const offer=await real.json();assert.equal(offer.available,false);assert.equal(offer.pricing.monthlyMinor,'8000000');assert.equal(offer.pricing.yearlyMinor,'80000000')
  assert.equal((await buyer.request.post(base+'/api/repo/platform',{data:{}})).status(),403)
  assert.equal((await buyer.request.post(base+'/api/repo/platform',{data:{},headers:{Origin:'https://evil.invalid'}})).status(),403)
  assert.equal((await buyer.request.get(base+'/api/admin/repository?view=platform-pricing')).status(),403)
  record('actual-http-default-off-prices-origin-and-current-permission')
  stage='admin-contract';page=await open(admin,'/admin/repository/settings');await ready(page,'فروش اشتراک پایه')
  const section=page.locator('section').filter({has:page.getByRole('heading',{name:'فروش اشتراک پایه',exact:true})})
  assert.equal(await section.getByLabel('ماهانه (تومان)',{exact:true}).inputValue(),'8000000')
  assert.equal(await section.getByLabel('سالانه (تومان)',{exact:true}).inputValue(),'80000000')
  await section.getByLabel('ماهانه (تومان)',{exact:true}).fill('۸۰۰۰۰۰۰')
  assert.equal(await section.getByLabel('ماهانه (تومان)',{exact:true}).inputValue(),'8000000')
  await section.getByLabel('فعال‌سازی فروش اشتراک پایه',{exact:true}).check()
  await section.getByRole('button',{name:'ذخیرهٔ قیمت و وضعیت فروش',exact:true}).click();await section.getByText('قیمت و وضعیت فروش با موفقیت ذخیره شد.').waitFor()
  record('pricing-editor-contract-explicit-save');await page.close()
  stage='buyer-contract';page=await open(buyer,'/dashboard/licenses');await ready(page,'اشتراک پایه موبوکام')
  const region=page.getByRole('region',{name:'اشتراک پایه موبوکام',exact:true})
  const trigger=region.getByRole('button',{name:'بررسی خرید اشتراک',exact:true})
  await trigger.focus();await page.keyboard.press('Enter');await region.getByRole('button',{name:'انصراف',exact:true}).click();assert.equal(posts.length,0)
  await trigger.click();const firstPost=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/repo/platform'&&r.request().method()==='POST')
  await region.getByRole('button',{name:/^تأیید و پرداخت/}).click();assert.equal((await firstPost).status(),200)
  await region.getByText(/رسید ۱/).waitFor();assert.equal(posts.length,1);assert.equal(posts[0].months,1)
  assert.equal(await page.getByText('دانلود آخرین نسخه (zip)',{exact:true}).count(),0,'private platform has no generic package download')
  record('buy-review-cancel-keyboard-confirm-and-frozen-terms-contract')
  mode='lost-response';await region.getByRole('button',{name:'بررسی تمدید اشتراک',exact:true}).click();await region.getByRole('button',{name:/^تأیید و پرداخت/}).click()
  await region.getByRole('button',{name:'بررسی نتیجهٔ درخواست',exact:true}).waitFor()
  const nonce=posts.at(-1).requestId,body=posts.at(-1)
  assert.equal(body.expectedUntil,'2027-01-09T12:00:00.000Z')
  await page.reload({waitUntil:'domcontentloaded'});await ready(page,'اشتراک پایه موبوکام')
  await region.getByRole('button',{name:'بررسی نتیجهٔ درخواست',exact:true}).click();await region.getByText(/رسید ۲/).waitFor()
  assert.equal(posts.filter(p=>p.requestId===nonce).length,1,'lookup after lost response never replays POST')
  const stored=await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('mobocom.platform.purchase')));assert.deepEqual(stored,[])
  record('renew-exact-cutoff-lost-response-reload-and-owned-receipt-contract')
  mode='stale';await region.getByRole('button',{name:'بررسی تمدید اشتراک',exact:true}).click();await region.getByRole('button',{name:/^تأیید و پرداخت/}).click()
  await region.getByText(/قیمت تغییر کرده است/).waitFor();await region.getByRole('button',{name:'دریافت شرایط تازه',exact:true}).click()
  await region.getByRole('button',{name:'بررسی تمدید اشتراک',exact:true}).waitFor();record('known-business-rejection-and-explicit-refresh-contract');await page.close()
  for(const width of [1440,390])for(const color of ['light','dark']){
   stage='visual-'+width+'-'+color
   const a=await context(state.admin.token,width,color),ap=await open(a,'/admin/repository/settings');await ready(ap,'فروش اشتراک پایه');await theme(ap,color);await ready(ap,'فروش اشتراک پایه')
   await capture(ap,ap.locator('section').filter({has:ap.getByRole('heading',{name:'فروش اشتراک پایه',exact:true})}),'pricing-'+width+'-'+color);await a.close()
   const b=await context(state.buyer.token,width,color),bp=await open(b,'/dashboard/licenses');await ready(bp,'اشتراک پایه موبوکام');await theme(bp,color);await ready(bp,'اشتراک پایه موبوکام')
   await bp.getByRole('button',{name:'بررسی تمدید اشتراک',exact:true}).click()
   await capture(bp,bp.getByRole('region',{name:'اشتراک پایه موبوکام',exact:true}),'checkout-'+width+'-'+color);await b.close()
  }
  assert.deepEqual(errors,[]);record('no-page-errors')
 }catch(e){if(page)await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});console.error('BROWSER_FAILED_STAGE_'+stage);throw e}
 finally{
  for(const c of contexts)await c.close().catch(()=>{});if(browser)await browser.close()
  let cleanupError
  try{fixture('cleanup')}catch(e){cleanupError=e}finally{if(fs.existsSync(auth))fs.unlinkSync(auth)}
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({stage,reports,pageErrors:errors,evidence:'actual app UI, explicit page transport contract fixtures, actual HTTP default/guard smoke; financial backend verified separately on real owned PostgreSQL'},null,2))
  if(cleanupError)throw cleanupError
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
