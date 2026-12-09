// Explicit test entrypoint only. The ordinary local/production startup never invokes this file.
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process')
const runtime=require('./repository-platform-real/runtime.cjs')
async function main(){
 const c=runtime.readRuntime(process.argv[2]);runtime.enter(c)
 const {PrismaClient}=require('@prisma/client'),db=new PrismaClient()
 try{await runtime.assertDatabase(db,c)}finally{await db.$disconnect()}
 const matched=runtime.sourceProof(c),uid=process.getuid()
 assert(uid===0||uid===1000,'unsupported runtime UID')
 console.log(JSON.stringify({event:'owned_next_start',sourceCommit:c.sourceCommit,matchedInputs:matched,childUID:1000,dotenv:false,schedulers:false}))
 const child=spawn(process.execPath,[path.join(c.workspace,'node_modules/next/dist/bin/next'),'dev','--webpack','-p','3000','-H','0.0.0.0'],{
  cwd:c.workspace,env:runtime.environment(c),stdio:'inherit',detached:true,...(uid===0?{uid:1000,gid:1000}:{}),
 })
 function stop(){if(child.exitCode!==null)return;try{process.kill(-child.pid,'SIGTERM')}catch{/* already stopped */}}
 process.on('SIGTERM',stop);process.on('SIGINT',stop)
 child.on('error',()=>{console.error('OWNED_NEXT_LAUNCH_FAILED');process.exitCode=1})
 child.on('exit',code=>{process.exitCode=code??1})
}
main().catch(()=>{console.error('OWNED_NEXT_PREFLIGHT_FAILED');process.exitCode=1})
