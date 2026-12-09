// Actual process evidence. Never serialize the environment, command arguments, or URL itself.
const fs=require('node:fs'),crypto=require('node:crypto'),records=[]
for(const pid of fs.readdirSync('/proc').filter(p=>/^\d+$/.test(p))){
 try{
  const command=fs.readFileSync('/proc/'+pid+'/cmdline','utf8').replace(/\0/g,' ')
  if(!/next-server|next dev|node_modules\/next\/dist\/bin\/next/.test(command))continue
  const entries=fs.readFileSync('/proc/'+pid+'/environ','utf8').split('\0')
  const entry=entries.find(x=>x.startsWith('DATABASE_URL='));if(!entry)continue
  const uid=Number(fs.readFileSync('/proc/'+pid+'/status','utf8').match(/^Uid:\s+(\d+)/m)?.[1])
  records.push({pid:Number(pid),uid,cwd:fs.readlinkSync('/proc/'+pid+'/cwd'),databaseUrlHash:crypto.createHash('sha256').update(entry.slice('DATABASE_URL='.length)).digest('hex')})
 }catch{/* exited while being inspected */}
}
console.log(JSON.stringify(records))
