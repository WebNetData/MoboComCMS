const test=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')(),{queueBand,startEstimate}=load('src/modules/store/domain/customer-queue.ts')
const now=new Date('2026-12-03T00:00:00Z'),paid=new Date(now.getTime()-10*60000),samples=[30,35,40,45,50,55,60,65].map(value=>value*60000)
test('queue position uses approximate five-position bands instead of exact other-order counts',()=>{assert.deepEqual(queueBand(0),{from:1,to:5});assert.deepEqual(queueBand(4),{from:1,to:5});assert.deepEqual(queueBand(5),{from:6,to:10});assert.deepEqual(queueBand(12),{from:11,to:15})})
test('start windows use enough observed samples and never substitute capacity or an expired historical window',()=>{
 const estimate=startEstimate(paid,samples,now,true);assert.equal(estimate.basis,'RECENT_PAID_TO_START');assert.equal(estimate.sampleBand,'8–19');assert(new Date(estimate.from)>=now);assert(new Date(estimate.to)>new Date(estimate.from))
 assert.deepEqual(startEstimate(paid,samples.slice(0,7),now,true),{reason:'INSUFFICIENT_HISTORY'});assert.deepEqual(startEstimate(paid,samples,now,false),{reason:'NO_CURRENT_EXPERT'});assert.deepEqual(startEstimate(new Date(now.getTime()-86400000),samples,now,true),{reason:'HISTORICAL_WINDOW_PASSED'})
 assert.deepEqual(startEstimate(paid,[0,-1,Infinity,...samples.slice(0,7)],now,true),{reason:'INSUFFICIENT_HISTORY'})
 const equal=startEstimate(paid,Array(8).fill(60*60000),now,true);assert.equal(new Date(equal.to)-new Date(equal.from),5*60000,'identical samples retain a five-minute rounded window instead of an exact instant')
})
