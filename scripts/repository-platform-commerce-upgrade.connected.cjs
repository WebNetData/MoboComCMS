const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto')
const {PrismaClient}=require('@prisma/client'),{commerceFixture}=require('./repository-platform-commerce.fixture.cjs')
const url=new URL(process.env.DATABASE_URL)
assert.match(url.pathname,/^\/mobocom_checkout_db_[a-f0-9]+$/)
assert.notEqual(process.getuid?.(),0);assert.equal(fs.existsSync('.env'),false)
const db=new PrismaClient(),fx=commerceFixture(db),mode=process.argv[2],file='.owned-platform-upgrade.json'
async function snapshot(id,licenseId){
 const owner=await db.user.findUniqueOrThrow({where:{id}}),license=await db.repoLicense.findUniqueOrThrow({where:{id:licenseId}})
 const account=await db.walletAccount.findUniqueOrThrow({where:{userId_currency:{userId:id,currency:'IRR'}}})
 const ledger=await db.walletTx.findMany({where:{userId:id},orderBy:{id:'asc'}})
 return JSON.stringify({owner,license,account,ledger},(key,value)=>typeof value==='bigint'?value.toString():key==='keyEnc'?crypto.createHash('sha256').update(value).digest('hex'):value)
}
async function main(){
 if(mode==='before'){
  assert.equal(await db.$queryRaw`SELECT to_regclass('"RepoPlatformPurchase"')::text AS name`.then(x=>x[0].name),null)
  const user=await db.user.create({data:{email:'owned-commerce-upgrade@example.invalid',passwordHash:'synthetic only'}})
  const product=await db.repoProduct.create({data:{slug:'mobocom-core-magazine',kind:'PLATFORM',name:'owned upgrade',siteLimit:1,currency:'IRT',active:false}})
  const wallet=fx.load('src/modules/wallet/server/wallet.ts')
  assert.equal((await wallet.moveWallet({userId:user.id,currency:'IRT',amount:'17000000',type:'ADMIN_CREDIT',idempotencyKey:'owned-upgrade-credit'})).ok,true)
  const {license}=await fx.load('src/modules/repository/server/vendor/issue-license.ts').issueLicense({productId:product.id,userId:user.id,email:user.email,source:'GRANT',paidMinor:0n,note:'owned upgrade history',subscriptionMonths:12,paidAt:new Date('2024-02-29T12:34:56.789Z')})
  fs.writeFileSync(file,JSON.stringify({id:user.id,licenseId:license.id,snapshot:await snapshot(user.id,license.id)}),{mode:0o600})
 }else if(mode==='after'){
  const saved=JSON.parse(fs.readFileSync(file,'utf8'))
  assert.equal(await snapshot(saved.id,saved.licenseId),saved.snapshot,'historical user/license/ciphertext/wallet account/ledger remain byte-for-byte unchanged')
  assert.equal(await db.repoPlatformPurchase.count(),0,'no invented paid receipts')
  assert.equal(await db.setting.count({where:{key:'repository.platform-commerce.v1'}}),0,'no price/sale seeding')
 }else throw Error('before or after required')
 console.log('PLATFORM_COMMERCE_UPGRADE_'+mode.toUpperCase()+'_PASSED')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect())
