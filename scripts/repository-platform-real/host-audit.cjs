// Read-only original localhost database fingerprint; no row content or credentials leave this process.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),{PrismaClient}=require('/app/node_modules/@prisma/client')
const url=new URL(process.env.DATABASE_URL),site=new URL(process.env.NEXTAUTH_URL)
assert(['postgres','mobocom-postgres'].includes(url.hostname)&&url.pathname==='/mobocom')
assert(['localhost','127.0.0.1'].includes(site.hostname)&&site.port==='3000')
const db=new PrismaClient(),hash=value=>crypto.createHash('sha256').update(JSON.stringify(value,(_,v)=>typeof v==='bigint'?v.toString():v)).digest('hex')
async function main(){
 const counts={},financialHashes={}
 for(const name of ['user','role','product','order','invoice','page','repoLicense','repoPlatformPurchase','walletTx','walletAccount','payment'])counts[name]=await db[name].count()
 for(const name of ['order','invoice','repoLicense','repoPlatformPurchase','walletTx','walletAccount','payment'])financialHashes[name]=hash(await db[name].findMany({orderBy:{id:'asc'}}))
 const pricing=await db.setting.findUnique({where:{key:'repository.platform-commerce.v1'}})
 let salesEnabled=false;try{salesEnabled=!!pricing&&JSON.parse(pricing.value).enabled===true}catch{/* malformed means disabled */}
 console.log(JSON.stringify({counts,financialHashes,pricingFingerprint:hash(pricing),salesEnabled,migrationCount:await db.$queryRaw`SELECT count(*)::int AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`.then(x=>x[0].count)}))
}
main().catch(()=>{console.error('ORIGINAL_LOCAL_AUDIT_FAILED');process.exitCode=1}).finally(()=>db.$disconnect())
