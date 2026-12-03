const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright')
const f=JSON.parse(fs.readFileSync('var/professional/revisions.private.json','utf8')),scope=process.argv.find(value=>value.startsWith('--scope='))?.slice(8)||'buyer'
assert.equal(f.baseURL,'http://localhost:3128');assert(['admin','buyer'].includes(scope))
const out='var/professional/revisions-browser';fs.mkdirSync(out,{recursive:true});const result={scope,views:[],checks:[],errors:[]}
const note='نتیجهٔ اصلاح‌شدهٔ آزمایشی در مرورگر'
async function view(page,name,selector){
 await page.evaluate(source=>{const script=document.createElement('script');script.nonce=document.querySelector('script[nonce]')?.nonce||'';script.textContent=source;document.head.appendChild(script)},fs.readFileSync(require.resolve('axe-core'),'utf8'))
 const violations=await page.locator(selector).evaluate(root=>window.axe.run(root,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(value=>value.violations))
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
 await page.locator(selector).screenshot({path:path.join(out,name+'-surface.png'),animations:'disabled',caret:'initial'});await page.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled',caret:'initial'})
 result.views.push({name,overflow,violations:violations.map(value=>value.id)});assert.equal(violations.length,0,name+JSON.stringify(violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));assert(!overflow,name+' overflow')
}
;(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const context=await browser.newContext({baseURL:f.baseURL,locale:'fa-IR',viewport:{width:1440,height:980}});await context.addCookies(scope==='admin'?f.adminCookies:f.buyerCookies)
 await context.route('**/*',route=>new URL(route.request().url()).origin===f.baseURL||/^(data|blob):/.test(route.request().url())?route.continue():route.abort())
 const page=await context.newPage();page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);page.on('pageerror',error=>result.errors.push(error.message));page.on('response',response=>{if(response.status()>=500&&new URL(response.url()).origin===f.baseURL&&new URL(response.url()).pathname.startsWith('/api/'))result.errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`)})
 try{
  if(scope==='admin'&&!process.argv.includes('--preview')){
   await page.goto(`/admin/store/orders/${f.orderId}`,{waitUntil:'domcontentloaded'});const panel=page.locator('section[aria-labelledby="line-delivery-title"]');await panel.getByRole('button',{name:'ثبت اصلاحیهٔ تحویل',exact:true}).click()
   await panel.getByLabel('دلیل اصلاحیه').selectOption('CLARIFICATION');await panel.getByLabel('توضیح برای خریدار').fill(note)
   const uploaded=page.waitForResponse(response=>response.url().includes(`/api/admin/store/orders/${f.orderId}/files?lineId=${f.lineId}`)&&response.request().method()==='POST')
   await panel.getByLabel('افزودن فایل برای خریدار',{exact:true}).setInputFiles({name:'browser-correction.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic correction attachment')})
   assert.equal((await uploaded).status(),200)
   const target=`/api/admin/store/orders/${f.orderId}/lines/${f.lineId}`,requests=[];let committed,replayed
   await page.route('**'+target,async route=>{if(route.request().method()!=='PATCH')return route.continue();requests.push(route.request().postData());const response=await route.fetch();assert.equal(response.status(),200);const data=await response.json();if(requests.length===1){committed=data;await route.abort('failed')}else{replayed=data;await route.fulfill({response})}})
   await panel.getByRole('button',{name:'ثبت نهایی اصلاحیه',exact:true}).click();await panel.getByRole('alert').waitFor()
   await panel.getByRole('button',{name:'ثبت نهایی اصلاحیه',exact:true}).click();await panel.getByRole('status').filter({hasText:'اصلاحیهٔ تحویل'}).waitFor()
   assert.equal(requests.length,2);assert.equal(requests[0],requests[1]);assert.equal(committed.line.version,f.currentVersion+1);assert.equal(replayed.line.version,committed.line.version)
   result.checks.push('Actual private file upload and correction; lost committed PATCH response retried with exact same UUID/body and returned same version')
   fs.writeFileSync(path.join(out,'published.json'),JSON.stringify({version:committed.line.version,note}))
   await page.unroute('**'+target)
  }else if(scope==='buyer'){
   assert.equal((await page.request.get(`/api/store/orders/${f.orderId}/services`)).status(),200,'cold services route must initialize without a circular import failure')
   result.checks.push('Cold services API initializes successfully before the buyer page; no unexpected API5xx during acceptance')
   await page.goto(`/dashboard/orders/${f.orderId}`,{waitUntil:'domcontentloaded'});const group=page.getByRole('region',{name:'سابقهٔ نسخه‌های تحویل'});await group.getByLabel('نسخهٔ تحویل',{exact:true}).waitFor()
   const line=page.locator('article').filter({has:group});await line.getByRole('button',{name:'نمایش جزئیات تحویل',exact:true}).click();await line.getByText(note,{exact:true}).waitFor()
   const download=line.getByRole('link',{name:'دریافت فایل',exact:true}).last();const pending=page.waitForEvent('download');await download.click();const downloaded=await pending;assert(fs.readFileSync(await downloaded.path(),'utf8').includes('Synthetic correction attachment'))
   await group.getByLabel('نسخهٔ تحویل',{exact:true}).selectOption('1');await line.getByRole('button',{name:'نمایش جزئیات تحویل',exact:true}).click();await line.getByRole('button',{name:'نمایش',exact:true}).click();await line.getByText(f.originalSecret,{exact:true}).waitFor()
   await line.getByRole('button',{name:'پنهان',exact:true}).click();assert.equal(await line.getByText(note,{exact:true}).count(),0,'historical result never mixes in latest note')
   await group.getByLabel('نسخهٔ تحویل',{exact:true}).selectOption(String(f.currentVersion+1));await line.getByRole('button',{name:'نمایش جزئیات تحویل',exact:true}).click();await line.getByText(note,{exact:true}).waitFor()
   result.checks.push('Actual buyer latest result/private download, explicit original version with masked/revealed secret, return to current version without mixing history')
  }
  for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light'],[390,'dark']]){
   if(page.url()==='about:blank')await page.goto(`/admin/store/orders/${f.orderId}`,{waitUntil:'domcontentloaded'})
   await page.setViewportSize({width,height:980});await context.addCookies([{name:'theme',value:theme,url:f.baseURL}]);await page.reload({waitUntil:'domcontentloaded'})
   const selector=scope==='admin'?'section[aria-labelledby="line-delivery-title"]':'section[aria-label="وضعیت تحویل هر کالای مجازی"]'
   if(scope==='admin'){
    const panel=page.locator(selector);await panel.getByRole('button',{name:'ثبت اصلاحیهٔ تحویل',exact:true}).click()
    await panel.locator('small[id]').filter({hasText:'حداکثر'}).waitFor()
    const loaded=page.waitForResponse(response=>response.url().endsWith(`/api/admin/store/orders/${f.orderId}/lines/${f.lineId}`)&&response.request().method()==='GET')
    await panel.getByRole('button',{name:'بارگذاری جزئیات نسخهٔ فعلی برای اصلاح',exact:true}).click();assert.equal((await loaded).status(),200)
    await page.waitForFunction(value=>[...document.querySelectorAll('textarea')].some(node=>node.value===value),note)
    await panel.getByRole('button',{name:'ثبت نهایی اصلاحیه',exact:true}).scrollIntoViewIfNeeded()
   }
   else{await page.getByLabel('نسخهٔ تحویل',{exact:true}).waitFor();await page.locator(selector).getByRole('button',{name:'نمایش جزئیات تحویل',exact:true}).click()}
   const prompt=page.getByRole('dialog',{name:'اعلان‌ها'});if(await prompt.isVisible())await prompt.getByRole('button',{name:'بعداً',exact:true}).click()
   await view(page,`${scope}-${width}-${theme}`,selector)
  }
  assert.deepEqual(result.errors,[])
 }catch(error){await page.screenshot({path:path.join(out,`failure-${scope}.png`),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(out,`failure-${scope}.txt`),(await page.locator('body').innerText()).slice(0,12000));throw error}
}finally{fs.writeFileSync(path.join(out,`results-${scope}${process.argv.includes('--preview')?'-preview':''}.json`),JSON.stringify(result,null,2));await browser.close()};console.log(JSON.stringify(result))})().catch(error=>{console.error(error);process.exitCode=1})
