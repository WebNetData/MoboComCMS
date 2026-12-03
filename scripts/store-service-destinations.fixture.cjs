const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL).pathname,/mobocom_pay_test_/);assert.notEqual(process.getuid?.(),0)
const db=new PrismaClient()
async function main(){
 const fixture=JSON.parse(fs.readFileSync('var/professional/fixture.private.json','utf8'));assert.equal(fixture.baseURL,'http://localhost:3128')
 const product=await db.product.create({data:{name:'خدمت مقصد آزمایشی',slug:'destination-'+randomUUID(),kind:'VIRTUAL',digitalMode:'MANUAL',price:4000,priceMinor:4000n,currency:'IRT',stock:-1,active:true,approval:'APPROVED',orderFields:JSON.stringify([{key:'account',label:'شناسهٔ مقصد آزمایشی',kind:'text',required:true,options:[]},{key:'password',label:'رمز آزمایشی',kind:'secret',required:true,options:[]}])}})
 fixture.destinationProduct={id:product.id,slug:product.slug}
 fs.writeFileSync('var/professional/destinations.private.json',JSON.stringify(fixture),{mode:0o600})
 console.log('Synthetic destination product ready; sessions withheld')
}
main().catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>db.$disconnect())
