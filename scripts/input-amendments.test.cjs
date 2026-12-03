const test=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')()
const {amendmentChanges,amendedAnswers,editableAnswer}=load('src/modules/store/domain/input-amendments.ts')
const answers=[{key:'email',label:'Purchased label',kind:'email',value:'original@example.invalid'},{key:'password',label:'رمز',kind:'secret',value:' preserve spaces '},{key:'legacy',label:'Unknown',kind:'unknown',value:'opaque'}]
test('amendment vocabulary is purchased, explicitly nonsecret and never inferred from caller labels',()=>{
 const next=amendedAnswers(answers,amendmentChanges({email:'changed@example.invalid'}));assert.equal(next[0].label,'Purchased label');assert.equal(next[1].value,' preserve spaces ');assert.equal(answers[0].value,'original@example.invalid')
 for(const changes of [{password:'changed'},{legacy:'x'},{new_key:'x'},{email:''},{email:'invalid'}])assert.throws(()=>amendedAnswers(answers,changes))
 assert.equal(editableAnswer({kind:'secret'}),false);assert.equal(editableAnswer({kind:'unknown'}),false);assert.equal(editableAnswer({kind:'text'}),true)
})
test('proposal changes are bounded and normalized deterministically; no-op is rejected',()=>{
 assert.deepEqual(Object.keys(amendmentChanges({region:' US ',email:'x@example.invalid'})),['email','region']);assert.equal(amendmentChanges({region:' US '}).region,'US')
 for(const changes of [null,[],{}, {email:'x'.repeat(2001)},{email:'unsafe\u0000'}, {'Bad key':'x'}])assert.throws(()=>amendmentChanges(changes))
 assert.throws(()=>amendedAnswers(answers,{email:'original@example.invalid'}));assert.throws(()=>amendedAnswers([{key:'url',kind:'url',label:'Site',value:'https://example.invalid'}],{url:'javascript:alert(1)'}))
})
