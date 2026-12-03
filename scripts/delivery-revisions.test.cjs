const test=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')()
const {deliveryVersion}=load('src/modules/store/server/line-delivery/version.ts'),{revisionFileIds,correctionReason}=load('src/modules/store/domain/delivery-revisions.ts')
const original={version:1,digitalDelivery:'original-ciphertext',deliveredAt:new Date('2026-01-01'),expiresAt:null,erasedAt:null,revisions:[]}
test('delivery version projection preserves original and selects explicit published history',()=>{
 const next={...original,version:2,revisions:[{version:2,reason:'FILE_REPLACED',digitalDelivery:'new-ciphertext',fileIds:'[12,14]',createdAt:new Date('2026-01-02'),erasedAt:null}]}
 assert.equal(deliveryVersion(next).digitalDelivery,'new-ciphertext');assert.deepEqual(deliveryVersion(next).fileIds,[12,14]);assert.equal(deliveryVersion(next,1).digitalDelivery,'original-ciphertext');assert.equal(deliveryVersion(next,1).fileIds,null)
 assert.equal(deliveryVersion(next,3),null);assert.equal(original.digitalDelivery,'original-ciphertext');assert.equal(deliveryVersion(next).versions[0].version,2)
})
test('erased, unpublished counter and malformed file metadata never restore original access',()=>{
 assert.equal(deliveryVersion({...original,erasedAt:new Date()}).valid,false)
 assert.equal(deliveryVersion({...original,version:2}).valid,false,'counter alone is not a published revision')
 for(const raw of ['{}','[0]','[-1]','["12"]','[1.2]','invalid',JSON.stringify(Array.from({length:21},(_,i)=>i+1))])assert.deepEqual(revisionFileIds(raw),[])
 assert.deepEqual(revisionFileIds('[1,1,2]'),[1,2]);assert.equal(correctionReason('OTHER'),true);assert.equal(correctionReason('toString'),false)
})
