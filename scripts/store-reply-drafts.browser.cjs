const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright')
const f=JSON.parse(fs.readFileSync('var/professional/reply-drafts.private.json','utf8'));assert.equal(f.baseURL,'http://localhost:3128')
const out='var/professional/reply-drafts-browser';fs.mkdirSync(out,{recursive:true});const result={views:[],checks:[],errors:[]}
const endpoint=`/api/admin/store/orders/${f.orderId}/expert-ticket`
async function view(page,name){
 await page.evaluate(source=>{const script=document.createElement('script');script.nonce=document.querySelector('script[nonce]')?.nonce||'';script.textContent=source;document.head.appendChild(script)},fs.readFileSync(require.resolve('axe-core'),'utf8'))
 const root=page.locator('#expert-order-ticket form:has(summary:text-is("پاسخ آماده با پیش‌نمایش"))'),violations=await root.evaluate(root=>window.axe.run(root,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(value=>value.violations))
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
 await root.screenshot({path:path.join(out,name+'-surface.png'),animations:'disabled',caret:'initial'});await page.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled',caret:'initial'})
 result.views.push({name,overflow,violations:violations.map(value=>value.id)});assert.equal(violations.length,0,name+JSON.stringify(violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));assert(!overflow,name+' overflow')
}
;(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const context=await browser.newContext({baseURL:f.baseURL,locale:'fa-IR',viewport:{width:1440,height:980}});await context.addCookies(f.adminCookies)
 await context.route('**/*',route=>new URL(route.request().url()).origin===f.baseURL||/^(data|blob):/.test(route.request().url())?route.continue():route.abort())
 const page=await context.newPage();page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);page.on('pageerror',error=>result.errors.push(error.message));page.on('response',response=>{if(response.status()>=500&&new URL(response.url()).origin===f.baseURL&&new URL(response.url()).pathname.startsWith('/api/'))result.errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`)})
 let sends=0;page.on('request',request=>{if(new URL(request.url()).pathname===endpoint&&request.method()==='POST')sends++})
 const panel=page.locator('#expert-order-ticket'),form=panel.locator('form').filter({has:page.getByText('پاسخ آماده با پیش‌نمایش',{exact:true})})
 try{
  const ready=page.waitForResponse(response=>new URL(response.url()).pathname===endpoint&&response.request().method()==='GET'&&response.status()===200,{timeout:120000})
  await page.goto(`/admin/store/orders/${f.orderId}`,{waitUntil:'domcontentloaded'});await ready;console.log('Thread ready')
  await panel.getByRole('button',{name:'ارسال پیام',exact:true}).click();console.log('Composer opened');await form.getByText('پاسخ آماده با پیش‌نمایش',{exact:true}).click();await form.getByLabel('متن پیشنهادی',{exact:true}).selectOption('details');console.log('Draft selected')
  const preview=form.getByRole('region',{name:'پیش‌نمایش متن پیشنهادی'});await preview.getByText(new RegExp(f.productName)).waitFor();assert.equal(await form.getByRole('textbox',{name:'متن پیام',exact:false}).inputValue(),'')
  assert.equal(sends,0);const before=(await (await page.request.get(endpoint)).json()).ticket;assert.equal(before.messages.length,f.beforeMessages,'preview creates no server message')
  const expected=await preview.locator('p').innerText();await preview.getByRole('button',{name:'استفاده در پیش‌نویس',exact:true}).click();assert.equal(await form.getByRole('textbox',{name:'متن پیام',exact:false}).inputValue(),expected);assert.equal(sends,0);assert(await form.getByRole('textbox',{name:'متن پیام',exact:false}).evaluate(node=>document.activeElement===node),'Apply restores editing focus')
  await form.getByRole('textbox',{name:'متن پیام',exact:false}).fill(expected+' بررسی آزمایشی.')
  const sent=page.waitForResponse(response=>new URL(response.url()).pathname===endpoint&&response.request().method()==='POST')
  await form.getByRole('button',{name:'ارسال درخواست پاسخ',exact:true}).click();const response=await sent;assert.equal(response.status(),200);assert.equal(response.request().postDataJSON().purpose,'detail');assert.equal(sends,1)
  const snapshot=await response.json();assert.equal(snapshot.ticket.messages.length,f.beforeMessages+1);assert(snapshot.ticket.messages.some(item=>item.text.includes('بررسی آزمایشی.')))
  result.checks.push('Actual personalized preview/apply makes zero POST/message writes, restores textarea focus, preserves editing and sends exactly once only after the original manual action')
  for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light'],[390,'dark']]){
   await page.setViewportSize({width,height:980});await context.addCookies([{name:'theme',value:theme,url:f.baseURL}]);await page.reload({waitUntil:'domcontentloaded'});await panel.getByRole('button',{name:'ارسال پیام',exact:true}).click();console.log('Composer opened');await form.getByText('پاسخ آماده با پیش‌نمایش',{exact:true}).click();await form.getByLabel('متن پیشنهادی',{exact:true}).selectOption('review');await preview.getByText(new RegExp(f.productName)).waitFor()
   const prompt=page.getByRole('dialog',{name:'اعلان‌ها'});if(await prompt.isVisible())await prompt.getByRole('button',{name:'بعداً',exact:true}).click()
   await view(page,`${width}-${theme}`)
  }
  assert.equal(sends,1,'theme/preview changes never send another message');assert.deepEqual(result.errors,[])
 }catch(error){await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.txt'),(await page.locator('body').innerText()).slice(0,12000));throw error}
}finally{fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));await browser.close()};console.log(JSON.stringify(result))})().catch(error=>{console.error(error);process.exitCode=1})
