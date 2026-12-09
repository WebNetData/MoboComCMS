const assert = require('node:assert/strict')
const { expect: baseExpect } = require('@playwright/test')
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const expect = baseExpect.configure({ timeout: 45000 })
const BASE = 'http://localhost:3000', BANK = 'https://bpm.shaparak.ir/pgwchannel/startpay.mellat'
const CALLBACK = BASE + '/api/payment/mellat/callback', BANK_ORIGIN = 'https://bpm.shaparak.ir'
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const state = fixture => fixture('funding-state')
const account = (s, name) => s.accounts.find(row => row.userId === s.users[name] && row.currency === 'IRR')?.balanceMinor ?? '0'
const owned = (s, name) => s.invoices.filter(row => row.userId === s.users[name])
const financial = s => JSON.stringify([s.invoices, s.topups, s.payments, s.accounts])
const fields = tx => ({ RefId: tx.refId, SaleOrderId: tx.orderId, SaleReferenceId: tx.saleReferenceId, ResCode: '0', amount: '999999999999' })

function html(tx) {
  return `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>درگاه شبیه‌سازی‌شده</title><main><h1>درگاه شبیه‌سازی‌شده؛ بدون پرداخت واقعی</h1><p>آزمون محلی قرارداد درگاه؛ هیچ وجه واقعی جابه‌جا نمی‌شود.</p><form action="${CALLBACK}" method="post"><input type="hidden" name="RefId" value="${escape(tx.refId)}"><input type="hidden" name="SaleOrderId" value="${escape(tx.orderId)}"><input type="hidden" name="SaleReferenceId" value="${escape(tx.saleReferenceId)}"><input type="hidden" name="amount" value="999999999999"><button type="submit" name="ResCode" value="0">تأیید پرداخت آزمایشی</button><button type="submit" name="ResCode" value="17">انصراف آزمایشی</button></form></main></html>`
}
async function capture(p, output, file) {
  await p.evaluate(() => window.scrollTo(0, 0)); await expect.poll(() => p.evaluate(() => window.scrollY)).toBe(0)
  const target = path.join(output, file)
  await p.screenshot({path:target,fullPage:true,caret:'initial',style:'.pr-actions code{visibility:hidden!important}',mask:[p.locator('.pr-actions code')]})
  return {file,sha256:crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')}
}
async function callback(view, form) {
  const response = await view.c.request.post(CALLBACK, {form,maxRedirects:0,headers:{Origin:BANK_ORIGIN}})
  assert.equal(response.status(), 303); await response.dispose()
}
function assertPending(s, name, invoice) {
  assert.equal(invoice.status, 'UNPAID'); assert.equal(account(s,name),'0')
  assert.equal(s.topups.filter(t => t.invoiceId === invoice.id && t.status === 'PENDING').length,1)
  assert.equal(s.payments.filter(p => p.invoiceId === invoice.id && p.status === 'CONFIRMED').length,0)
}
function assertPaid(s, name, id) {
  const invoice = s.invoices.find(i => i.id === id); assert(invoice)
  assert.equal(invoice.currency,'IRT'); assert.equal(invoice.totalMinor,'200000000')
  assert.equal(invoice.paidAmountMinor,'200000000'); assert.equal(invoice.status,'PAID')
  const credits = s.topups.filter(t => t.invoiceId === id), payments = s.payments.filter(p => p.invoiceId === id)
  assert.equal(credits.length,1); assert.equal(credits[0].status,'DONE'); assert.equal(credits[0].currency,'IRR'); assert.equal(credits[0].amountMinor,'2000000000')
  assert.equal(payments.length,1); assert.equal(payments[0].status,'CONFIRMED'); assert.equal(payments[0].currency,'IRT'); assert.equal(payments[0].amountMinor,'200000000')
  assert.equal(account(s,name),'2000000000')
}
async function invoiceViews(ctx, output, screenshots) {
  const p=ctx.view.p, axe=require('axe-core')
  for(const width of [1440,390])for(const dark of [false,true]) {
    await p.setViewportSize({width,height:1000});await p.goto('/invoice/'+ctx.invoice.number)
    const desired=dark?'dark':'light',html=p.locator('html')
    if(await html.getAttribute('data-theme')!==desired) {
      const navigation=p.waitForNavigation({waitUntil:'domcontentloaded'})
      await p.getByRole('button',{name:dark?'فعال کردن حالت تاریک':'فعال کردن حالت روشن',exact:true}).click();await navigation
    }
    // Theme form navigation reaches DOMContentLoaded before CSS/reset has loaded.
    // Measure the fully loaded document, not the transient content-box layout.
    await p.waitForLoadState('load');await p.evaluate(()=>document.fonts.ready)
    await expect(html).toHaveAttribute('data-theme',desired)
    await expect(p.getByRole('link',{name:/بازگشت به کیف پول/})).toHaveAttribute('href','/dashboard/wallet')
    const geometry=await p.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].map(el=>({tag:el.tagName,className:typeof el.className==='string'?el.className:'',left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,width:el.getBoundingClientRect().width})).filter(el=>el.left< -1||el.right>innerWidth+1).slice(0,20)}))
    if(geometry.documentWidth>geometry.viewport){
      await capture(p,output,`funding-invoice-${width}-${desired}-overflow.png`)
      fs.writeFileSync(path.join(output,'funding-overflow.json'),JSON.stringify(geometry,null,2))
    }
    assert(geometry.documentWidth<=geometry.viewport,'invoice overflows viewport: '+JSON.stringify(geometry))
    await p.evaluate(axe.source)
    const result=await p.locator('.invoice-page').evaluate(async el=>window.axe.run(el,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}))
    assert.deepEqual(result.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)})),[],'invoice accessibility')
    screenshots.push({...await capture(p,output,`funding-invoice-${width}-${desired}.png`),width,theme:desired,axeViolations:0})
  }
  await p.setViewportSize({width:1440,height:1000})
}

async function runFunding({make,fixture,note,output}) {
  const initial = state(fixture), screenshots = []
  assert.equal(initial.adminCredits,0)
  for (const name of ['monthly','yearly','poor']) { assert.equal(account(initial,name),'0'); assert.equal(owned(initial,name).length,0) }
  async function open(name) {
    const view = await make(name), ctx = {view,name,failure:null,tx:null,invoice:null}
    await view.p.route(BANK, async route => {
      try {
        assert.equal(route.request().method(),'POST')
        const ref = new URLSearchParams(route.request().postData() || '').get('RefId')
        ctx.tx = state(fixture).provider.transactions.find(tx => tx.refId === ref); assert(ctx.tx,'unknown simulated bank reference')
        await route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html(ctx.tx)})
      } catch(error) { ctx.failure=error; await route.abort('failed').catch(()=>{}) }
    })
    return ctx
  }
  async function wallet(ctx, amount) {
    const p = ctx.view.p
    await p.goto('/dashboard/wallet')
    const selector = p.getByRole('combobox',{name:'واحد نمایش و شارژ',exact:true})
    await expect(selector).toBeVisible(); await selector.selectOption('IRT')
    await p.locator('.dt-topup input').fill(String(amount))
  }
  async function pay(ctx, amount, loseFirstResponse=false) {
    const p = ctx.view.p; await wallet(ctx,amount)
    let lost, failure
    const lose = async route => {
      if(route.request().method()!=='POST')return route.fallback()
      try {
        const response=await route.fetch(); assert.equal(response.status(),200)
        lost={body:await response.json(),key:route.request().headers()['idempotency-key']}
        await route.abort('failed')
      } catch(error) { failure=error; await route.abort('failed').catch(()=>{}) }
    }
    if(loseFirstResponse) {
      await p.route('**/api/wallet',lose)
      await p.locator('.dt-topup button.dt-wide').click()
      await expect(p.locator('.dt-topup').getByRole('alert')).toBeVisible()
      if(failure)throw failure
      assert(lost); const before=state(fixture); assert.equal(owned(before,ctx.name).length,1)
      assertPending(before,ctx.name,before.invoices.find(i=>i.id===lost.body.invoiceId))
      await p.unroute('**/api/wallet',lose)
    }
    // Capture the real server body before the client navigates to the bank.
    // Chromium may discard a page Response body immediately after navigation.
    let received
    const observe=async route=>{
      if(route.request().method()!=='POST')return route.fallback()
      try {
        const response=await route.fetch()
        received={status:response.status(),body:await response.json(),key:route.request().headers()['idempotency-key']}
        await route.fulfill({response})
      }catch(error){failure=error;await route.abort('failed').catch(()=>{})}
    }
    await p.route('**/api/wallet',observe)
    await p.locator('.dt-topup button.dt-wide').click()
    await expect.poll(()=>!!received||!!failure).toBeTruthy();if(failure)throw failure
    assert.equal(received.status,200);const data=received.body
    if(lost) { assert.equal(data.replayed,true); assert.equal(data.invoiceId,lost.body.invoiceId); assert.equal(received.key,lost.key) }
    await expect(p.getByRole('heading',{name:'درگاه شبیه‌سازی‌شده؛ بدون پرداخت واقعی',exact:true})).toBeVisible()
    if(ctx.failure)throw ctx.failure
    await p.unroute('**/api/wallet',observe)
    const current=state(fixture); ctx.invoice=current.invoices.find(i=>i.id===data.invoiceId); assert(ctx.invoice); assert(ctx.tx)
    assert.equal(ctx.invoice.providerTxnId,ctx.tx.refId); assert.equal(ctx.invoice.currency,'IRT'); assert.equal(ctx.invoice.totalMinor,String(amount))
    assert.equal(ctx.tx.amountRial,(BigInt(amount)*10n).toString()); assertPending(current,ctx.name,ctx.invoice)
  }
  async function returnToAccount(ctx) {
    const p=ctx.view.p
    await expect(p).toHaveURL(BASE+'/invoice/'+ctx.invoice.number)
    const back=p.getByRole('link',{name:/بازگشت به کیف پول/}); await expect(back).toHaveAttribute('href','/dashboard/wallet')
    screenshots.push(await capture(p,output,'funding-'+ctx.name+'-paid.png'))
    await back.click(); await expect(p).toHaveURL(BASE+'/dashboard/wallet')
    await expect(p.getByRole('combobox',{name:'واحد نمایش و شارژ',exact:true})).toBeVisible()
    await p.getByRole('combobox',{name:'واحد نمایش و شارژ',exact:true}).selectOption('IRT')
    await expect(p.locator('.dt-balance-main b')).toHaveText(BigInt('200000000').toLocaleString('fa-IR')+' تومان')
    await p.locator('.side-nav a[href="/dashboard/licenses"]').click()
    await expect(p).toHaveURL(BASE+'/dashboard/licenses'); await expect(p.locator('.pr-campaigns')).toHaveCount(0)
  }

  const monthly=await open('monthly')
  try {
    await pay(monthly,200000000,true)
    screenshots.push(await capture(monthly.view.p,output,'funding-bank-simulator.png'))
    const before=financial(state(fixture)), original=fields(monthly.tx)
    for(const override of [{SaleOrderId:'1'},{RefId:'UNKNOWNREF0000'},{SaleReferenceId:'invalid'},{SaleReferenceId:'999999999999'}]) {
      await callback(monthly.view,{...original,...override})
      assert.equal(financial(state(fixture)),before,'rejected callback changed financial records')
    }
    let committed=false, callbackFailure
    const lose=async route=>{
      try {const response=await route.fetch({maxRedirects:0});assert.equal(response.status(),303);committed=true;await route.abort('failed')}
      catch(error){callbackFailure=error;await route.abort('failed').catch(()=>{})}
    }
    await monthly.view.p.route('**/api/payment/mellat/callback',lose)
    await monthly.view.p.getByRole('button',{name:'تأیید پرداخت آزمایشی',exact:true}).click()
    await expect.poll(()=>committed||!!callbackFailure).toBeTruthy(); if(callbackFailure)throw callbackFailure
    await monthly.view.p.unroute('**/api/payment/mellat/callback',lose)
    assertPaid(state(fixture),'monthly',monthly.invoice.id)
    // The failed document navigation can still commit Chromium's error page.
    // Reopen the same authenticated account, as a user would, without any POST replay.
    await monthly.view.close(); monthly.view=await make('monthly')
    await monthly.view.p.goto('/invoice/'+monthly.invoice.number); await returnToAccount(monthly)
  } finally {await monthly.view.close()}
  note('wallet-funding-lost-request-and-callback',{sameKeyReplay:true,oneInvoice:true,rejectedCallbacksFinanciallyUnchanged:true,storedAmountAuthoritative:true,lostCallbackRecoveredByGet:true,creditIRR:'2000000000'})

  const yearly=await open('yearly')
  try {
    await pay(yearly,200000000)
    let duplicated=false, callbackFailure
    const duplicate=async route=>{
      try {
        const form=Object.fromEntries(new URLSearchParams(route.request().postData()||''))
        const [response,other]=await Promise.all([route.fetch({maxRedirects:0}),yearly.view.c.request.post(CALLBACK,{form,maxRedirects:0,headers:{Origin:BANK_ORIGIN}})])
        assert.equal(response.status(),303);assert.equal(other.status(),303);await other.dispose()
        duplicated=true;await route.fulfill({response})
      }catch(error){callbackFailure=error;await route.abort('failed').catch(()=>{})}
    }
    await yearly.view.p.route('**/api/payment/mellat/callback',duplicate)
    await yearly.view.p.getByRole('button',{name:'تأیید پرداخت آزمایشی',exact:true}).click()
    await expect.poll(()=>duplicated||!!callbackFailure).toBeTruthy();if(callbackFailure)throw callbackFailure
    await yearly.view.p.unroute('**/api/payment/mellat/callback',duplicate)
    await expect(yearly.view.p).toHaveURL(BASE+'/invoice/'+yearly.invoice.number)
    assertPaid(state(fixture),'yearly',yearly.invoice.id)
    const before=financial(state(fixture));await Promise.all([callback(yearly.view,fields(yearly.tx)),callback(yearly.view,fields(yearly.tx))]);assert.equal(financial(state(fixture)),before)
    await invoiceViews(yearly,output,screenshots);await returnToAccount(yearly)
  }finally{await yearly.view.close()}
  note('wallet-funding-concurrent-and-paid-callback-replay',{concurrentUnpaidCallback:true,paidReplayFinanciallyUnchanged:true,oneCreditAndPayment:true,creditIRR:'2000000000'})

  const poor=await open('poor')
  try {
    await pay(poor,8000000)
    await poor.view.p.getByRole('button',{name:'انصراف آزمایشی',exact:true}).click()
    await expect.poll(()=>new URL(poor.view.p.url()).pathname).toBe('/invoice/'+poor.invoice.number)
    assert.equal(new URL(poor.view.p.url()).searchParams.get('failed'),'1')
    assertPending(state(fixture),'poor',state(fixture).invoices.find(i=>i.id===poor.invoice.id))
    await pay(poor,8000000)
    const before=financial(state(fixture));await callback(poor.view,{...fields(poor.tx),SaleReferenceId:'999999999998'})
    assert.equal(financial(state(fixture)),before);assertPending(state(fixture),'poor',state(fixture).invoices.find(i=>i.id===poor.invoice.id))
  }finally{await poor.view.close()}
  const final=state(fixture);assert.equal(final.adminCredits,0)
  assert.equal(final.invoices.filter(i=>i.status==='PAID').length,2);assert.equal(final.topups.filter(t=>t.status==='DONE').length,2);assert.equal(final.payments.filter(p=>p.status==='CONFIRMED').length,2)
  assert.equal(final.provider.droppedVerifyResponses,1);assert.equal(final.provider.methodCounts.bpInquiryRequest,1)
  assert.equal(final.provider.transactions.filter(t=>t.settled).length,2)
  note('wallet-funding-cancel-verification-and-units',{simulatedBank:true,realApplicationHTTP:true,successfulTopups:2,failedUncredited:2,adminCredits:0,payments:2,bankVerifyLossInquiry:true,amountIRT:'200000000',amountIRR:'2000000000',screenshots})
  return {status:'passed',simulatedBank:true,screenshots}
}
module.exports={runFunding}
