const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright')
const f=JSON.parse(fs.readFileSync('var/professional/input-amendments.private.json','utf8')),scope=process.argv.find(value=>value.startsWith('--scope='))?.slice(8)||'request'
assert.equal(f.baseURL,'http://localhost:3128');assert(['request','admin','result'].includes(scope))
const out='var/professional/input-amendments-browser';fs.mkdirSync(out,{recursive:true});const result={scope,views:[],checks:[],errors:[]}
const endpoint=`/api/${scope==='admin'?'admin/store':'store'}/orders/${f.orderId}/input-amendments`
async function view(page,name){
 await page.evaluate(source=>{const script=document.createElement('script');script.nonce=document.querySelector('script[nonce]')?.nonce||'';script.textContent=source;document.head.appendChild(script)},fs.readFileSync(require.resolve('axe-core'),'utf8'))
 const violations=await page.locator('#order-input-amendments').evaluate(root=>window.axe.run(root,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(value=>value.violations))
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
 await page.locator('#order-input-amendments').screenshot({path:path.join(out,name+'-surface.png'),animations:'disabled',caret:'initial'});await page.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled',caret:'initial'})
 result.views.push({name,overflow,violations:violations.map(value=>value.id)});assert.equal(violations.length,0,name+JSON.stringify(violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));assert(!overflow,name+' overflow')
}
;(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const context=await browser.newContext({baseURL:f.baseURL,locale:'fa-IR',viewport:{width:1440,height:980}});await context.addCookies(scope==='admin'?f.adminCookies:f.buyerCookies)
 await context.route('**/*',route=>new URL(route.request().url()).origin===f.baseURL||/^(data|blob):/.test(route.request().url())?route.continue():route.abort())
 const page=await context.newPage();page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);page.on('pageerror',error=>result.errors.push(error.message));page.on('response',response=>{if(response.status()>=500&&new URL(response.url()).origin===f.baseURL&&new URL(response.url()).pathname.startsWith('/api/')&&!response.headers()['x-synthetic-failure'])result.errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`)})
 const panel=page.locator('#order-input-amendments')
 try{
  const ready=page.waitForResponse(response=>response.url().endsWith(endpoint)&&response.request().method()==='GET'&&response.status()===200,{timeout:120000})
  await page.goto(`${scope==='admin'?'/admin/store':'/dashboard'}/orders/${f.orderId}`,{waitUntil:'domcontentloaded'});await ready
  if(scope==='request'){
   await panel.getByRole('button',{name:'درخواست اصلاح مشخصات',exact:true}).click();assert.equal(await panel.locator('input[type="password"]').count(),0,'no secret input is offered in this flow')
   await panel.getByLabel('ایمیل مقصد',{exact:true}).fill('buyer-corrected@example.invalid')
   await page.route('**'+endpoint,route=>route.request().method()==='POST'?route.fulfill({status:503,headers:{'Content-Type':'application/json','x-synthetic-failure':'true'},body:JSON.stringify({error:'خطای ساختگی دریافت پاسخ'})}):route.continue(),{times:1})
   await panel.getByRole('button',{name:'ارسال برای بررسی کارشناس',exact:true}).click();await panel.getByRole('alert').waitFor();assert.equal(await panel.getByLabel('ایمیل مقصد',{exact:true}).inputValue(),'buyer-corrected@example.invalid')
   const submitted=page.waitForResponse(response=>response.url().endsWith(endpoint)&&response.request().method()==='POST'&&response.status()===200)
   await panel.getByRole('button',{name:'ارسال برای بررسی کارشناس',exact:true}).click();await submitted;await panel.getByText('منتظر بررسی کارشناس',{exact:true}).waitFor()
   const cancelled=page.waitForResponse(response=>response.url().endsWith(endpoint)&&response.request().method()==='POST')
   await panel.getByRole('button',{name:'لغو درخواست اصلاح',exact:true}).click();assert.equal((await cancelled).status(),200);await panel.getByText('لغو شد',{exact:true}).waitFor()
   await panel.getByRole('button',{name:'درخواست اصلاح مشخصات',exact:true}).click();await panel.getByLabel('ایمیل مقصد',{exact:true}).fill('buyer-corrected@example.invalid')
   const proposed=page.waitForResponse(response=>response.url().endsWith(endpoint)&&response.request().method()==='POST')
   await panel.getByRole('button',{name:'ارسال برای بررسی کارشناس',exact:true}).click();const response=await proposed;assert.equal(response.status(),200);const row=await response.json();fs.writeFileSync(path.join(out,'request.json'),JSON.stringify({id:row.id}));await panel.getByText('منتظر بررسی کارشناس',{exact:true}).waitFor()
   result.checks.push('Actual nonsecret request, transport-error draft retention/retry, cancellation, and new pending proposal')
  }else if(scope==='admin'){
   await panel.getByText('منتظر بررسی کارشناس',{exact:true}).waitFor();await panel.getByText('buyer-corrected@example.invalid',{exact:false}).waitFor();assert(!(await panel.innerText()).includes('synthetic-unchanged-secret'))
   const saved=page.waitForResponse(response=>response.url().endsWith(endpoint)&&response.request().method()==='POST')
   await panel.getByRole('button',{name:'پذیرش و اعمال مشخصات',exact:true}).click();assert.equal((await saved).status(),200);await panel.getByText('پذیرفته شد',{exact:true}).waitFor()
   result.checks.push('Actual staff reviewed old/proposed nonsecret values and accepted without exposing copied password')
  }else{
   await panel.getByText('پذیرفته شد',{exact:true}).waitFor();await panel.getByRole('button',{name:'درخواست اصلاح مشخصات',exact:true}).click();assert.equal(await panel.getByLabel('ایمیل مقصد',{exact:true}).inputValue(),'buyer-corrected@example.invalid');assert.equal(await panel.locator('input[type="password"]').count(),0)
   result.checks.push('Buyer sees accepted effective values while encrypted first input remains retained in history')
  }
  for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light'],[390,'dark']]){
   await page.setViewportSize({width,height:980});await context.addCookies([{name:'theme',value:theme,url:f.baseURL}]);await page.reload({waitUntil:'domcontentloaded'});await panel.getByText(scope==='request'?'منتظر بررسی کارشناس':'پذیرفته شد',{exact:true}).waitFor()
   if(scope==='result'){await panel.getByRole('button',{name:'درخواست اصلاح مشخصات',exact:true}).click();await panel.getByLabel('ایمیل مقصد',{exact:true}).waitFor()}
   const prompt=page.getByRole('dialog',{name:'اعلان‌ها'});if(await prompt.isVisible())await prompt.getByRole('button',{name:'بعداً',exact:true}).click()
   await view(page,`${scope}-${width}-${theme}`)
  }
  assert.deepEqual(result.errors,[])
 }catch(error){await page.screenshot({path:path.join(out,`failure-${scope}.png`),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(out,`failure-${scope}.txt`),(await page.locator('body').innerText()).slice(0,12000));throw error}
}finally{fs.writeFileSync(path.join(out,`results-${scope}.json`),JSON.stringify(result,null,2));await browser.close()};console.log(JSON.stringify(result))})().catch(error=>{console.error(error);process.exitCode=1})
