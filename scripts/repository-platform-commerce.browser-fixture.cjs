// Only nonfinancial identities are created in the owner's localhost database.
const fs=require('node:fs'),{PrismaClient}=require('/app/node_modules/@prisma/client'),{encode}=require('/app/node_modules/next-auth/jwt')
const db=new PrismaClient(),file='/tmp/repository-platform-commerce-browser.json',op=process.argv[2]
function guard(){const u=new URL(process.env.NEXTAUTH_URL),d=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='3000'||!['postgres','mobocom-postgres'].includes(d.hostname)||d.pathname!=='/mobocom')throw Error('LOCAL_ONLY')}
function save(s){fs.writeFileSync(file,JSON.stringify(s),{mode:0o600});fs.chmodSync(file,0o600)}
async function cleanup(){
 if(!fs.existsSync(file))return
 const s=JSON.parse(fs.readFileSync(file,'utf8')),ids=s.users.map(u=>u.id)
 const users=await db.user.findMany({where:{id:{in:ids}}})
 if(users.some(u=>!u.email.startsWith(s.stamp)))throw Error('OWNERSHIP_CHANGED')
 for(const name of ['walletTx','walletAccount','repoPlatformPurchase','repoLicense','order','invoice'])if(await db[name].count({where:{userId:{in:ids}}}))throw Error('FINANCIAL_REFERENCE_PRESERVED')
 await db.auditLog.deleteMany({where:{actorUserId:{in:ids}}})
 await db.user.deleteMany({where:{id:{in:ids},email:{startsWith:s.stamp}}})
 if(s.role&&!await db.user.count({where:{roleId:s.role}}))await db.role.deleteMany({where:{id:s.role,name:{startsWith:s.stamp}}})
 fs.unlinkSync(file)
}
async function main(){
 guard()
 if(op==='cleanup'){await cleanup();console.log('OWNED_NONFINANCIAL_IDENTITIES_REMOVED');return}
 if(op!=='setup'||fs.existsSync(file))throw Error('INVALID_SETUP')
 const s={stamp:'owned-commerce-browser-'+Date.now(),users:[]};save(s)
 const role=await db.role.create({data:{name:s.stamp,permissions:'repository.manage'}});s.role=role.id;save(s)
 for(const kind of ['admin','buyer']){
  const u=await db.user.create({data:{email:s.stamp+'-'+kind+'@example.invalid',name:'آزمون اشتراک',passwordHash:'synthetic only',role:kind==='admin'?'ADMIN':'USER',roleId:kind==='admin'?role.id:null,totpEnabledAt:kind==='admin'?new Date():null}})
  s.users.push({id:u.id,kind});save(s)
  s[kind]={id:u.id,token:await encode({secret:process.env.NEXTAUTH_SECRET,token:{uid:u.id,authAt:Date.now(),role:u.role,email:u.email,name:u.name,authMethod:'password'},maxAge:1800})};save(s)
 }
 console.log('OWNED_NONFINANCIAL_IDENTITIES_CREATED')
}
main().catch(async()=>{if(op==='setup')await cleanup().catch(()=>{});console.error('BROWSER_FIXTURE_FAILED');process.exitCode=1}).finally(()=>db.$disconnect())
