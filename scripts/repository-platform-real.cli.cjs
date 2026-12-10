// Bounded commands for one owned database; credentials are read from a private file, never argv.
const {spawnSync}=require('node:child_process'),path=require('node:path'),runtime=require('./repository-platform-real/runtime.cjs')
async function main(){
 const file=process.argv[2],action=process.argv[3],c=runtime.readRuntime(file);runtime.enter(c)
 if(process.getuid()!==1000)throw Error('NONROOT_REQUIRED')
 const {PrismaClient}=require('@prisma/client'),db=new PrismaClient()
 try{await runtime.assertDatabase(db,c)}finally{await db.$disconnect()}
 const commands={
  extensions:['scripts/generate-extensions.mjs'],
  generate:['node_modules/prisma/build/index.js','generate','--schema','prisma/schema.postgresql.prisma'],
  migrate:['node_modules/prisma/build/index.js','migrate','deploy','--schema','prisma/schema.postgresql.prisma'],
  types:['node_modules/typescript/bin/tsc','--noEmit','--incremental','false'],
  'mellat-test':['scripts/repository-platform-real/mellat-fixture.test.cjs',file],
  'prepare-platform-refund-browser':[path.join(c.workspace,'scripts/repository-platform-real.fixture.cjs'),file,'prepare-platform-refund-browser'],
 }
 let args=commands[action]
 if(action==='fixture'){
  const task=process.argv[4]
  if(!['setup','auth','snapshot','orphan','revoke-admin','restore-admin','suspend-monthly','restore-monthly','module-off','bind-monthly-site','monthly-site-state','funding-state','credit-hosted-delivery-test-wallet','run-platform-renewal-warning'].includes(task))throw Error('INVALID_FIXTURE_TASK')
  args=[path.join(c.workspace,'scripts/repository-platform-real.fixture.cjs'),file,task]
 }
 if(!args)throw Error('UNKNOWN_OWNED_COMMAND')
 const r=spawnSync(process.execPath,args,{cwd:c.workspace,env:runtime.environment(c),stdio:'inherit',timeout:300000})
 if(r.status!==0||r.error)throw Error('OWNED_COMMAND_FAILED')
}
main().catch(()=>{console.error('OWNED_CLI_FAILED');process.exitCode=1})
