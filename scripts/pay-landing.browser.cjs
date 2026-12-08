// Read-only local Pay UI regression. Requires npm ci, an installed Playwright browser,
// and the local /pay module enabled. Never submits authentication or payment forms.
const {chromium}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const label='pay';
const axeSource=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const projectRoot=path.resolve(__dirname,'..');
const timestamp=new Date().toISOString().replace(/[:.]/g,'-');
const outputDir=path.join(projectRoot,'.mobocom','pay-landing-browser',`${label}-${timestamp}`);
fs.mkdirSync(outputDir,{recursive:true});
const resultFile=path.join(outputDir,`${label}.json`);
const results=[];
let browser;
let regressionError;

(async()=>{
 try{
  browser=await chromium.launch({headless:true,args:['--no-proxy-server']});
  for(const width of [1440,390])for(const theme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height:1000},locale:'fa-IR',colorScheme:theme});
   await context.route('**/*',route=>route.request().headers()['next-router-prefetch']==='1'?route.abort():route.continue());
   const page=await context.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    let response;
    let navigationRetry=false;
    try{response=await page.goto('http://localhost:3000/pay',{waitUntil:'domcontentloaded',timeout:90000})}
    catch(error){
     if(!String(error).includes('ERR_EMPTY_RESPONSE'))throw error;
     navigationRetry=true;
     await page.waitForTimeout(1000);
     response=await page.goto('http://localhost:3000/pay',{waitUntil:'domcontentloaded',timeout:90000});
    }
    assert(response,'PAY_LANDING_REGRESSION_FAILED: navigation returned no response');
    assert.equal(response.status(),200,'PAY_LANDING_REGRESSION_FAILED: /pay did not return HTTP 200');
    const main=page.locator('main:has(#pay-title)');
    await main.waitFor({state:'visible',timeout:45000});
    const link=main.getByRole('link',{name:'داشبورد پذیرندگان',exact:false});
    await page.waitForFunction(el=>Object.keys(el).some(k=>k.startsWith('__reactProps')),await link.elementHandle(),{timeout:45000});
    if(await page.locator('html').getAttribute('data-theme')!==theme){
     const name=theme==='dark'?'فعال کردن حالت تاریک':'فعال کردن حالت روشن';
     await Promise.all([
      page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),
      page.getByRole('button',{name,exact:true}).click({noWaitAfter:true})
     ]);
     await main.waitFor({state:'visible',timeout:45000});
    }
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme,'PAY_LANDING_REGRESSION_FAILED: actual cookie-driven theme');
    await page.waitForLoadState('load',{timeout:60000});
    await page.waitForFunction(()=>getComputedStyle(document.body).marginTop==='0px'&&getComputedStyle(document.documentElement).getPropertyValue('--sds-color-background-default-default').trim()!=='',{},{timeout:60000});
    await page.waitForFunction(()=>document.fonts.status==='loaded',{},{timeout:30000});
    const metrics=await main.evaluate(el=>{
     const rect=n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height}};
     const articles=[...el.querySelectorAll('#services article')];
     const figure=el.querySelector('figure');
     return{viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,main:rect(el),
      figure:rect(figure),cards:articles.map(rect),theme:document.documentElement.dataset.theme,
      previewBackground:getComputedStyle(figure).backgroundColor,
      clipped:[...el.querySelectorAll('a,button,input,select,textarea,summary,figure,article')].filter(n=>{const r=n.getBoundingClientRect();return r.right>innerWidth+1||r.left< -1}).length};
    });
    assert.equal(metrics.cards.length,4,'PAY_LANDING_REGRESSION_FAILED: expected four peer service cards');
    if(width===1440){
     assert(metrics.cards.every(card=>Math.abs(card.y-metrics.cards[0].y)<=1),'PAY_LANDING_REGRESSION_FAILED: cards are not on one row at 1440px');
     assert(metrics.cards.every(card=>Math.abs(card.width-metrics.cards[0].width)<=1),'PAY_LANDING_REGRESSION_FAILED: card widths differ at 1440px');
    }
    if(width===390){
     assert(metrics.cards.every(card=>Math.abs(card.x-metrics.cards[0].x)<=1),'PAY_LANDING_REGRESSION_FAILED: cards do not share the same x position at 390px');
     assert(metrics.cards.every(card=>Math.abs(card.width-metrics.cards[0].width)<=1),'PAY_LANDING_REGRESSION_FAILED: card widths differ at 390px');
    }
    assert.equal(metrics.clipped,0,'PAY_LANDING_REGRESSION_FAILED: clipped controls detected');
    assert(metrics.documentWidth<=width+1,'PAY_LANDING_REGRESSION_FAILED: page overflow detected');
    await page.evaluate(axeSource);
    const audit=await main.evaluate(async el=>{
     const data=await window.axe.run(el,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}});
     return{violations:data.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),incomplete:data.incomplete.map(x=>x.id)};
    });
    assert.equal(audit.violations.length,0,'PAY_LANDING_REGRESSION_FAILED: axe violations detected');
    await link.focus();
    const focus=await link.evaluate(el=>{const s=getComputedStyle(el);return{style:s.outlineStyle,width:s.outlineWidth}});
    assert.notEqual(focus.style,'none','PAY_LANDING_REGRESSION_FAILED: focus ring is not visible');
    assert(parseFloat(focus.width)>=2,'PAY_LANDING_REGRESSION_FAILED: focus ring is thinner than 2px');
    const summary=main.locator('details > summary').first();
    await summary.focus();
    await page.keyboard.press('Enter');
    assert.equal(await summary.evaluate(el=>el.parentElement.open),true,'FAQ keyboard opens');
    await page.keyboard.press('Enter');
    assert.equal(await summary.evaluate(el=>el.parentElement.open),false,'FAQ keyboard closes');
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme,'theme remains active after interactions');
    assert.equal(errors.length,0,'PAY_LANDING_REGRESSION_FAILED: page errors detected');
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:path.join(outputDir,`${label}-${width}-${theme}.png`),fullPage:true});
    await main.locator('figure').screenshot({path:path.join(outputDir,`${label}-preview-${width}-${theme}.png`)});
    const record={width,theme,metrics,audit,focus,keyboardFAQ:true,pageErrors:errors,navigationRetry};
    results.push(record);
    console.log(JSON.stringify({label,width,theme,violations:audit.violations,metrics,focus,pageErrors:errors}));
   }finally{await context.close()}
  }
  assert.equal(results.length,4,'PAY_LANDING_REGRESSION_FAILED: expected four viewport/theme checks');
 }catch(error){regressionError=error}
 finally{
  fs.writeFileSync(resultFile,JSON.stringify(results,null,2));
  if(browser)await browser.close();
 }
 if(regressionError)throw new Error(`PAY_LANDING_REGRESSION_FAILED: ${regressionError.message}`,{cause:regressionError});
})().catch(error=>{console.error(error.stack);process.exitCode=1});
