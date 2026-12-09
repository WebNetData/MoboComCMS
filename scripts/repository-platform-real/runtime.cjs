// Test-only local runtime contract. Never read credentials from the site's environment.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const KIND='mobocom-platform-real-e2e-v1',PATH='/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'
function readRuntime(file){
 assert.equal(process.platform,'linux','owned Docker runtime required')
 const absolute=path.resolve(file),workspace=path.dirname(absolute),nonce=path.basename(workspace).replace('mobocom-platform-e2e-','')
 assert.match(nonce,/^[a-f0-9]{8}$/);assert.equal(workspace,'/tmp/mobocom-platform-e2e-'+nonce)
 assert.equal(path.basename(absolute),'runtime.json');assert.equal(fs.realpathSync(workspace),workspace)
 const stat=fs.statSync(absolute);assert.equal(stat.mode&0o077,0,'private runtime config required')
 const c=JSON.parse(fs.readFileSync(absolute,'utf8'));assert.equal(c.kind,KIND);assert.equal(c.nonce,nonce);assert.equal(c.workspace,workspace)
 const u=new URL(c.databaseUrl);assert(['postgres:','postgresql:'].includes(u.protocol));assert(['postgres','mobocom-postgres'].includes(u.hostname))
 assert.equal(u.pathname,'/mobocom_checkout_db_'+nonce);assert.equal(decodeURIComponent(u.username),'mobocom_checkout_role_'+nonce)
 assert.equal(typeof c.authSecret,'string');assert(c.authSecret.length>=32);assert.match(c.panelKey,/^[a-f0-9]{64}$/)
 assert.match(c.sourceCommit,/^[a-f0-9]{40}$/)
 for(const name of ['.env','.env.local','.env.development','.env.development.local'])assert(!fs.existsSync(path.join(workspace,name)),'dotenv forbidden')
 assert.equal(fs.realpathSync(path.join(workspace,'storage')),path.join(workspace,'storage'),'independent storage required')
 return c
}
function environment(c){return {
 PATH,HOME:c.workspace,NODE_ENV:'development',NODE_OPTIONS:'--max-old-space-size=6144',NEXT_TELEMETRY_DISABLED:'1',
 DATABASE_URL:c.databaseUrl,NEXTAUTH_URL:'http://localhost:3000',NEXTAUTH_SECRET:c.authSecret,PANEL_CREDENTIAL_KEY:c.panelKey,INTERNAL_JOBS_SECRET:c.authSecret,
 BACKGROUND_JOBS:'false',SUBSCRIPTION_REMINDER_SCHEDULER:'false',BACKUP_SCHEDULER:'false',OPERATIONS_MONITOR_SCHEDULER:'false',REMNAWAVE_CONTROL_SCHEDULER:'false',MOBOCOM_LOCAL_SKIP_SEED:'true',
}}
function enter(c){for(const key of Object.keys(process.env))delete process.env[key];Object.assign(process.env,environment(c));process.chdir(c.workspace)}
async function assertDatabase(db,c){
 const [r]=await db.$queryRaw`SELECT current_database()::text AS "database", current_user::text AS "role", rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname=current_user`
 assert.equal(r.database,'mobocom_checkout_db_'+c.nonce);assert.equal(r.role,'mobocom_checkout_role_'+c.nonce)
 assert.equal(r.rolsuper,false);assert.equal(r.rolcreatedb,false);assert.equal(r.rolcreaterole,false)
}
function sourceProof(c){
 let matched=0
 for(const [relative,hash]of Object.entries(c.sourceHashes)){
  assert(!path.isAbsolute(relative)&&!relative.split(/[\\/]/).includes('..'))
  assert(/^(src\/|prisma\/|public\/|package\.json$|package-lock\.json$|next\.config\.js$)/.test(relative))
  const file=path.join(c.workspace,relative);assert(fs.realpathSync(file).startsWith(c.workspace+'/'))
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,'product input mismatch: '+relative);matched++
 }
 assert(matched>4000,'full tracked product proof required');return matched
}
module.exports={KIND,PATH,readRuntime,environment,enter,assertDatabase,sourceProof}
