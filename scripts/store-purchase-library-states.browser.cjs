const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright')
const f=JSON.parse(fs.readFileSync(process.argv[2]||'var/purchase/fixture.private.json','utf8')),out=path.resolve('var/purchase/browser')
assert.equal(f.baseURL,'http://localhost:3127')
let browser
const result={checks:[],views:[],errors:[]}
;(async()=>{
 browser=await chromium.launch({channel:'msedge',headless:true})
 const ctx=await browser.newContext({baseURL:f.baseURL,permissions:['clipboard-read','clipboard-write'],viewport:{width:768,height:980},reducedMotion:'reduce'});await ctx.addCookies(f.buyerCookies)
 ctx.setDefaultTimeout(30000);ctx.setDefaultNavigationTimeout(120000)
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===f.baseURL?r.continue():r.abort('blockedbyclient'))
 const p=await ctx.newPage();p.on('pageerror',e=>result.errors.push(e.message))
 const pattern='**/api/me/store-purchases?*'
 await p.route(pattern,r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic retry fixture'})}))
 await p.goto('/dashboard/purchases',{waitUntil:'domcontentloaded'});await p.getByRole('alert').filter({hasText:'بارگذاری خریدها ناموفق بود.'}).waitFor()
 await p.unroute(pattern);await p.getByRole('button',{name:'تلاش دوباره',exact:true}).click()
 const search=p.getByRole('searchbox',{name:'جست‌وجو در خریدها'});await search.fill('اکانت و فایل');await p.getByText('اکانت و فایل و لایسنس آزمایشی',{exact:true}).first().waitFor()
 await search.focus();await p.keyboard.press('Tab');assert.equal(await p.getByRole('combobox',{name:'همهٔ وضعیت‌ها'}).evaluate(el=>el===document.activeElement),true)
 const detailPattern=`**/api/store/orders/${f.browserOrder}/lines/${f.browserLines[1].id}`
 await p.route(detailPattern,r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":"synthetic detail failure"}'}))
 await p.getByRole('button',{name:/نمایش اطلاعات تحویل/}).first().click();await p.getByRole('alert').filter({hasText:'بارگذاری خریدها ناموفق بود.'}).waitFor()
 await p.unroute(detailPattern);await p.getByRole('button',{name:'تلاش دوباره',exact:true}).click();await p.getByText('qa@example.invalid',{exact:true}).waitFor()
 assert.equal(await p.getByText('Synthetic-Purchase-Password',{exact:true}).count(),0)
 await p.getByRole('button',{name:'نمایش · رمز عبور',exact:true}).click();await p.getByRole('button',{name:'کپی رمز عبور',exact:true}).click();assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),'Synthetic-Purchase-Password')
 result.checks.push('list/detail HTTP failures show retry; keyboard navigation and explicit secret reveal/copy work')
 await search.fill('هیچ-محصول-آزمایشی-با-این-نام-نیست');await p.getByText('موردی پیدا نشد.',{exact:true}).waitFor()
 await search.fill('Expired account');await p.getByRole('combobox',{name:'همهٔ وضعیت‌ها'}).selectOption('expired');await p.getByText('Expired account',{exact:true}).waitFor();await p.getByRole('button',{name:/نمایش اطلاعات تحویل/}).click();assert.equal(await p.getByText('synthetic-expired-secret',{exact:true}).count(),0)
 await search.fill('Refunded account');await p.getByRole('combobox',{name:'همهٔ وضعیت‌ها'}).selectOption('revoked');await p.getByText('Refunded account',{exact:true}).waitFor();await p.getByRole('button',{name:/نمایش اطلاعات تحویل/}).click();assert.equal(await p.getByText('synthetic-refunded-secret',{exact:true}).count(),0)
 result.checks.push('empty, known-expired and refunded filters show no secret results')
 for(const theme of ['light','dark']){
  await ctx.addCookies([{name:'theme',value:theme,url:f.baseURL}]);await p.reload({waitUntil:'domcontentloaded'});await search.fill('اکانت و فایل');await p.getByText('اکانت و فایل و لایسنس آزمایشی',{exact:true}).first().waitFor()
  await p.evaluate(source=>{const s=document.createElement('script');s.nonce=document.querySelector('script[nonce]')?.nonce||'';s.textContent=source;document.head.appendChild(s)},fs.readFileSync(require.resolve('axe-core'),'utf8'))
  const violations=await p.locator('section:has(h1:text-is("محصولات مجازی من"))').evaluate(root=>window.axe.run(root,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(v=>v.violations.map(r=>r.id)))
  const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);result.views.push({width:768,theme,overflow,violations});assert(!overflow);assert.deepEqual(violations,[]);await p.screenshot({path:path.join(out,`library-states-768-${theme}.png`),caret:'initial',fullPage:true,animations:'disabled'})
 }
 assert.deepEqual(result.errors,[])
})().catch(e=>{result.failure=e.stack;process.exitCode=1}).finally(async()=>{fs.writeFileSync(path.join(out,'states-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));await browser?.close()})
