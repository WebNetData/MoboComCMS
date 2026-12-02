const fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{encode}=require('next-auth/jwt')
if(!/^\/mobocom_pay_test_/.test(new URL(process.env.DATABASE_URL).pathname)||process.getuid?.()===0||process.env.NEXTAUTH_URL!=='http://localhost:3125')throw Error('Isolated non-root expert operations fixture only')
const db=new PrismaClient(),stamp=`ops-browser-${randomUUID()}`
async function main(){
 const people={}
 for(const [name,permissions]of[['manager','orders.manage'],['expert','store.orders.handle'],['next','store.orders.handle'],['buyer',null]]){
  const role=permissions?await db.role.create({data:{name:`${stamp}-${name}`,permissions}}):null
  people[name]=await db.user.create({data:{email:`${stamp}-${name}@example.invalid`,name:{manager:'مدیر آزمایشی',expert:'کارشناس بررسی',next:'کارشناس پرداخت',buyer:'خریدار آزمایشی'}[name],passwordHash:'fixture-only',role:role?'ADMIN':'CUSTOMER',roleId:role?.id,totpEnabledAt:role?new Date():null}})
 }
 const product=await db.product.create({data:{slug:stamp,name:'پرداخت سایت خارجی آزمایشی',kind:'VIRTUAL',price:3000,priceMinor:3000n,stock:-1}})
 const steps=[{key:'review',label:'بررسی حساب',skill:'review'},{key:'pay',label:'پرداخت سایت',skill:'pay'}]
 await db.setting.upsert({where:{key:'store.expert-operations.v1'},create:{key:'store.expert-operations.v1',value:JSON.stringify({autoAssign:false,autoAssignActorId:null,templates:[{productId:product.id,steps,warrantyDays:7,warrantyTerms:'رسیدگی به مشکل فعال‌سازی یا کد نامعتبر تا هفت روز'}]})},update:{value:JSON.stringify({autoAssign:false,autoAssignActorId:null,templates:[{productId:product.id,steps,warrantyDays:7,warrantyTerms:'رسیدگی به مشکل فعال‌سازی یا کد نامعتبر تا هفت روز'}]})}})
 for(const [name,skills]of[['expert',['review']],['next',['pay']]])await db.storeExpertProfile.create({data:{userId:people[name].id,presence:'AVAILABLE',capacity:8,availableUntil:new Date(Date.now()+8*3600000),skills:JSON.stringify(skills),productIds:JSON.stringify([product.id])}})
 const orders=[]
 for(let i=0;i<4;i++)orders.push(await db.order.create({data:{userId:people.buyer.id,assigneeId:people.expert.id,productId:product.id,totalAmount:3000,totalMinor:3000n,currency:'IRT',status:'PAID',productDelivery:{create:{}},lines:{create:{line:0,productId:product.id,name:product.name,unitPriceMinor:3000n,listPriceMinor:3000n,totalMinor:3000n}},expertWork:{create:{template:JSON.stringify(steps),warrantyDays:7,warrantyTerms:'رسیدگی به مشکل فعال‌سازی یا کد نامعتبر تا هفت روز'}}}}))
 const delivered=await db.order.create({data:{userId:people.buyer.id,assigneeId:people.expert.id,productId:product.id,totalAmount:3000,totalMinor:3000n,currency:'IRT',status:'PAID',productDelivery:{create:{status:'DELIVERED',deliveredAt:new Date()}},lines:{create:{line:0,productId:product.id,name:'گیفت کارت آزمایشی',unitPriceMinor:3000n,totalMinor:3000n}},expertWork:{create:{template:'[]',status:'COMPLETED',warrantyDays:7,warrantyTerms:'جایگزینی کد نامعتبر'}}}})
 await db.storeExpertWork.updateMany({where:{orderId:orders[2].id,status:'ACTIVE'},data:{status:'HELD',holdReason:'منتظر بررسی سرویس مقصد',heldAt:new Date(Date.now()-120000),holdUntil:new Date(Date.now()-60000),version:{increment:1}}})
 const load=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db}}),{encryptDigitalDelivery}=load('src/modules/catalog/server/digital-delivery.ts')
 for(let i=0;i<2;i++)await db.productDigitalCode.create({data:{productId:product.id,secret:encryptDigitalDelivery(`SYNTHETIC-GIFT-${i}`),fingerprint:randomUUID(),...(i===0?{orderId:delivered.id,deliveredAt:new Date(),orderLine:0}:{})}})
 const cookies=async row=>[{name:'next-auth.session-token',url:process.env.NEXTAUTH_URL,value:await encode({secret:process.env.NEXTAUTH_SECRET,token:{uid:String(row.id),sub:String(row.id),role:row.role,email:row.email,authAt:Date.now()}})}]
 const data={baseURL:process.env.NEXTAUTH_URL,orders:orders.map(r=>r.id),delivered:delivered.id,product:product.id,users:Object.fromEntries(Object.entries(people).map(([k,v])=>[k,v.id]))}
 for(const [name,person]of Object.entries(people))data[`${name}Cookies`]=await cookies(person)
 fs.mkdirSync('var/expertops',{recursive:true});fs.writeFileSync('var/expertops/fixture.private.json',JSON.stringify(data));console.log('Created isolated browser fixture; cookie file is private/ignored')
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect())
