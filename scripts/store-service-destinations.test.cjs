const test=require('node:test'),assert=require('node:assert/strict')
const load=require('./connected-source-loader.cjs')()
const domain=load('src/modules/store/domain/service-destinations.ts')
const fields=load('src/modules/store/domain/order-inputs.ts')
test('service destinations only accept bounded explicit non-secret fields',()=>{
 const valid={label:'حساب کاری',email:'buyer@example.invalid',account:'BuyerName',region:'US'}
 assert.deepEqual(domain.validateServiceDestination(valid),valid)
 for(const extra of ['password','otp','secret','notes']) assert.throws(()=>domain.validateServiceDestination({...valid,[extra]:'sensitive'}))
 for(const email of ['bad email@example.invalid','not-an-email','a@b']) assert.throws(()=>domain.validateServiceDestination({...valid,email}))
 for(const label of ['','x'.repeat(81),'unsafe\nvalue','unsafe\u0000value']) assert.throws(()=>domain.validateServiceDestination({...valid,label}))
 assert.throws(()=>domain.validateServiceDestination({label:'empty'}))
})
test('profile mapping is explicit, type compatible and preserved by the canonical order field validator',()=>{
 for(const [kind,profileField] of [['secret','account'],['textarea','email'],['email','account'],['url','region'],['text','password']]) assert.throws(()=>fields.validateOrderFields([{key:'destination',label:'مقصد',kind,profileField}]))
 const explicit=fields.validateOrderFields([{key:'username',label:'حساب',kind:'text',profileField:'account',options:['Premium']}])
 assert.equal(explicit[0].profileField,'account');assert.deepEqual(explicit[0].options,['Premium'])
 assert.equal(fields.validateOrderFields([{key:'email',label:'ایمیل',kind:'email'}])[0].profileField,undefined,'never infer mappings from labels or keys')
})
test('explicit application preserves secrets and unrelated answers and respects variant field applicability',()=>{
 const all=fields.validateOrderFields([
  {key:'login',label:'حساب',kind:'text',profileField:'account',options:['Premium']},
  {key:'mail',label:'ایمیل',kind:'email',profileField:'email'},
  {key:'password',label:'رمز عبور',kind:'secret'},
 ])
 const current={login:'original',password:'synthetic-secret',extra:'untouched'}
 const destination={label:'saved',email:'buyer@example.invalid',account:'ChangedName',region:'US'}
 assert.deepEqual(domain.destinationAnswers(destination,fields.fieldsFor(all,'Basic'),current),{...current,mail:destination.email})
 assert.deepEqual(domain.destinationAnswers(destination,fields.fieldsFor(all,'Premium'),current),{...current,login:'ChangedName',mail:destination.email})
 assert.equal(current.login,'original','application never mutates the previous answer object')
})
