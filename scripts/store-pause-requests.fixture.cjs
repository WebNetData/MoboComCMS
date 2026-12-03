const fs=require('node:fs'),assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL).pathname,/mobocom_pay_test_/);assert.notEqual(process.getuid?.(),0)
const db=new PrismaClient(),f=JSON.parse(fs.readFileSync('var/professional/pause-requests.private.json','utf8')),mode=process.argv[2]||'verify'
;(async()=>{const order=await db.order.findUniqueOrThrow({where:{id:f.orderId},include:{invoice:true,lines:true,productDelivery:true,expertWork:true,pauseRequests:{orderBy:{id:'asc'}}}})
 assert.equal(order.userId,f.buyerId);assert.equal(order.assigneeId,f.workerId);assert.equal(order.status,'PAID');assert.equal(order.totalMinor,2500n);assert.equal(order.invoice.status,'PAID');assert.equal(order.invoice.totalMinor,2500n);assert.equal(order.lines.find(line=>line.id===f.lineId).totalMinor,2500n);assert.equal(await db.walletTx.count({where:{orderId:order.id}}),0);assert.equal(await db.orderLineDelivery.count({where:{orderId:order.id}}),0)
 const load=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db}}),answers=load('src/modules/store/server/order-inputs.ts').openAnswers(order.lines.find(line=>line.id===f.lineId).inputs);assert.equal(answers[0].value,'synthetic-never-chat')
 assert.equal(order.expertWork.status,'ACTIVE');assert(!order.pauseRequests.some(row=>row.status==='REQUESTED'))
 assert.deepEqual(order.pauseRequests.slice(0,3).map(row=>row.status).sort(),['ACCEPTED','CANCELLED','REJECTED'])
 if(mode==='mixed'){assert.equal(order.lines.length,1);await db.orderLine.create({data:{orderId:order.id,line:1,productId:order.productId,name:'کالای فیزیکی آزمایشی در سفارش ترکیبی',kind:'PHYSICAL',quantity:1,unitPriceMinor:0n,listPriceMinor:0n,totalMinor:0n,currency:'IRT'}});await db.productDelivery.updateMany({where:{orderId:order.id},data:{status:'DELIVERED',trackingCode:'synthetic-mixed-shipment'}})}
 else if(mode==='verify-mixed'){assert.equal(order.lines.length,2);assert.equal(order.productDelivery.status,'DELIVERED');assert.equal(order.productDelivery.trackingCode,'synthetic-mixed-shipment');assert.equal(order.pauseRequests.length,4);assert.equal(order.pauseRequests.filter(row=>row.status==='ACCEPTED').length,2)}
 else assert.equal(mode,'verify')
 console.log('PASS browser PostgreSQL facts: original paid2500/input/Invoice unchanged, no Wallet or delivery receipt, exact proposal history and ACTIVE resumed work'+(mode==='verify-mixed'?', physical delivery/tracking untouched':''))
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>db.$disconnect())
