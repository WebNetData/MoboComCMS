const test=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')(),{scheduledPrice}=load('src/modules/catalog/domain/price-schedules.ts')
const input={price:'۱۲۳.۴۵',compareAt:'150.00',memberPrice:'100',activate:false,runAt:'2026-12-04T12:30:00+03:30',requestKey:'12345678-1234-1234-1234-123456789abc',expected:'a'.repeat(64)}
test('scheduled money is exact in explicit currency, with bounded safe legacy mirrors and valid target',()=>{
 const row=scheduledPrice(input,'USD');assert.equal(row.priceMinor,12345n);assert.equal(row.runAt.toISOString(),'2026-12-04T09:00:00.000Z');assert.equal(row.variantId,null)
 assert.throws(()=>scheduledPrice(input,'IRT'));assert.throws(()=>scheduledPrice({...input,price:'1.234'},'USD'));assert.throws(()=>scheduledPrice({...input,price:'9007199254740992'},'IRT'))
 for(const patch of [{memberPrice:'124'},{compareAt:'100'},{price:'0'},{activate:true},{variantId:-1},{expected:'stale'},{runAt:'invalid'}])assert.throws(()=>scheduledPrice({...input,...patch},'USD'))
 assert.equal(scheduledPrice({...input,variantId:12,activate:true},'USD').activate,true)
})
