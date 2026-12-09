/* Real server/UI assertions, using only the lifecycle-owned synthetic identities. */
const assert=require('node:assert/strict'),{expect:baseExpect}=require('@playwright/test')
const expect=baseExpect.configure({timeout:45000}),endpoint='/api/repo/platform/purchases'
const title='تاریخچهٔ خرید و تمدید اشتراک'
const region=p=>p.getByRole('region',{name:title,exact:true})
async function run({make,get,request,unchanged,auth,first,renew,year,note}){
 await unchanged(async()=>{
  for(const [name,ids]of [['monthly',[renew.id,first.id]],['yearly',[year.id]],['poor',[]],['admin',[]]]){
   const response=await request(name,endpoint),value=response.body
   assert.match(response.headers['cache-control'],/private/);assert.match(response.headers['cache-control'],/no-store/);assert.match(response.headers.vary,/cookie/i)
   assert.equal(value.total,ids.length);assert.equal(value.page,1);assert.equal(value.pageSize,25);assert.deepEqual(value.rows.map(r=>r.id),ids)
   for(const row of value.rows){assert.equal(row.repeated,false);assert.deepEqual(Object.keys(row).sort(),['id','requestId','operation','licenseId','months','priceMinor','currency','entitlementUntil','createdAt','repeated'].sort())}
  }
  assert.equal((await get('monthly',endpoint+'?page=10000')).rows.length,0)
  for(const query of ['page=01','page=0','page=','page=10001','page=1&page=2','userId='+auth.yearly.id,'licenseId='+year.licenseId,'requestId='+year.requestId,'nonce=some-nonce'])await get('monthly',endpoint+'?'+query,422)
  await get('anonymous',endpoint+'?userId='+auth.monthly.id,401)
  const view=await make('monthly')
  try{
   await view.p.goto('/dashboard/licenses');const h=region(view.p)
   await expect(h.getByRole('listitem')).toHaveCount(2)
   await expect(h.getByRole('heading',{name:'رسید '+renew.id.toLocaleString('fa-IR'),exact:true})).toBeVisible()
   await expect(h).toContainText('پایان دورهٔ ثبت‌شده');await expect(h).toContainText(BigInt(first.priceMinor).toLocaleString('fa-IR')+' تومان')
   const summary=h.locator('summary').first();await summary.focus();await summary.press('Enter');await expect(h.locator('details[open] code')).toHaveText(renew.requestId)
   await view.p.route('**/api/repo/platform/purchases*',route=>route.abort('failed'),{times:1})
   await h.getByRole('button',{name:'دریافت دوبارهٔ رسیدها',exact:true}).click();await expect(h.getByRole('alert')).toHaveText('دریافت رسیدهای ثبت‌شده انجام نشد.');await expect(h.getByRole('listitem')).toHaveCount(0)
   await view.p.unroute('**/api/repo/platform/purchases*')
   const refreshed=view.p.waitForResponse(r=>new URL(r.url()).pathname===endpoint)
   await h.getByRole('button',{name:'دریافت دوبارهٔ رسیدها',exact:true}).click();assert.equal((await refreshed).status(),200);await expect(h.getByRole('listitem')).toHaveCount(2)
   // A real session refresh changes the canonical account without reloading the document.
   await view.c.addCookies([{name:'next-auth.session-token',value:auth.yearly.token,url:'http://localhost:3000',httpOnly:true,sameSite:'Lax'}])
   const changedSession=view.p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/session')
   await view.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));assert.equal((await changedSession).status(),200)
   await expect(region(view.p).getByRole('listitem')).toHaveCount(1)
   await expect(region(view.p).getByRole('heading',{name:'رسید '+year.id.toLocaleString('fa-IR'),exact:true})).toBeVisible()
   await expect(region(view.p)).not.toContainText(first.requestId);await expect(region(view.p)).not.toContainText(renew.requestId)
   await expect(view.p.locator('.pr-campaigns')).toHaveCount(1)
  }finally{await view.close()}
  const empty=await make('poor');try{await empty.p.goto('/dashboard/licenses');await expect(region(empty.p).getByText('هنوز رسید موفقی برای نمایش ثبت نشده است.',{exact:true})).toBeVisible();await expect(region(empty.p).getByRole('listitem')).toHaveCount(0)}finally{await empty.close()}
 })
 note('customer-own-history-real-http-ui',{monthly:2,yearly:1,empty:0,staffOwnOnly:0,wrongOwnerQuery422:true,anonymous401:true,readOnlyHashUnchanged:true,networkFailureClearedOldRows:true,explicitGetRetry:true,inPlaceSessionChange:true})
}
module.exports={run,region,title,endpoint}
