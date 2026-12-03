const test=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')(),{notificationCopyStatus:status}=load('src/modules/notifications/domain/copy-status.ts')
test('notification copy states never infer provider acceptance from queue success or reading an inbox notice',()=>{
 assert.equal(status(null),'UNKNOWN');assert.equal(status({status:'DONE',result:'null'}),'UNKNOWN');assert.equal(status({status:'DONE',result:'not json'}),'UNKNOWN')
 assert.equal(status({status:'DONE',result:JSON.stringify({sent:true})}),'UNKNOWN');assert.equal(status({status:'DONE',result:JSON.stringify({sent:true,delivery:'SENT'})}),'ACCEPTED')
 for(const [result,expected] of [[{sent:false,delivery:'UNKNOWN'},'UNKNOWN'],[{sent:false,delivery:'FAILED'},'FAILED'],[{skipped:'muted'},'SKIPPED'],[{delivery:'SKIPPED'},'SKIPPED']])assert.equal(status({status:'DONE',result:JSON.stringify(result)}),expected)
 assert.equal(status({status:'FAILED',result:''}),'FAILED');assert.equal(status({status:'QUEUED',result:''}),'QUEUED');assert.equal(status({status:'RUNNING',result:''}),'SENDING')
})
