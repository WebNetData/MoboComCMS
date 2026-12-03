const test=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')()
const {orderReplyDraft,ORDER_REPLY_DRAFTS}=load('src/modules/support/domain/reply-drafts.ts'),{containsExpertSecret}=load('src/modules/support/domain/expert-order-ticket.ts')
test('ordinary drafts personalize bounded safe order context without any dynamic execution or secret values',()=>{
 const context={orderNumber:123,products:[{name:'حساب آزمایشی',variant:'طرح ماهانه'}],password:'never-include',email:'buyer@example.invalid'}
 for(const template of ORDER_REPLY_DRAFTS){const draft=orderReplyDraft(template.id,context);assert(draft);assert(draft.text.includes('حساب آزمایشی'));assert(draft.text.includes('طرح ماهانه'));assert(draft.text.includes('۱۲۳'));assert(!draft.text.includes('never-include'));assert(!draft.text.includes(context.email));assert(!containsExpertSecret(draft.text));assert(draft.text.length<=1500)}
 assert.equal(orderReplyDraft('unknown',context),null);assert.equal(orderReplyDraft('review',{...context,orderNumber:0}),null)
 assert.equal(orderReplyDraft('details',{...context,products:[{name:'رمز عبور',variant:''}]}),null,'catalog title cannot produce a forbidden ordinary credential request')
})
test('context names are plain bounded text, with at most five product names',()=>{
 const draft=orderReplyDraft('review',{orderNumber:1,products:Array.from({length:10},(_,i)=>({name:`Product-${i}<>`+'x'.repeat(200),variant:''}))})
 assert(draft);assert(!draft.text.includes('<'));assert(!draft.text.includes('Product-5'));assert(draft.text.length<=1500)
})
