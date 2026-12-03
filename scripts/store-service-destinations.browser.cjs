const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright')
const fixture=JSON.parse(fs.readFileSync('var/professional/destinations.private.json','utf8')),scope=process.argv.find(value=>value.startsWith('--scope='))?.slice(8)||'management'
assert.equal(fixture.baseURL,'http://localhost:3128');assert(['admin','management','buybox'].includes(scope))
const out='var/professional/destinations-browser';fs.mkdirSync(out,{recursive:true})
const result={scope,views:[],checks:[],errors:[]}
async function view(page,name,selector){
 await page.evaluate(source=>{const script=document.createElement('script');script.nonce=document.querySelector('script[nonce]')?.nonce||'';script.textContent=source;document.head.appendChild(script)},fs.readFileSync(require.resolve('axe-core'),'utf8'))
 const violations=await page.locator(selector).evaluate(root=>window.axe.run(root,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(value=>value.violations))
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
 await page.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled',caret:'initial'})
 await page.locator(selector).screenshot({path:path.join(out,name+'-surface.png'),animations:'disabled',caret:'initial'})
 result.views.push({name,overflow,violations:violations.map(value=>value.id)});assert.equal(violations.length,0,name+JSON.stringify(violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));assert(!overflow,name+' overflow')
}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
  const context=await browser.newContext({baseURL:fixture.baseURL,locale:'fa-IR',viewport:{width:1440,height:980}})
  await context.addCookies(scope==='admin'?fixture.adminCookies:fixture.buyerCookies)
  await context.route('**/*',route=>new URL(route.request().url()).origin===fixture.baseURL||/^(data|blob):/.test(route.request().url())?route.continue():route.abort())
  const page=await context.newPage();page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);page.on('pageerror',error=>result.errors.push(error.message))
  try{
   if(scope==='admin'){
    await page.goto(`/admin/store/products/${fixture.destinationProduct.id}`,{waitUntil:'domcontentloaded'})
    const section=page.locator('#sa-ask');await section.waitFor()
    console.log('Admin editor ready')
    const first=section.locator('.oa-field').first();await first.getByLabel('استفاده از مقصد ذخیره‌شده').selectOption('account')
    const pending=page.waitForResponse(response=>response.request().method()==='PATCH'&&response.url().includes('/api/admin/cms?type=products'))
    console.log('Admin mapping selected')
    await page.getByRole('button',{name:'ذخیرهٔ تغییرات',exact:true}).click();console.log('Save clicked');assert.equal((await pending).status(),200);console.log('Mapping saved')
    await page.reload({waitUntil:'domcontentloaded'});assert.equal(await first.getByLabel('استفاده از مقصد ذخیره‌شده').inputValue(),'account')
    assert.equal(await section.locator('.oa-field').nth(1).getByLabel('استفاده از مقصد ذخیره‌شده').count(),0,'secret field cannot be mapped')
    result.checks.push('Actual Admin mapping save/reload; secret field cannot be mapped')
   }
   if(scope==='management'){
    const loaded=page.waitForResponse(response=>response.url().endsWith('/api/me/store-destinations')&&response.request().method()==='GET'&&response.status()===200,{timeout:120000})
    await page.goto('/dashboard/service-destinations',{waitUntil:'domcontentloaded'});await loaded;const form=page.locator('form').filter({has:page.getByLabel('نام مقصد')})
    await form.getByLabel('نام مقصد').fill('حساب کاری آزمایشی');await form.getByLabel('ایمیل',{exact:true}).fill('buyer@example.invalid');await form.getByLabel('شناسهٔ حساب',{exact:true}).fill('BuyerName');await form.getByLabel('منطقه',{exact:true}).fill('US')
    const pending=page.waitForResponse(response=>response.url().endsWith('/api/me/store-destinations')&&response.request().method()==='POST')
    await form.getByRole('button',{name:'ذخیرهٔ مقصد',exact:true}).click();const saved=await pending;assert.equal(saved.status(),201);const destination=(await saved.json()).destination
    await page.getByText('مقصد ذخیره شد',{exact:true}).waitFor();await page.reload({waitUntil:'domcontentloaded'})
    const card=page.locator('li').filter({has:page.getByRole('heading',{name:'حساب کاری آزمایشی',exact:true})});await card.getByRole('button',{name:'ویرایش',exact:true}).click()
    await form.getByLabel('شناسهٔ حساب',{exact:true}).fill('ChangedBuyerName')
    const patched=page.waitForResponse(response=>response.url().endsWith('/api/me/store-destinations')&&response.request().method()==='PATCH')
    await form.getByRole('button',{name:'ذخیرهٔ مقصد',exact:true}).click();assert.equal((await patched).status(),200);await card.getByText('ChangedBuyerName',{exact:true}).waitFor()
    fs.writeFileSync(path.join(out,'selected.json'),JSON.stringify({id:destination.id,label:'حساب کاری آزمایشی',account:'ChangedBuyerName'}))
    result.checks.push('Actual create, reload, edit and versioned save')
   }
   if(scope==='buybox'){
    const saved=JSON.parse(fs.readFileSync(path.join(out,'selected.json'),'utf8'))
    await page.goto(`/products/${fixture.destinationProduct.slug}`,{waitUntil:'domcontentloaded'});const ask=page.locator('fieldset.sx-ask')
    await ask.getByLabel('مقصد ذخیره‌شده',{exact:true}).selectOption(String(saved.id));assert.equal(await ask.getByLabel('شناسهٔ مقصد آزمایشی').inputValue(),'')
    await ask.getByLabel('رمز آزمایشی').fill('synthetic-secret-remains')
    await ask.getByRole('button',{name:'استفاده از این مقصد',exact:true}).click()
    assert.equal(await ask.getByLabel('شناسهٔ مقصد آزمایشی').inputValue(),saved.account);assert.equal(await ask.getByLabel('رمز آزمایشی').inputValue(),'synthetic-secret-remains')
    const added = page.waitForResponse(response=>response.url().endsWith('/api/cart')&&response.request().method()==='POST')
    await page.getByRole('button',{name:'افزودن به سبد خرید',exact:true}).click();const addedResponse=await added;assert.equal(addedResponse.status(),200)
    const before=(await addedResponse.json()).cart
    const destinations=await (await page.request.get('/api/me/store-destinations')).json();const current=destinations.destinations.find(item=>item.id===saved.id)
    const changed=await page.request.patch('/api/me/store-destinations',{headers:{Origin:fixture.baseURL},data:{id:current.id,version:current.version,destination:{label:current.label,email:current.email,account:'LaterProfileValue',region:current.region}}});assert.equal(changed.status(),200)
    const after=(await (await page.request.get('/api/cart')).json()).cart
    assert.deepEqual(after.lines,before.lines,'changing a saved profile never rewrites cart input snapshots')
    assert(before.lines.some(line=>line.productId===fixture.destinationProduct.id),'actual cart contains the configured service')
    result.checks.push('Explicit profile selection leaves fields unchanged until Apply; compatible mapping fills only account and preserves secret; real cart input remains unchanged after later saved-profile edit')
   }
   for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light'],[390,'dark']]){
    await page.setViewportSize({width,height:980});await context.addCookies([{name:'theme',value:theme,url:fixture.baseURL}]);await page.reload({waitUntil:'domcontentloaded'})
    const selector=scope==='admin'?'#sa-ask':scope==='buybox'?'fieldset.sx-ask':'section:has(> header > h1:text-is("مقصدهای ذخیره‌شده"))'
    await page.locator(selector).waitFor()
    if(scope==='management')await page.getByRole('heading',{name:'حساب کاری آزمایشی',exact:true}).waitFor()
    if(scope==='buybox'){await page.getByLabel('مقصد ذخیره‌شده',{exact:true}).selectOption(JSON.parse(fs.readFileSync(path.join(out,'selected.json'),'utf8')).id.toString());await page.getByRole('button',{name:'استفاده از این مقصد',exact:true}).click()}
    const prompt=page.getByRole('dialog',{name:'اعلان‌ها'});if(await prompt.isVisible())await prompt.getByRole('button',{name:'بعداً',exact:true}).click()
    await view(page,`${scope}-${width}-${theme}`,selector)
   }
   assert.deepEqual(result.errors,[])
  }catch(error){await page.screenshot({path:path.join(out,`failure-${scope}.png`),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(out,`failure-${scope}.txt`),(await page.locator('body').innerText()).slice(0,12000));throw error}
 }finally{fs.writeFileSync(path.join(out,`results-${scope}.json`),JSON.stringify(result,null,2));await browser.close()}
 console.log(JSON.stringify(result))
})().catch(error=>{console.error(error);process.exitCode=1})
