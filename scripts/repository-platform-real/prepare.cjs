const h=require('./host.cjs'),{KIND,PATH}=require('./runtime.cjs')
function prepare(config){
 const w=config.workspace
 const mkdir=`const fs=require('node:fs'),assert=require('node:assert/strict');const w=JSON.parse(fs.readFileSync(0,'utf8')).workspace;assert.match(w,/^\\/tmp\\/mobocom-platform-e2e-[a-f0-9]{8}$/);assert(!fs.existsSync(w));fs.mkdirSync(w,{mode:0o700});fs.writeFileSync(w+'/.owned-platform-real',w.slice(-8),{mode:0o600});for(const p of ['src','public','scripts','prisma','docs','storage/config','.next-dev/types'])fs.mkdirSync(w+'/'+p,{recursive:true});if(fs.existsSync('/app/.next-dev/types'))fs.cpSync('/app/.next-dev/types',w+'/.next-dev/types',{recursive:true});`
 h.run(['docker','exec','-i','mobocom-app','node','-e',mkdir],{input:JSON.stringify({workspace:w})})
 for(const folder of ['src','public','scripts','prisma','docs'])h.docker('cp',h.path.join(h.project,folder)+h.path.sep+'.','mobocom-app:'+w+'/'+folder)
 for(const file of ['package.json','package-lock.json','next.config.js','tsconfig.json'])h.docker('cp',h.path.join(h.project,file),'mobocom-app:'+w+'/'+file)
 if(h.fs.existsSync(h.path.join(h.project,'next-env.d.ts')))h.docker('cp',h.path.join(h.project,'next-env.d.ts'),'mobocom-app:'+w+'/next-env.d.ts')
 else h.docker('exec','mobocom-app','cp','/app/next-env.d.ts',w+'/next-env.d.ts')
 const deps=`const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const c=JSON.parse(fs.readFileSync(0,'utf8'));const w=c.workspace;assert.match(w,/^\\/tmp\\/mobocom-platform-e2e-[a-f0-9]{8}$/);assert.equal(fs.realpathSync(w),w);const dest=w+'/node_modules';fs.mkdirSync(dest);for(const n of fs.readdirSync('/app/node_modules')){if(n==='@prisma'){fs.mkdirSync(dest+'/'+n);for(const p of fs.readdirSync('/app/node_modules/@prisma')){const a='/app/node_modules/@prisma/'+p,b=dest+'/'+n+'/'+p;p==='client'?fs.cpSync(a,b,{recursive:true}):fs.symlinkSync(a,b)}}else if(n==='.prisma')fs.cpSync('/app/node_modules/.prisma',dest+'/'+n,{recursive:true});else fs.symlinkSync('/app/node_modules/'+n,dest+'/'+n)}fs.writeFileSync(w+'/runtime.json',JSON.stringify(c),{mode:0o600});`
 h.run(['docker','exec','-i','mobocom-app','node','-e',deps],{input:JSON.stringify(config)})
 h.docker('exec','mobocom-app','chown','-hR','node:node',w)
}
function command(config,action,task){
 const args=['docker','exec','--user','node','mobocom-app','env','-i','PATH='+PATH,'node',config.workspace+'/scripts/repository-platform-real.cli.cjs',config.workspace+'/runtime.json',action]
 if(task)args.push(task)
 return h.run(args)
}
function productHashes(){
 const files=h.git('ls-files','src','public','prisma','package.json','package-lock.json','next.config.js').split(/\r?\n/)
 return Object.fromEntries(files.filter(f=>!f.startsWith('src/extensions/generated/')&&!f.startsWith('src/themes/generated/')).map(f=>[f,h.hash(h.fs.readFileSync(h.path.join(h.project,f)))]))
}
module.exports={prepare,command,productHashes,KIND}
